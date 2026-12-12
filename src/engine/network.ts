import {
  AclRule,
  ArpEntry,
  ComputedNetworkState,
  Device,
  HopTrace,
  InterfaceConfig,
  Link,
  MacEntry,
  OspfNeighbor,
  PingResult,
  RouteEntry,
  Topology,
} from './types';
import {
  intToIp,
  ipInNetwork,
  ipToInt,
  isSameSubnet,
  isValidIpv4,
  maskToPrefix,
  matchesWildcard,
  networkAddress,
} from './ip';

/**
 * Find the peer endpoint connected to (deviceId, ifName).
 */
export function getConnectedEndpoint(
  topology: Topology,
  deviceId: string,
  ifName: string
): { link: Link; peerDeviceId: string; peerIf: string } | null {
  for (const link of topology.links) {
    if (link.down) continue;
    if (link.fromDeviceId === deviceId && link.fromIf === ifName) {
      return { link, peerDeviceId: link.toDeviceId, peerIf: link.toIf };
    }
    if (link.toDeviceId === deviceId && link.toIf === ifName) {
      return { link, peerDeviceId: link.fromDeviceId, peerIf: link.fromIf };
    }
  }
  return null;
}

function syntheticMac(deviceId: string, ifName: string): string {
  let hash = 0;
  const seed = `${deviceId}:${ifName}`;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const b4 = ((hash >>> 16) & 0xff).toString(16).padStart(2, '0');
  const b5 = ((hash >>> 8) & 0xff).toString(16).padStart(2, '0');
  const b6 = (hash & 0xff).toString(16).padStart(2, '0');
  return `5489-98${b4}-${b5}${b6}`;
}

function getEffectiveL3Ip(
  device: Device,
  ifName: string,
  leases?: Record<string, { ip: string; mask: string; gateway?: string }>
): { ip: string; mask: string } | null {
  if (device.type === 'pc' || device.type === 'sta') {
    const lease = leases?.[device.id];
    if (lease && device.dhcpClient) {
      return { ip: lease.ip, mask: lease.mask };
    }
    if (device.pcConfig?.ip && device.pcConfig?.mask && isValidIpv4(device.pcConfig.ip)) {
      return { ip: device.pcConfig.ip, mask: device.pcConfig.mask };
    }
    return null;
  }
  const iface = device.interfaces[ifName];
  if (!iface || !iface.ip || !iface.mask) return null;
  return { ip: iface.ip, mask: iface.mask };
}

function isSwitchportMode(iface: InterfaceConfig): boolean {
  return iface.linkMode === 'access' || iface.linkMode === 'trunk' || iface.linkMode === 'hybrid';
}

function isL3Interface(device: Device, iface: InterfaceConfig): boolean {
  if (device.type === 'pc') return iface.name === 'Eth0';
  if (device.type === 'sta') return iface.name === 'Wlan0';
  if (device.type === 'l2-switch' || device.type === 'ap') return false;
  if (iface.kind === 'vlanif' || iface.kind === 'subif') return true;
  return iface.linkMode === 'route';
}

/** Wireless-internal ports are not cable-connected; their UP state is computed separately. */
function isWirelessInternalPort(device: Device, ifName: string): boolean {
  return (device.type === 'ap' && ifName === 'Radio1') || (device.type === 'sta' && ifName === 'Wlan0');
}

/**
 * Compute physical & protocol UP status of every interface on every device.
 */
function computeInterfaceUpStates(topology: Topology): Record<string, Record<string, boolean>> {
  const result: Record<string, Record<string, boolean>> = {};

  for (const dev of Object.values(topology.devices)) {
    result[dev.id] = {};
    for (const iface of Object.values(dev.interfaces)) {
      if (iface.kind === 'physical') {
        if (isWirelessInternalPort(dev, iface.name)) {
          result[dev.id][iface.name] = false; // resolved after wireless association
          continue;
        }
        const peer = getConnectedEndpoint(topology, dev.id, iface.name);
        if (!peer) {
          result[dev.id][iface.name] = false;
        } else {
          const peerDev = topology.devices[peer.peerDeviceId];
          const peerIface = peerDev?.interfaces[peer.peerIf];
          result[dev.id][iface.name] = Boolean(
            dev.running !== false &&
              peerDev?.running !== false &&
              iface.adminUp && peerIface && peerIface.adminUp
          );
        }
      }
    }
  }

  // Subinterfaces depend on parent physical port + vlanTag
  for (const dev of Object.values(topology.devices)) {
    for (const iface of Object.values(dev.interfaces)) {
      if (iface.kind === 'subif' && iface.parentIf) {
        result[dev.id][iface.name] = Boolean(
          iface.adminUp &&
            result[dev.id][iface.parentIf] &&
            iface.vlanTag !== undefined
        );
      }
    }
  }

  // Vlanif interfaces on l3-switch are UP if adminUp, vlan exists, and >=1 member physical port is UP
  for (const dev of Object.values(topology.devices)) {
    for (const iface of Object.values(dev.interfaces)) {
      if (iface.kind === 'vlanif' && iface.vlanTag !== undefined) {
        const vid = iface.vlanTag;
        const vlanExists = Boolean(dev.vlans[vid]);
        const hasUpMember = Object.values(dev.interfaces).some((p) => {
          if (p.kind !== 'physical' || !result[dev.id][p.name]) return false;
          if (p.linkMode === 'access') return p.pvid === vid;
          if (p.linkMode === 'trunk' || p.linkMode === 'hybrid') {
            return p.allowedVlans.includes(vid);
          }
          return false;
        });
        result[dev.id][iface.name] = Boolean(iface.adminUp && vlanExists && hasUpMember);
      }
    }
  }

  return result;
}

interface L2PeerResult {
  deviceId: string;
  ifName: string;
  path: Array<{
    deviceId: string;
    deviceName: string;
    inIf?: string;
    outIf?: string;
    linkId?: string;
    vlanId?: number;
  }>;
}

interface L2DropInfo {
  deviceId: string;
  deviceName: string;
  ifName?: string;
  reason: string;
}

/**
 * Trace an L2 broadcast/unicast domain starting from an L3 endpoint (router, pc, subif, or vlanif).
 * Returns all reachable L3 interfaces in the same L2 VLAN/broadcast domain, plus any encountered L2 drop diagnostics.
 */
function discoverL2DomainPeers(
  topology: Topology,
  ifUp: Record<string, Record<string, boolean>>,
  startDevId: string,
  startIfName: string
): { peers: L2PeerResult[]; drops: L2DropInfo[] } {
  const startDev = topology.devices[startDevId];
  const startIface = startDev?.interfaces[startIfName];
  if (!startDev || !startIface || !ifUp[startDevId]?.[startIfName]) {
    return { peers: [], drops: [] };
  }

  const peers: L2PeerResult[] = [];
  const drops: L2DropInfo[] = [];

  interface QueueItem {
    devId: string;
    // 'wire' means arriving over a physical link at `inIf` with optional `vlanTag`;
    // 'internal-vlan' means originating on an L3 switch's own Vlanif into its switching fabric.
    mode: 'wire' | 'internal-vlan';
    inIf?: string;
    vlanTag: number | null; // null = untagged
    path: L2PeerResult['path'];
  }

  const queue: QueueItem[] = [];
  const visited = new Set<string>();

  if (startIface.kind === 'vlanif' && startIface.vlanTag !== undefined) {
    queue.push({
      devId: startDevId,
      mode: 'internal-vlan',
      vlanTag: startIface.vlanTag,
      path: [],
    });
  } else if (startIface.kind === 'subif' && startIface.parentIf && startIface.vlanTag !== undefined) {
    const conn = getConnectedEndpoint(topology, startDevId, startIface.parentIf);
    if (conn && ifUp[conn.peerDeviceId]?.[conn.peerIf]) {
      queue.push({
        devId: conn.peerDeviceId,
        mode: 'wire',
        inIf: conn.peerIf,
        vlanTag: startIface.vlanTag,
        path: [
          {
            deviceId: startDevId,
            deviceName: startDev.name,
            outIf: startIfName,
            linkId: conn.link.id,
            vlanId: startIface.vlanTag,
          },
        ],
      });
    }
  } else {
    // Physical routed port or PC Eth0
    const conn = getConnectedEndpoint(topology, startDevId, startIfName);
    if (conn && ifUp[conn.peerDeviceId]?.[conn.peerIf]) {
      queue.push({
        devId: conn.peerDeviceId,
        mode: 'wire',
        inIf: conn.peerIf,
        vlanTag: null,
        path: [
          {
            deviceId: startDevId,
            deviceName: startDev.name,
            outIf: startIfName,
            linkId: conn.link.id,
          },
        ],
      });
    }
  }

  while (queue.length > 0) {
    const item = queue.shift()!;
    const dev = topology.devices[item.devId];
    if (!dev) continue;

    const visitKey = `${item.devId}:${item.mode}:${item.inIf ?? ''}:${item.vlanTag ?? 'u'}`;
    if (visited.has(visitKey)) continue;
    visited.add(visitKey);

    if (item.mode === 'wire' && item.inIf) {
      const inIface = dev.interfaces[item.inIf];
      if (!inIface || !ifUp[dev.id]?.[inIface.name]) continue;

      // Case 1: Arrived at a PC or routed port (untagged)
      if (!isSwitchportMode(inIface)) {
        if (item.vlanTag === null) {
          peers.push({
            deviceId: dev.id,
            ifName: inIface.name,
            path: item.path,
          });
        } else {
          // Check subinterfaces on this physical port matching the VLAN tag
          const matchingSub = Object.values(dev.interfaces).find(
            (s) =>
              s.kind === 'subif' &&
              s.parentIf === inIface.name &&
              s.vlanTag === item.vlanTag &&
              ifUp[dev.id]?.[s.name]
          );
          if (matchingSub) {
            peers.push({
              deviceId: dev.id,
              ifName: matchingSub.name,
              path: item.path,
            });
          } else {
            drops.push({
              deviceId: dev.id,
              deviceName: dev.name,
              ifName: inIface.name,
              reason: `${dev.name} 接口 ${inIface.name} 收到带 VLAN ${item.vlanTag} 标签的报文，但未配置对应子接口终结`,
            });
          }
        }
        continue;
      }

      // Case 2: Arrived at a switchport on l2-switch / l3-switch
      let internalVlan: number | null = null;
      if (inIface.linkMode === 'access') {
        if (item.vlanTag === null) {
          internalVlan = inIface.pvid;
        } else {
          drops.push({
            deviceId: dev.id,
            deviceName: dev.name,
            ifName: inIface.name,
            reason: `${dev.name} 接口 ${inIface.name} 为 Access 模式，拒收带 VLAN ${item.vlanTag} 标签的帧（可能对端配成了 Trunk）`,
          });
          continue;
        }
      } else if (inIface.linkMode === 'trunk' || inIface.linkMode === 'hybrid') {
        const candidateVlan = item.vlanTag === null ? inIface.pvid : item.vlanTag;
        if (!inIface.allowedVlans.includes(candidateVlan)) {
          drops.push({
            deviceId: dev.id,
            deviceName: dev.name,
            ifName: inIface.name,
            reason: `${dev.name} 接口 ${inIface.name} (Trunk) 未放行 VLAN ${candidateVlan}`,
          });
          continue;
        }
        internalVlan = candidateVlan;
      }

      if (internalVlan === null) continue;

      if (!dev.vlans[internalVlan]) {
        drops.push({
          deviceId: dev.id,
          deviceName: dev.name,
          ifName: inIface.name,
          reason: `${dev.name} 上尚未创建 VLAN ${internalVlan}，报文在入接口 ${inIface.name} 被丢弃`,
        });
        continue;
      }

      // Check if this L3 switch / AC has a Vlanif for internalVlan
      if (dev.type === 'l3-switch' || dev.type === 'ac') {
        const vlanif = dev.interfaces[`Vlanif${internalVlan}`];
        if (vlanif && ifUp[dev.id]?.[vlanif.name] && !(dev.id === startDevId && vlanif.name === startIfName)) {
          peers.push({
            deviceId: dev.id,
            ifName: vlanif.name,
            path: [
              ...item.path,
              {
                deviceId: dev.id,
                deviceName: dev.name,
                inIf: inIface.name,
                outIf: vlanif.name,
                vlanId: internalVlan,
              },
            ],
          });
        }
      }

      // Flood / forward out all other UP switchports allowing internalVlan
      for (const outIface of Object.values(dev.interfaces)) {
        if (outIface.kind !== 'physical' || outIface.name === inIface.name) continue;
        if (!isSwitchportMode(outIface) || !ifUp[dev.id]?.[outIface.name]) continue;

        let outTag: number | null | 'deny' = 'deny';
        if (outIface.linkMode === 'access') {
          if (outIface.pvid === internalVlan) outTag = null;
        } else if (outIface.linkMode === 'trunk' || outIface.linkMode === 'hybrid') {
          if (outIface.allowedVlans.includes(internalVlan)) {
            outTag = outIface.pvid === internalVlan ? null : internalVlan;
          }
        }

        if (outTag === 'deny') continue;

        // H3C port-isolate：入端口与出端口同属一个隔离组时二层丢弃（不影响去往网关/非隔离端口）
        if (inIface.isolateGroup !== undefined && outIface.isolateGroup === inIface.isolateGroup) {
          drops.push({
            deviceId: dev.id,
            deviceName: dev.name,
            ifName: outIface.name,
            reason: `${dev.name} 端口隔离：${inIface.name} 与 ${outIface.name} 同属隔离组 ${inIface.isolateGroup}，二层报文被丢弃`,
          });
          continue;
        }

        const conn = getConnectedEndpoint(topology, dev.id, outIface.name);
        if (!conn || !ifUp[conn.peerDeviceId]?.[conn.peerIf]) continue;

        queue.push({
          devId: conn.peerDeviceId,
          mode: 'wire',
          inIf: conn.peerIf,
          vlanTag: outTag,
          path: [
            ...item.path,
            {
              deviceId: dev.id,
              deviceName: dev.name,
              inIf: inIface.name,
              outIf: outIface.name,
              linkId: conn.link.id,
              vlanId: internalVlan,
            },
          ],
        });
      }
    } else if (item.mode === 'internal-vlan' && item.vlanTag !== null) {
      const internalVlan = item.vlanTag;
      if (!dev.vlans[internalVlan]) continue;

      for (const outIface of Object.values(dev.interfaces)) {
        if (outIface.kind !== 'physical' || !isSwitchportMode(outIface) || !ifUp[dev.id]?.[outIface.name]) {
          continue;
        }
        let outTag: number | null | 'deny' = 'deny';
        if (outIface.linkMode === 'access') {
          if (outIface.pvid === internalVlan) outTag = null;
        } else if (outIface.linkMode === 'trunk' || outIface.linkMode === 'hybrid') {
          if (outIface.allowedVlans.includes(internalVlan)) {
            outTag = outIface.pvid === internalVlan ? null : internalVlan;
          }
        }
        if (outTag === 'deny') continue;

        const conn = getConnectedEndpoint(topology, dev.id, outIface.name);
        if (!conn || !ifUp[conn.peerDeviceId]?.[conn.peerIf]) continue;

        queue.push({
          devId: conn.peerDeviceId,
          mode: 'wire',
          inIf: conn.peerIf,
          vlanTag: outTag,
          path: [
            {
              deviceId: dev.id,
              deviceName: dev.name,
              inIf: startIfName,
              outIf: outIface.name,
              linkId: conn.link.id,
              vlanId: internalVlan,
            },
          ],
        });
      }
    }
  }

  return { peers, drops };
}

function getOspfAreaForInterface(device: Device, ip: string): string | null {
  if (!device.ospf) return null;
  for (const net of device.ospf.networks) {
    if (matchesWildcard(ip, net.network, net.wildcard)) {
      return net.area;
    }
  }
  return null;
}

function computeOspfRouterId(device: Device, ifUp: Record<string, Record<string, boolean>>): string {
  if (device.ospf?.routerId && isValidIpv4(device.ospf.routerId)) {
    return device.ospf.routerId;
  }
  let bestIp = '0.0.0.0';
  let bestInt = 0;
  for (const iface of Object.values(device.interfaces)) {
    if (ifUp[device.id]?.[iface.name] && iface.ip && isValidIpv4(iface.ip)) {
      const n = ipToInt(iface.ip);
      if (n > bestInt) {
        bestInt = n;
        bestIp = iface.ip;
      }
    }
  }
  return bestIp;
}

/**
 * Compute full network state: interface UP/DOWN, OSPF neighbors, routing tables, MAC & ARP tables.
 */
export function computeNetworkState(topology: Topology): ComputedNetworkState {
  /* ---- Wireless pre-pass: AP online -> radio up -> STA association -> virtual wires ---- */
  const wiredUp = computeInterfaceUpStates(topology);
  const acs = Object.values(topology.devices).filter(
    (d) => d.type === 'ac' && d.running !== false && d.wlan
  );
  const apOnline: Record<string, { online: boolean; acId?: string; reason?: string }> = {};
  for (const ap of Object.values(topology.devices)) {
    if (ap.type !== 'ap') continue;
    if (ap.running === false) {
      apOnline[ap.id] = { online: false, reason: 'AP 未启动' };
      continue;
    }
    const uplink = Object.values(ap.interfaces).find(
      (i) => i.kind === 'physical' && i.name !== 'Radio1'
    )?.name;
    if (!uplink || !wiredUp[ap.id]?.[uplink]) {
      apOnline[ap.id] = { online: false, reason: '上行口未连线或 DOWN' };
      continue;
    }
    const { peers } = discoverL2DomainPeers(topology, wiredUp, ap.id, uplink);
    let acId: string | undefined;
    for (const ac of acs) {
      const registered =
        ac.wlan!.autoAp ||
        Object.values(ac.wlan!.aps).some((e) => e.serialId && e.serialId === ap.serialId);
      if (registered && peers.some((p) => p.deviceId === ac.id)) {
        acId = ac.id;
        break;
      }
    }
    apOnline[ap.id] = acId
      ? { online: true, acId }
      : { online: false, reason: '无可达 AC，或 AC 未登记该 AP（wlan ap serial-id / wlan auto-ap enable）' };
  }

  const radioUp: Record<string, Record<number, { up: boolean; ssid?: string }>> = {};
  for (const ap of Object.values(topology.devices)) {
    if (ap.type !== 'ap') continue;
    radioUp[ap.id] = {};
    const ac = acs.find((a) => a.id === apOnline[ap.id]?.acId);
    const entry = ac?.wlan
      ? Object.values(ac.wlan.aps).find((e) => e.serialId && e.serialId === ap.serialId)
      : undefined;
    const radio = entry?.radios?.[1];
    const st =
      radio?.serviceTemplate !== undefined ? ac?.wlan?.serviceTemplates[radio.serviceTemplate] : undefined;
    const up = Boolean(apOnline[ap.id]?.online && radio?.enabled && st?.enabled && st.ssid);
    radioUp[ap.id][1] = { up, ssid: up ? st!.ssid : undefined };
  }

  const wireless: Record<string, { apId: string; ssid: string }> = {};
  const WIRELESS_RANGE = 320;
  for (const sta of Object.values(topology.devices)) {
    if (sta.type !== 'sta' || sta.running === false || !sta.staSsid) continue;
    let best: { apId: string; dist: number } | null = null;
    for (const ap of Object.values(topology.devices)) {
      if (ap.type !== 'ap' || ap.running === false) continue;
      const r = radioUp[ap.id]?.[1];
      if (!r?.up || r.ssid !== sta.staSsid) continue;
      const dist = Math.hypot(ap.x - sta.x, ap.y - sta.y);
      if (dist <= WIRELESS_RANGE && (!best || dist < best.dist)) best = { apId: ap.id, dist };
    }
    if (best) wireless[sta.id] = { apId: best.apId, ssid: sta.staSsid };
  }

  // Virtual wireless wires: STA Wlan0 <-> AP Radio1 (internal bridge port)
  const virtualLinks: Link[] = Object.entries(wireless).map(([staId, w]) => ({
    id: `wlan-${staId}`,
    fromDeviceId: staId,
    fromIf: 'Wlan0',
    toDeviceId: w.apId,
    toIf: 'Radio1',
  }));
  topology = { ...topology, links: [...topology.links, ...virtualLinks] };

  const interfaceUp = computeInterfaceUpStates(topology);
  for (const ap of Object.values(topology.devices)) {
    if (ap.type === 'ap') {
      interfaceUp[ap.id]['Radio1'] = Boolean(radioUp[ap.id]?.[1]?.up) && ap.running !== false;
    }
  }
  for (const sta of Object.values(topology.devices)) {
    if (sta.type === 'sta') {
      interfaceUp[sta.id]['Wlan0'] = Boolean(wireless[sta.id]) && sta.running !== false;
    }
  }

  /* ---- DHCP leases for STA & PC clients (server pool reachable in same L2 domain) ---- */
  const dhcpLeases: Record<string, { ip: string; mask: string; gateway?: string }> = {};
  const poolCursor: Record<string, number> = {};
  const clients = Object.values(topology.devices)
    .filter((d) => {
      if (!d.dhcpClient || d.pcConfig?.ip) return false;
      if (d.type === 'sta') return Boolean(interfaceUp[d.id]?.['Wlan0']);
      if (d.type === 'pc') return Boolean(interfaceUp[d.id]?.['Eth0']);
      return false;
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  for (const c of clients) {
    const clientIf = c.type === 'sta' ? 'Wlan0' : 'Eth0';
    const { peers } = discoverL2DomainPeers(topology, interfaceUp, c.id, clientIf);
    let done = false;
    for (const p of peers) {
      if (done) break;
      const srv = topology.devices[p.deviceId];
      if (!srv?.dhcpEnabled || !srv.dhcpPools) continue;
      for (const pool of Object.values(srv.dhcpPools)) {
        if (!pool.network || !pool.mask || !isValidIpv4(pool.network)) continue;
        const key = `${srv.id}:${pool.name}`;
        const base = ipToInt(networkAddress(pool.network, pool.mask));
        const used = new Set<string>([
          ...Object.values(srv.interfaces).map((i) => i.ip).filter(Boolean) as string[],
          pool.gateway || '',
          ...Object.values(dhcpLeases).map((l) => l.ip),
        ]);
        const isForbidden = (candInt: number) =>
          (srv.dhcpForbidden || []).some(
            (r) => candInt >= ipToInt(r.low) && candInt <= ipToInt(r.high)
          );
        let cursor = poolCursor[key] ?? 10;
        let ip = '';
        for (let tries = 0; tries < 200; tries++) {
          const candInt = base + cursor;
          const cand = intToIp(candInt);
          cursor += 1;
          if (!used.has(cand) && !isForbidden(candInt) && ipInNetwork(cand, pool.network, pool.mask)) {
            ip = cand;
            break;
          }
        }
        poolCursor[key] = cursor;
        if (ip) {
          dhcpLeases[c.id] = { ip, mask: pool.mask, gateway: pool.gateway };
          done = true;
          break;
        }
      }
    }
  }

  const ospfNeighbors: Record<string, OspfNeighbor[]> = {};
  const ospfRouterIds: Record<string, string> = {};
  const routingTables: Record<string, RouteEntry[]> = {};
  const macTables: Record<string, MacEntry[]> = {};
  const arpTables: Record<string, ArpEntry[]> = {};

  for (const dev of Object.values(topology.devices)) {
    ospfNeighbors[dev.id] = [];
    routingTables[dev.id] = [];
    macTables[dev.id] = [];
    arpTables[dev.id] = [];
    if (dev.ospf) {
      ospfRouterIds[dev.id] = computeOspfRouterId(dev, interfaceUp);
    }
  }

  // 1. Direct routes & ARP discovery
  for (const dev of Object.values(topology.devices)) {
    if (dev.type === 'l2-switch' || dev.type === 'ap') continue;
    for (const iface of Object.values(dev.interfaces)) {
      if (!isL3Interface(dev, iface)) continue;
      if (!interfaceUp[dev.id]?.[iface.name]) continue;
      const l3 = getEffectiveL3Ip(dev, iface.name, dhcpLeases);
      if (!l3) continue;
      const prefix = maskToPrefix(l3.mask);
      if (prefix === null) continue;

      routingTables[dev.id].push({
        destination: networkAddress(l3.ip, l3.mask),
        mask: l3.mask,
        prefixLen: prefix,
        protocol: 'Direct',
        preference: 0,
        cost: 0,
        nextHop: l3.ip,
        outIf: iface.name,
        active: true,
      });

      // Populate ARP & MAC tables for reachable L2 peers in same subnet
      const { peers } = discoverL2DomainPeers(topology, interfaceUp, dev.id, iface.name);
      for (const peer of peers) {
        const peerDev = topology.devices[peer.deviceId];
        if (!peerDev) continue;
        const peerL3 = getEffectiveL3Ip(peerDev, peer.ifName, dhcpLeases);
        if (peerL3 && isSameSubnet(l3.ip, l3.mask, peerL3.ip, peerL3.mask)) {
          arpTables[dev.id].push({
            ip: peerL3.ip,
            mac: syntheticMac(peerDev.id, peer.ifName),
            interfaceName: iface.name,
          });
        }
      }
    }

    // PC / STA default gateway route
    if ((dev.type === 'pc' || dev.type === 'sta') && (dev.pcConfig?.gateway || dhcpLeases[dev.id]?.gateway)) {
      const ethName = dev.type === 'pc' ? 'Eth0' : 'Wlan0';
      const gw = dev.pcConfig?.gateway || dhcpLeases[dev.id]?.gateway || '';
      const eth0Up = interfaceUp[dev.id]?.[ethName];
      const l3 = getEffectiveL3Ip(dev, ethName, dhcpLeases);
      if (eth0Up && l3 && isValidIpv4(gw) && isSameSubnet(l3.ip, l3.mask, gw, l3.mask)) {
        routingTables[dev.id].push({
          destination: '0.0.0.0',
          mask: '0.0.0.0',
          prefixLen: 0,
          protocol: 'Static',
          preference: 60,
          cost: 0,
          nextHop: gw,
          outIf: ethName,
          active: true,
        });
      }
    }
  }

  // 2. MAC table entries for switches (based on reachable connected L3/PC devices)
  for (const dev of Object.values(topology.devices)) {
    if (dev.type === 'l2-switch' || dev.type === 'l3-switch' || dev.type === 'ac' || dev.type === 'ap') {
      const seenMac = new Set<string>();
      for (const iface of Object.values(dev.interfaces)) {
        if (iface.kind !== 'physical' || !interfaceUp[dev.id]?.[iface.name]) continue;
        const conn = getConnectedEndpoint(topology, dev.id, iface.name);
        if (!conn) continue;
        const peerDev = topology.devices[conn.peerDeviceId];
        if (!peerDev) continue;
        const vlanId = iface.linkMode === 'access' ? iface.pvid : iface.pvid;
        if (peerDev.type === 'pc' || peerDev.type === 'router' || peerDev.type === 'sta' || peerDev.type === 'firewall') {
          const mac = syntheticMac(peerDev.id, conn.peerIf);
          const key = `${mac}:${vlanId}`;
          if (!seenMac.has(key)) {
            seenMac.add(key);
            macTables[dev.id].push({
              mac,
              vlanId,
              port: iface.name,
              type: 'Dynamic',
            });
          }
        }
      }
    }
  }

  // 3. OSPF Adjacencies
  interface OspfEdge {
    fromDevId: string;
    toDevId: string;
    localIf: string;
    peerIp: string;
    area: string;
  }
  const ospfEdges: OspfEdge[] = [];

  for (const dev of Object.values(topology.devices)) {
    if (!dev.ospf || dev.type === 'pc' || dev.type === 'l2-switch' || dev.type === 'ap' || dev.type === 'sta') continue;
    for (const iface of Object.values(dev.interfaces)) {
      if (!isL3Interface(dev, iface) || !interfaceUp[dev.id]?.[iface.name]) continue;
      const l3 = getEffectiveL3Ip(dev, iface.name, dhcpLeases);
      if (!l3) continue;
      const area = getOspfAreaForInterface(dev, l3.ip);
      if (area === null) continue;

      const { peers } = discoverL2DomainPeers(topology, interfaceUp, dev.id, iface.name);
      for (const peer of peers) {
        const peerDev = topology.devices[peer.deviceId];
        if (!peerDev || !peerDev.ospf || peerDev.type === 'pc' || peerDev.type === 'l2-switch' || peerDev.type === 'ap' || peerDev.type === 'sta') continue;
        const peerL3 = getEffectiveL3Ip(peerDev, peer.ifName, dhcpLeases);
        if (!peerL3 || !isSameSubnet(l3.ip, l3.mask, peerL3.ip, peerL3.mask)) continue;
        const peerArea = getOspfAreaForInterface(peerDev, peerL3.ip);
        if (peerArea === null) {
          ospfNeighbors[dev.id].push({
            routerId: ospfRouterIds[peerDev.id] || peerL3.ip,
            neighborIp: peerL3.ip,
            localIf: iface.name,
            area,
            state: 'Init',
            reason: `对端 ${peerDev.name} 未在接口 ${peer.ifName} 网段宣告 OSPF`,
          });
          continue;
        }
        if (peerArea !== area) {
          ospfNeighbors[dev.id].push({
            routerId: ospfRouterIds[peerDev.id] || peerL3.ip,
            neighborIp: peerL3.ip,
            localIf: iface.name,
            area,
            state: 'Down',
            reason: `OSPF Area 不一致 (${area} vs ${peerArea})`,
          });
          continue;
        }

        ospfNeighbors[dev.id].push({
          routerId: ospfRouterIds[peerDev.id] || peerL3.ip,
          neighborIp: peerL3.ip,
          localIf: iface.name,
          area,
          state: 'Full',
        });

        ospfEdges.push({
          fromDevId: dev.id,
          toDevId: peerDev.id,
          localIf: iface.name,
          peerIp: peerL3.ip,
          area,
        });
      }
    }
  }

  // 4. OSPF SPF calculation (BFS shortest hop over Full neighbors)
  for (const srcDev of Object.values(topology.devices)) {
    if (!srcDev.ospf || srcDev.type === 'pc' || srcDev.type === 'l2-switch' || srcDev.type === 'ap' || srcDev.type === 'sta') continue;

    interface SpfNode {
      devId: string;
      cost: number;
      firstOutIf: string;
      firstNextHop: string;
    }

    const dist = new Map<string, SpfNode>();
    const queue: SpfNode[] = [];

    for (const edge of ospfEdges) {
      if (edge.fromDevId === srcDev.id) {
        const existing = dist.get(edge.toDevId);
        if (!existing || 1 < existing.cost) {
          const node: SpfNode = {
            devId: edge.toDevId,
            cost: 1,
            firstOutIf: edge.localIf,
            firstNextHop: edge.peerIp,
          };
          dist.set(edge.toDevId, node);
          queue.push(node);
        }
      }
    }

    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const edge of ospfEdges) {
        if (edge.fromDevId !== cur.devId || edge.toDevId === srcDev.id) continue;
        const newCost = cur.cost + 1;
        const existing = dist.get(edge.toDevId);
        if (!existing || newCost < existing.cost) {
          const nextNode: SpfNode = {
            devId: edge.toDevId,
            cost: newCost,
            firstOutIf: cur.firstOutIf,
            firstNextHop: cur.firstNextHop,
          };
          dist.set(edge.toDevId, nextNode);
          queue.push(nextNode);
        }
      }
    }

    // Install OSPF routes for all OSPF-enabled interfaces on reachable routers
    for (const [remoteId, spf] of dist.entries()) {
      const remoteDev = topology.devices[remoteId];
      if (!remoteDev?.ospf) continue;

      for (const rIf of Object.values(remoteDev.interfaces)) {
        if (!isL3Interface(remoteDev, rIf) || !interfaceUp[remoteId]?.[rIf.name]) continue;
        const l3 = getEffectiveL3Ip(remoteDev, rIf.name, dhcpLeases);
        if (!l3) continue;
        if (getOspfAreaForInterface(remoteDev, l3.ip) === null) continue;
        const net = networkAddress(l3.ip, l3.mask);
        const prefix = maskToPrefix(l3.mask);
        if (prefix === null) continue;

        // Skip if srcDev already has a Direct route for this exact subnet
        const alreadyDirect = routingTables[srcDev.id].some(
          (r) => r.protocol === 'Direct' && r.destination === net && r.prefixLen === prefix
        );
        if (alreadyDirect) continue;

        const existingOspf = routingTables[srcDev.id].find(
          (r) => r.protocol === 'OSPF' && r.destination === net && r.prefixLen === prefix
        );
        if (existingOspf) {
          if (spf.cost + 1 < existingOspf.cost) {
            existingOspf.cost = spf.cost + 1;
            existingOspf.nextHop = spf.firstNextHop;
            existingOspf.outIf = spf.firstOutIf;
          }
        } else {
          routingTables[srcDev.id].push({
            destination: net,
            mask: l3.mask,
            prefixLen: prefix,
            protocol: 'OSPF',
            preference: 10,
            cost: spf.cost + 1,
            nextHop: spf.firstNextHop,
            outIf: spf.firstOutIf,
            active: true,
          });
        }
      }
    }
  }

  // 4.5 RIP distance-vector calculation (H3C `rip` / version 2 / network / silent-interface)
  {
    const ripCovers = (dev: Device, ip: string, mask: string): boolean => {
      if (!dev.rip || dev.rip.networks.length === 0) return false;
      const net = networkAddress(ip, mask);
      if (dev.rip.networks.includes(net)) return true;
      const first = Number(ip.split('.')[0]);
      const classMask = first < 128 ? '255.0.0.0' : first < 192 ? '255.255.0.0' : '255.255.255.0';
      return dev.rip.networks.includes(networkAddress(ip, classMask));
    };

    interface RipEdge { from: string; to: string; fromIp: string; toIf: string; }
    const ripEdges: RipEdge[] = [];
    const ripNodes = new Set<string>();
    for (const link of topology.links) {
      if (link.down) continue;
      const a = topology.devices[link.fromDeviceId];
      const b = topology.devices[link.toDeviceId];
      if (!a?.rip || !b?.rip) continue;
      const aIf = a.interfaces[link.fromIf];
      const bIf = b.interfaces[link.toIf];
      if (!aIf?.ip || !bIf?.ip || !aIf.mask || !bIf.mask) continue;
      if (!interfaceUp[a.id]?.[aIf.name] || !interfaceUp[b.id]?.[bIf.name]) continue;
      if (networkAddress(aIf.ip, aIf.mask) !== networkAddress(bIf.ip, bIf.mask)) continue;
      if (!ripCovers(a, aIf.ip, aIf.mask) || !ripCovers(b, bIf.ip, bIf.mask)) continue;
      ripNodes.add(a.id);
      ripNodes.add(b.id);
      // silent-interface 只收不发
      if (!a.rip.silentInterfaces.includes(aIf.name)) {
        ripEdges.push({ from: a.id, to: b.id, fromIp: aIf.ip, toIf: bIf.name });
      }
      if (!b.rip.silentInterfaces.includes(bIf.name)) {
        ripEdges.push({ from: b.id, to: a.id, fromIp: bIf.ip, toIf: aIf.name });
      }
    }

    interface RipRoute { mask: string; prefix: number; cost: number; nextHop: string; outIf: string; }
    const ripTables: Record<string, Map<string, RipRoute>> = {};
    for (const id of ripNodes) {
      ripTables[id] = new Map();
      const dev = topology.devices[id];
      for (const rif of Object.values(dev.interfaces)) {
        if (!isL3Interface(dev, rif) || !interfaceUp[id]?.[rif.name]) continue;
        const l3 = getEffectiveL3Ip(dev, rif.name, dhcpLeases);
        if (!l3 || !ripCovers(dev, l3.ip, l3.mask)) continue;
        const prefix = maskToPrefix(l3.mask);
        if (prefix === null) continue;
        const net = networkAddress(l3.ip, l3.mask);
        ripTables[id].set(`${net}/${prefix}`, { mask: l3.mask, prefix, cost: 0, nextHop: '', outIf: rif.name });
      }
    }
    // Bellman-Ford 松弛，最多 15 跳
    for (let iter = 0; iter < 16; iter++) {
      let changed = false;
      for (const edge of ripEdges) {
        const srcTable = ripTables[edge.from];
        const dstTable = ripTables[edge.to];
        if (!srcTable || !dstTable) continue;
        for (const [key, r] of srcTable.entries()) {
          const cost = r.cost + 1;
          if (cost > 15) continue;
          const existing = dstTable.get(key);
          if (!existing || cost < existing.cost) {
            dstTable.set(key, { mask: r.mask, prefix: r.prefix, cost, nextHop: edge.fromIp, outIf: edge.toIf });
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
    for (const [devId, table] of Object.entries(ripTables)) {
      for (const [key, r] of table.entries()) {
        if (r.cost === 0) continue; // 本地直连已有 Direct 路由
        const [net] = key.split('/');
        const alreadyDirect = routingTables[devId].some(
          (x) => x.protocol === 'Direct' && x.destination === net && x.prefixLen === r.prefix
        );
        if (alreadyDirect) continue;
        routingTables[devId].push({
          destination: net,
          mask: r.mask,
          prefixLen: r.prefix,
          protocol: 'RIP',
          preference: 100,
          cost: r.cost,
          nextHop: r.nextHop,
          outIf: r.outIf,
          active: true,
        });
      }
    }
  }

  // 5. Static routes (with iterative next-hop resolution so recursive & floating routes work!)
  for (const dev of Object.values(topology.devices)) {
    if (dev.type === 'pc' || dev.type === 'l2-switch' || dev.type === 'ap' || dev.type === 'sta') continue;
    for (const sr of dev.staticRoutes) {
      const prefix = maskToPrefix(sr.mask);
      if (prefix === null) continue;
      const destNet = networkAddress(sr.destination, sr.mask);

      // Find if nextHop is reachable via a Direct route on this device
      const directMatch = routingTables[dev.id].find(
        (r) => r.protocol === 'Direct' && ipInNetwork(sr.nextHop, r.destination, r.mask)
      );
      if (directMatch) {
        routingTables[dev.id].push({
          destination: destNet,
          mask: sr.mask,
          prefixLen: prefix,
          protocol: 'Static',
          preference: sr.preference,
          cost: 0,
          nextHop: sr.nextHop,
          outIf: directMatch.outIf,
          active: true,
        });
      } else {
        routingTables[dev.id].push({
          destination: destNet,
          mask: sr.mask,
          prefixLen: prefix,
          protocol: 'Static',
          preference: sr.preference,
          cost: 0,
          nextHop: sr.nextHop,
          outIf: '-',
          active: false,
        });
      }
    }
  }

  // Sort routing tables & select best active route per prefix
  for (const devId of Object.keys(routingTables)) {
    routingTables[devId].sort((a, b) => {
      if (b.prefixLen !== a.prefixLen) return b.prefixLen - a.prefixLen;
      if (a.preference !== b.preference) return a.preference - b.preference;
      return a.cost - b.cost;
    });

    // If multiple active routes exist for same destination/prefixLen with different preferences,
    // only lowest preference ones remain active (floating static route backup!).
    const bestPrefByPrefix = new Map<string, number>();
    for (const r of routingTables[devId]) {
      if (!r.active) continue;
      const key = `${r.destination}/${r.prefixLen}`;
      const best = bestPrefByPrefix.get(key);
      if (best === undefined) {
        bestPrefByPrefix.set(key, r.preference);
      } else if (r.preference > best) {
        r.active = false;
      }
    }
  }

  return {
    interfaceUp,
    routingTables,
    ospfNeighbors,
    ospfRouterIds,
    macTables,
    arpTables,
    apOnline,
    radioUp,
    wireless,
    dhcpLeases,
  };
}

function lookupBestRoute(routes: RouteEntry[], targetIp: string): RouteEntry | null {
  for (const r of routes) {
    if (!r.active) continue;
    if (ipInNetwork(targetIp, r.destination, r.mask)) {
      return r;
    }
  }
  return null;
}

/** Match one ACL rule against a packet (advanced fields optional). */
function aclRuleMatches(
  rule: AclRule,
  srcIp: string,
  dstIp?: string,
  proto?: 'icmp' | 'tcp' | 'udp',
  dport?: number
): boolean {
  if (rule.protocol && rule.protocol !== 'ip') {
    if (!proto || rule.protocol !== proto) return false;
  }
  if (rule.source !== 'any' && !matchesWildcard(srcIp, rule.source, rule.wildcard ?? '0.0.0.0')) return false;
  if (rule.destination && rule.destination !== 'any') {
    if (!dstIp || !matchesWildcard(dstIp, rule.destination, rule.destWildcard ?? '0.0.0.0')) return false;
  }
  if (rule.destPortOp) {
    if (dport === undefined) return false;
    if (rule.destPortOp === 'eq' && dport !== rule.destPort) return false;
    if (rule.destPortOp === 'range' && (dport < (rule.destPort ?? 0) || dport > (rule.destPortEnd ?? 0))) return false;
  }
  return true;
}

function evaluateAcl(
  rules: AclRule[] | undefined,
  srcIp: string,
  dstIp?: string,
  proto?: 'icmp' | 'tcp' | 'udp',
  dport?: number
): boolean {
  if (!rules || rules.length === 0) return false;
  for (const rule of rules) {
    if (aclRuleMatches(rule, srcIp, dstIp, proto, dport)) {
      return rule.action === 'permit';
    }
  }
  return false;
}

/** H3C `packet-filter` on an interface: returns deny description or null (default permit). */
export function packetFilterDenies(
  dev: Device,
  ifName: string | undefined,
  direction: 'inbound' | 'outbound',
  srcIp: string,
  dstIp: string,
  proto?: 'icmp' | 'tcp' | 'udp',
  dport?: number
): string | null {
  if (!ifName) return null;
  const f = dev.interfaces[ifName]?.packetFilters?.find((x) => x.direction === direction);
  if (!f) return null;
  const rules = dev.acls[f.acl] ?? [];
  for (const r of rules) {
    if (aclRuleMatches(r, srcIp, dstIp, proto, dport)) {
      return r.action === 'deny'
        ? `${dev.name} 接口 ${ifName} ${direction} 命中 ACL ${f.acl} rule ${r.id}（deny），报文丢弃`
        : null;
    }
  }
  return null; // H3C packet-filter 默认放行未匹配流量
}

function findDeviceOwningIp(
  topology: Topology,
  ifUp: Record<string, Record<string, boolean>>,
  ip: string
): { device: Device; ifName: string } | null {
  for (const dev of Object.values(topology.devices)) {
    for (const iface of Object.values(dev.interfaces)) {
      if (!ifUp[dev.id]?.[iface.name]) continue;
      const l3 = getEffectiveL3Ip(dev, iface.name);
      if (l3 && l3.ip === ip) {
        return { device: dev, ifName: iface.name };
      }
    }
  }
  return null;
}

/**
 * Forward one IP packet (forward or reply) hop-by-hop across L2 & L3 topology.
 */
function traceOneWay(
  topology: Topology,
  state: ComputedNetworkState,
  startDevId: string,
  srcIp: string,
  dstIp: string,
  direction: 'forward' | 'reply',
  startStep: number
): {
  delivered: boolean;
  deliveredDevId?: string;
  deliveredIfName?: string;
  translatedSrcIp: string;
  hops: HopTrace[];
  dropReason?: string;
  beginnerTip?: string;
} {
  const hops: HopTrace[] = [];
  let step = startStep;
  let curDevId = startDevId;
  let curInIf: string | undefined;
  let currentSrcIp = srcIp;
  const visitedL3 = new Set<string>();
  const MAX_HOPS = 16;

  const startDev = topology.devices[startDevId];
  if (!startDev) {
    return {
      delivered: false,
      translatedSrcIp: currentSrcIp,
      hops,
      dropReason: '源设备不存在',
      beginnerTip: '请先在拓扑中选中一台已配置 IP 的设备。',
    };
  }

  hops.push({
    step: step++,
    deviceId: startDev.id,
    deviceName: startDev.name,
    action: 'originate',
    detail:
      direction === 'forward'
        ? `${startDev.name} 发出 ICMP Echo Request (${currentSrcIp} -> ${dstIp})`
        : `${startDev.name} 回复 ICMP Echo Reply (${currentSrcIp} -> ${dstIp})`,
    direction,
  });

  // Check if dstIp belongs to startDev itself
  const ownIf = Object.values(startDev.interfaces).find((iface) => {
    if (!state.interfaceUp[startDev.id]?.[iface.name]) return false;
    const l3 = getEffectiveL3Ip(startDev, iface.name, state.dhcpLeases);
    return l3?.ip === dstIp;
  });
  if (ownIf) {
    hops.push({
      step: step++,
      deviceId: startDev.id,
      deviceName: startDev.name,
      inIf: ownIf.name,
      action: 'deliver',
      detail: `目的 IP ${dstIp} 为本机接口 ${ownIf.name}，直接响应`,
      direction,
    });
    return {
      delivered: true,
      deliveredDevId: startDev.id,
      deliveredIfName: ownIf.name,
      translatedSrcIp: currentSrcIp,
      hops,
    };
  }

  for (let hopCount = 0; hopCount < MAX_HOPS; hopCount++) {
    const curDev = topology.devices[curDevId];
    if (!curDev) break;

    // 目的 IP 是本机接口：本地交付（ping 路由器/三层交换机接口 IP 的场景）
    const ownIfHere = Object.values(curDev.interfaces).find((iface) => {
      if (!state.interfaceUp[curDev.id]?.[iface.name]) return false;
      const l3 = getEffectiveL3Ip(curDev, iface.name, state.dhcpLeases);
      return l3?.ip === dstIp;
    });
    if (ownIfHere) {
      const pfSelf = packetFilterDenies(curDev, curInIf, 'inbound', currentSrcIp, dstIp, 'icmp');
      if (pfSelf) {
        hops.push({ step: step++, deviceId: curDev.id, deviceName: curDev.name, inIf: curInIf, action: 'drop', detail: pfSelf, direction });
        return { delivered: false, translatedSrcIp: currentSrcIp, hops, dropReason: pfSelf, beginnerTip: '报文被接口上的 packet-filter ACL 拒绝：检查 rule 的 source/destination 与挂接方向。' };
      }
      hops.push({
        step: step++,
        deviceId: curDev.id,
        deviceName: curDev.name,
        inIf: ownIfHere.name,
        action: 'deliver',
        detail: `目的 IP ${dstIp} 为本机接口 ${ownIfHere.name}，直接响应`,
        direction,
      });
      return {
        delivered: true,
        deliveredDevId: curDev.id,
        deliveredIfName: ownIfHere.name,
        translatedSrcIp: currentSrcIp,
        hops,
      };
    }

    if (visitedL3.has(curDevId)) {
      const reason = `在 ${curDev.name} 检测到路由环路（TTL 超时）`;
      hops.push({
        step: step++,
        deviceId: curDev.id,
        deviceName: curDev.name,
        action: 'drop',
        detail: reason,
        direction,
      });
      return {
        delivered: false,
        translatedSrcIp: currentSrcIp,
        hops,
        dropReason: reason,
        beginnerTip: `两台设备的静态路由互相指向了对方，请检查 ${curDev.name} 的下一跳地址。`,
      };
    }
    visitedL3.add(curDevId);

    const routes = state.routingTables[curDev.id] || [];
    const route = lookupBestRoute(routes, dstIp);

    if (!route) {
      const reason =
        curDev.type === 'pc' || curDev.type === 'sta'
          ? `${curDev.name} 无法到达 ${dstIp}（未配置默认网关或网段不匹配）`
          : `${curDev.name} 路由表中没有去往 ${dstIp} 的路由，报文丢弃`;
      hops.push({
        step: step++,
        deviceId: curDev.id,
        deviceName: curDev.name,
        action: 'drop',
        detail: reason,
        direction,
      });
      const tip =
        curDev.type === 'pc' || curDev.type === 'sta'
          ? `检查 ${curDev.name} 的 IP/子网掩码是否填错，跨网段通信需要把“默认网关”设为连接它的路由器或三层交换机接口 IP。`
          : direction === 'reply'
          ? `去程已经成功到达目标！但回程报文在 ${curDev.name} 丢包：${curDev.name} 缺少去往源网段 ${srcIp} 的路由（新手最常忘配“回程路由”）。`
          : `在 ${curDev.name} 上缺少去往 ${dstIp} 的路由，请配置静态路由（ip route-static）或开启 OSPF 宣告网段。`;
      return {
        delivered: false,
        translatedSrcIp: currentSrcIp,
        hops,
        dropReason: reason,
        beginnerTip: tip,
      };
    }

    const outIf = curDev.interfaces[route.outIf];
    if (!outIf || !state.interfaceUp[curDev.id]?.[route.outIf]) {
      const reason = `${curDev.name} 出接口 ${route.outIf} 处于 DOWN 状态`;
      hops.push({
        step: step++,
        deviceId: curDev.id,
        deviceName: curDev.name,
        outIf: route.outIf,
        action: 'drop',
        detail: reason,
        direction,
      });
      return {
        delivered: false,
        translatedSrcIp: currentSrcIp,
        hops,
        dropReason: reason,
        beginnerTip: `检查 ${curDev.name} 的接口 ${route.outIf} 是否正确连线，以及是否忘记执行 undo shutdown。`,
      };
    }

    // H3C packet-filter（接口挂 ACL）：入方向 / 出方向，ICMP 报文
    const pfDeny =
      packetFilterDenies(curDev, curInIf, 'inbound', currentSrcIp, dstIp, 'icmp') ??
      packetFilterDenies(curDev, route.outIf, 'outbound', currentSrcIp, dstIp, 'icmp');
    if (pfDeny) {
      hops.push({
        step: step++,
        deviceId: curDev.id,
        deviceName: curDev.name,
        inIf: curInIf,
        outIf: route.outIf,
        action: 'drop',
        detail: pfDeny,
        direction,
      });
      return {
        delivered: false,
        translatedSrcIp: currentSrcIp,
        hops,
        dropReason: pfDeny,
        beginnerTip: `报文被接口上的 packet-filter ACL 拒绝：检查 rule 的 source/destination 与挂接方向（inbound 在入接口、outbound 在出接口）。`,
      };
    }

    // Firewall inter-zone security policy (stateful: reply traffic of an allowed session passes)
    if (curDev.type === 'firewall' && direction === 'forward' && curInIf) {
      const zoneOf = (ifn?: string) =>
        Object.entries(curDev.zones || {}).find(([, ifs]) => ifs.includes(ifn || ''))?.[0];
      const inZone = zoneOf(curInIf);
      const outZone = zoneOf(route.outIf);
      let denyReason: string | null = null;
      if (!inZone || !outZone) {
        denyReason = `${curDev.name} 接口 ${!inZone ? curInIf : route.outIf} 未加入安全域，报文丢弃`;
      } else if (inZone !== outZone) {
        const ipMatch = (ip: string, net?: string, mask?: string) =>
          !net || net === 'any' || ipInNetwork(ip, net, mask || '255.255.255.255');
        const rule = (curDev.securityPolicy || []).find(
          (r) =>
            (!r.sourceZone || r.sourceZone === inZone) &&
            (!r.destinationZone || r.destinationZone === outZone) &&
            ipMatch(currentSrcIp, r.sourceIp, r.sourceMask) &&
            ipMatch(dstIp, r.destinationIp, r.destinationMask)
        );
        if (!rule) {
          denyReason = `${curDev.name} 域间 ${inZone} -> ${outZone} 无放行规则，命中默认拒绝`;
        } else if (rule.action === 'deny') {
          denyReason = `${curDev.name} 命中安全策略规则 ${rule.name}（deny），报文丢弃`;
        }
      }
      if (denyReason) {
        hops.push({
          step: step++,
          deviceId: curDev.id,
          deviceName: curDev.name,
          inIf: curInIf,
          outIf: route.outIf,
          action: 'drop',
          detail: denyReason,
          direction,
        });
        return {
          delivered: false,
          translatedSrcIp: currentSrcIp,
          hops,
          dropReason: denyReason,
          beginnerTip: `防火墙默认拒绝域间流量：先 security-zone name Trust/Untrust 并 import interface 把接口划入安全域，再 security-policy ip 下 rule name xxx 配 source-zone / destination-zone / action pass。`,
        };
      }
    }

    // NAT outbound translation (on forward path): Easy IP (interface IP) or address-group pool
    if (direction === 'forward' && outIf.natOutboundAcl !== undefined) {
      const aclRules = curDev.acls[outIf.natOutboundAcl];
      const pool = outIf.natOutboundGroup !== undefined ? curDev.natAddressGroups?.[outIf.natOutboundGroup] : undefined;
      const translatedIp = pool ? pool.start : outIf.ip;
      if (evaluateAcl(aclRules, currentSrcIp, dstIp, 'icmp') && translatedIp) {
        const oldIp = currentSrcIp;
        currentSrcIp = translatedIp;
        hops.push({
          step: step++,
          deviceId: curDev.id,
          deviceName: curDev.name,
          outIf: outIf.name,
          action: 'nat',
          detail: pool
            ? `${curDev.name} 在 ${outIf.name} 触发地址池 NAT（address-group ${outIf.natOutboundGroup}）：源 IP ${oldIp} -> ${currentSrcIp}`
            : `${curDev.name} 在 ${outIf.name} 触发 Easy IP NAT：源 IP ${oldIp} -> ${currentSrcIp}`,
          direction,
        });
      }
    }

    // Next L3 IP to resolve via ARP in L2 domain:
    // If Direct route, ARP target is dstIp; if Static/OSPF, ARP target is route.nextHop.
    const nextL3Ip = route.protocol === 'Direct' ? dstIp : route.nextHop;

    if (curDev.type !== 'pc') {
      hops.push({
        step: step++,
        deviceId: curDev.id,
        deviceName: curDev.name,
        outIf: route.outIf,
        action: 'l3-route',
        detail: `${curDev.name} 命中 ${route.protocol} 路由 (${route.destination}/${route.prefixLen})，从 ${route.outIf} 转发，寻找下一跳 ${nextL3Ip}`,
        direction,
      });
    }

    const { peers, drops } = discoverL2DomainPeers(topology, state.interfaceUp, curDev.id, route.outIf);

    // Find peer owning nextL3Ip
    const matchedPeer = peers.find((p) => {
      const pDev = topology.devices[p.deviceId];
      if (!pDev) return false;
      const l3 = getEffectiveL3Ip(pDev, p.ifName, state.dhcpLeases);
      return l3?.ip === nextL3Ip;
    });

    if (!matchedPeer) {
      const l2Reason =
        drops.length > 0
          ? drops[0].reason
          : `${curDev.name} 从 ${route.outIf} 发送 ARP 请求 ${nextL3Ip} 超时，二层不可达`;
      hops.push({
        step: step++,
        deviceId: drops[0]?.deviceId ?? curDev.id,
        deviceName: drops[0]?.deviceName ?? curDev.name,
        inIf: drops[0]?.ifName,
        action: 'drop',
        detail: l2Reason,
        direction,
      });

      const tip =
        drops.length > 0
          ? `二层转发受阻：${drops[0].reason}。请检查对应交换机的 VLAN 创建、Access PVID 与 Trunk 放行列表（allow-pass / permit）。`
          : `在同一广播域内找不到 ${nextL3Ip}：请确认对端设备接口 IP 是否配在同一网段、对端端口是否 UP，或中间交换机是否隔离了 VLAN。`;

      return {
        delivered: false,
        translatedSrcIp: currentSrcIp,
        hops,
        dropReason: l2Reason,
        beginnerTip: tip,
      };
    }

    // Append intermediate L2 switch hops for visualization
    for (const seg of matchedPeer.path) {
      const segDev = topology.devices[seg.deviceId];
      if (segDev && (segDev.type === 'l2-switch' || segDev.type === 'ap' || ((segDev.type === 'l3-switch' || segDev.type === 'ac') && seg.deviceId !== curDev.id && seg.deviceId !== matchedPeer.deviceId))) {
        hops.push({
          step: step++,
          deviceId: seg.deviceId,
          deviceName: seg.deviceName,
          inIf: seg.inIf,
          outIf: seg.outIf,
          linkId: seg.linkId,
          vlanId: seg.vlanId,
          action: 'l2-forward',
          detail: `${seg.deviceName} 二层转发 (${seg.inIf ?? ''} -> ${seg.outIf ?? ''}${seg.vlanId ? `, VLAN ${seg.vlanId}` : ''})`,
          direction,
        });
      } else if (seg.linkId) {
        // Attach linkId to previous hop so canvas can animate the wire!
        const lastHop = hops[hops.length - 1];
        if (lastHop && !lastHop.linkId) {
          lastHop.linkId = seg.linkId;
        }
      }
    }

    const peerDev = topology.devices[matchedPeer.deviceId]!;
    const peerIp = getEffectiveL3Ip(peerDev, matchedPeer.ifName, state.dhcpLeases)?.ip;

    if (peerIp === dstIp) {
      hops.push({
        step: step++,
        deviceId: peerDev.id,
        deviceName: peerDev.name,
        inIf: matchedPeer.ifName,
        action: 'deliver',
        detail: `报文成功抵达目的主机 ${peerDev.name} (${matchedPeer.ifName}: ${dstIp})`,
        direction,
      });
      return {
        delivered: true,
        deliveredDevId: peerDev.id,
        deliveredIfName: matchedPeer.ifName,
        translatedSrcIp: currentSrcIp,
        hops,
      };
    }

    // Move to next L3 router/L3-switch hop
    curDevId = peerDev.id;
    curInIf = matchedPeer.ifName;
  }

  return {
    delivered: false,
    translatedSrcIp: currentSrcIp,
    hops,
    dropReason: '超过最大跳数 (TTL=0)',
    beginnerTip: '数据包转发跳数过多，可能存在路由环路。',
  };
}

/** Echo-reply TTL base by platform: Comware 255, Windows-like PC/STA 128, Linux-like Server 64. */
export function ttlBaseFor(device?: Device): number {
  if (!device) return 128;
  if (device.type === 'pc' || device.type === 'sta') return device.model === 'Server' ? 64 : 128;
  return 255;
}

function findIpOwner(topology: Topology, state: ComputedNetworkState, ip: string): Device | undefined {
  return Object.values(topology.devices).find(
    (d) =>
      d.pcConfig?.ip === ip ||
      state.dhcpLeases[d.id]?.ip === ip ||
      Object.values(d.interfaces).some((i) => i.ip === ip)
  );
}

export function simulatePing(
  topology: Topology,
  state: ComputedNetworkState,
  sourceDeviceId: string,
  targetIp: string
): PingResult {
  // Re-attach virtual wireless wires so traces cross STA <-> AP associations.
  if (Object.keys(state.wireless).length > 0) {
    topology = {
      ...topology,
      links: [
        ...topology.links,
        ...Object.entries(state.wireless).map(([staId, w]) => ({
          id: `wlan-${staId}`,
          fromDeviceId: staId,
          fromIf: 'Wlan0',
          toDeviceId: w.apId,
          toIf: 'Radio1',
        })),
      ],
    };
  }
  const srcDev = topology.devices[sourceDeviceId];
  if (!srcDev) {
    return {
      success: false,
      sourceDeviceId,
      sourceIp: '',
      targetIp,
      rttMs: 0,
      hops: [],
      summaryReason: '源设备不存在',
      beginnerTip: '请选择有效的源设备。',
      cliLines: ['Error: Source device not found.'],
    };
  }

  if (!isValidIpv4(targetIp)) {
    return {
      success: false,
      sourceDeviceId,
      sourceIp: '',
      targetIp,
      rttMs: 0,
      hops: [],
      summaryReason: `无效的目标 IP 地址: ${targetIp}`,
      beginnerTip: '请输入合法的 IPv4 地址，例如 192.168.1.10。',
      cliLines: [`Error: Invalid IP address ${targetIp}.`],
    };
  }

  // Loopback / pinging own address never leaves the device (works with no IP/link)
  const ownIps = new Set<string>([
    ...(srcDev.pcConfig?.ip ? [srcDev.pcConfig.ip] : []),
    ...Object.values(srcDev.interfaces).map((i) => i.ip).filter(Boolean) as string[],
  ]);
  if (targetIp.startsWith('127.') || ownIps.has(targetIp)) {
    const ttl = ttlBaseFor(srcDev);
    return {
      success: true,
      sourceDeviceId,
      sourceIp: targetIp,
      targetIp,
      rttMs: 1,
      ttl,
      reqTtl: ttl,
      hops: [],
      summaryReason: '本机回环通信正常',
      beginnerTip: '127.0.0.1 是本机回环地址，ping 通说明本机 TCP/IP 协议栈正常。',
      cliLines: [
        `  PING ${targetIp}: 56 data bytes, press CTRL_C to break`,
        ...[1, 2, 3, 4, 5].map((n) => `    Reply from ${targetIp}: bytes=56 Sequence=${n} ttl=${ttl} time=1 ms`),
        ``,
        `  --- ${targetIp} ping statistics ---`,
        `    5 packet(s) transmitted`,
        `    5 packet(s) received`,
        `    0.00% packet loss`,
        `    round-trip min/avg/max = 1/1/1 ms`,
      ],
    };
  }

  // Determine source IP
  let sourceIp = '';
  if (srcDev.type === 'pc' || srcDev.type === 'sta') {
    const lease = state.dhcpLeases[srcDev.id];
    const effIp = lease?.ip || srcDev.pcConfig?.ip || '';
    const effMask = lease?.mask || srcDev.pcConfig?.mask || '';
    const portName = srcDev.type === 'pc' ? 'Eth0' : 'Wlan0';
    if (!effIp || !isValidIpv4(effIp)) {
      return {
        success: false,
        sourceDeviceId,
        sourceIp: '',
        targetIp,
        rttMs: 0,
        hops: [],
        summaryReason: `${srcDev.name} 尚未配置 IP 地址`,
        beginnerTip:
          srcDev.type === 'sta'
            ? `先给 ${srcDev.name} 配置地址：终端里 ipconfig <ip> <mask> <gateway>，或 ssid <名称> 关联 AP 后由 DHCP 自动获取。`
            : `先给 ${srcDev.name} 配上 IP 地址和子网掩码（可以在拓扑里点它填写，或在 PC 终端敲 ipconfig <ip> <mask> <gateway>）。`,
        cliLines: ['Error: Local host has no IP address configured.'],
      };
    }
    if (!state.interfaceUp[srcDev.id]?.[portName]) {
      return {
        success: false,
        sourceDeviceId,
        sourceIp: effIp,
        targetIp,
        rttMs: 0,
        hops: [],
        summaryReason:
          srcDev.type === 'sta'
            ? `${srcDev.name} 未关联到任何 AP（SSID 不匹配或超出射频范围）`
            : `${srcDev.name} 网线未连接或对端端口已关闭`,
        beginnerTip:
          srcDev.type === 'sta'
            ? `检查 ${srcDev.name} 的 ssid 是否与 AP 广播的一致、是否拖到 AP 附近（射频范围内），以及 AC 上 service-template / radio 是否 enable。`
            : `检查 ${srcDev.name} 的连线以及对端交换机/路由器端口是否为 UP。`,
        cliLines: [`PING ${targetIp}: 56 data bytes, press CTRL_C to break`, '  Request time out', '  Request time out'],
      };
    }
    sourceIp = effIp;
    void effMask;
  } else {
    // Router / L3 switch picks best matching outgoing interface IP, or first UP L3 IP
    const route = lookupBestRoute(state.routingTables[srcDev.id] || [], targetIp);
    const preferredIf = route ? srcDev.interfaces[route.outIf] : undefined;
    if (preferredIf?.ip) {
      sourceIp = preferredIf.ip;
    } else {
      const anyUp = Object.values(srcDev.interfaces).find(
        (i) => state.interfaceUp[srcDev.id]?.[i.name] && i.ip
      );
      sourceIp = anyUp?.ip ?? '';
    }
    if (!sourceIp) {
      return {
        success: false,
        sourceDeviceId,
        sourceIp: '',
        targetIp,
        rttMs: 0,
        hops: [],
        summaryReason: `${srcDev.name} 没有可用的 UP 三层接口 IP`,
        beginnerTip: `请先在 ${srcDev.name} 的至少一个三层接口上配置 IP 并保证端口 UP。`,
        cliLines: ['Error: No UP Layer-3 interface with IP address on this device.'],
      };
    }
  }

  // Forward trace
  const fwd = traceOneWay(topology, state, sourceDeviceId, sourceIp, targetIp, 'forward', 1);
  if (!fwd.delivered || !fwd.deliveredDevId) {
    const cliLines = [
      `  PING ${targetIp}: 56 data bytes, press CTRL_C to break`,
      `    Request time out`,
      `    Request time out`,
      `    Request time out`,
      `    Request time out`,
      `    Request time out`,
      ``,
      `  --- ${targetIp} ping statistics ---`,
      `    5 packet(s) transmitted`,
      `    0 packet(s) received`,
      `    100.00% packet loss`,
      `  [诊断提示] ${fwd.dropReason ?? '不可达'}`,
    ];
    return {
      success: false,
      sourceDeviceId,
      sourceIp,
      targetIp,
      rttMs: 0,
      hops: fwd.hops,
      summaryReason: fwd.dropReason ?? '不可达',
      beginnerTip: fwd.beginnerTip ?? '请检查路径上的接口状态、VLAN 与路由表。',
      cliLines,
    };
  }

  // Reply trace (note: if Easy IP NAT occurred, reply goes to translatedSrcIp and returns!)
  const replyTargetIp = fwd.translatedSrcIp;
  const reply = traceOneWay(
    topology,
    state,
    fwd.deliveredDevId,
    targetIp,
    replyTargetIp,
    'reply',
    fwd.hops.length + 1
  );

  // If NAT happened and reply reached NAT router's public interface, consider NAT session translated back
  const allHops = [...fwd.hops, ...reply.hops];
  if (!reply.delivered) {
    const cliLines = [
      `  PING ${targetIp}: 56 data bytes, press CTRL_C to break`,
      `    Request time out`,
      `    Request time out`,
      `    Request time out`,
      `    Request time out`,
      `    Request time out`,
      ``,
      `  --- ${targetIp} ping statistics ---`,
      `    5 packet(s) transmitted`,
      `    0 packet(s) received`,
      `    100.00% packet loss`,
      `  [诊断提示] ${reply.dropReason ?? '回程路由不可达'}`,
    ];
    return {
      success: false,
      sourceDeviceId,
      sourceIp,
      targetIp,
      rttMs: 0,
      hops: allHops,
      summaryReason: reply.dropReason ?? '回程丢包',
      beginnerTip: reply.beginnerTip ?? '去程已达目标，请检查目标侧的网关或回程路由。',
      cliLines,
    };
  }

  const hopCount = Math.max(1, fwd.hops.filter((h) => h.action === 'l3-route').length + 1);
  const rttMs = hopCount * 4 + 2;
  const ttl = Math.max(1, ttlBaseFor(findIpOwner(topology, state, targetIp)) - fwd.hops.filter((h) => h.action === 'l3-route').length);
  const reqTtl = ttlBaseFor(topology.devices[sourceDeviceId]);

  const cliLines = [
    `  PING ${targetIp}: 56 data bytes, press CTRL_C to break`,
    `    Reply from ${targetIp}: bytes=56 Sequence=1 ttl=${ttl} time=${rttMs} ms`,
    `    Reply from ${targetIp}: bytes=56 Sequence=2 ttl=${ttl} time=${rttMs - 1} ms`,
    `    Reply from ${targetIp}: bytes=56 Sequence=3 ttl=${ttl} time=${rttMs} ms`,
    `    Reply from ${targetIp}: bytes=56 Sequence=4 ttl=${ttl} time=${rttMs + 1} ms`,
    `    Reply from ${targetIp}: bytes=56 Sequence=5 ttl=${ttl} time=${rttMs} ms`,
    ``,
    `  --- ${targetIp} ping statistics ---`,
    `    5 packet(s) transmitted`,
    `    5 packet(s) received`,
    `    0.00% packet loss`,
    `    round-trip min/avg/max = ${rttMs - 1}/${rttMs}/${rttMs + 1} ms`,
  ];

  return {
    success: true,
    sourceDeviceId,
    sourceIp,
    targetIp,
    rttMs,
    ttl,
    reqTtl,
    hops: allHops,
    summaryReason: `双向通信正常（往返 ${rttMs} ms）`,
    beginnerTip: `太棒了！数据包经过 ${fwd.hops.length} 步顺利到达 ${targetIp} 并成功原路返回。`,
    cliLines,
  };
}

export function simulateTracert(
  topology: Topology,
  state: ComputedNetworkState,
  sourceDeviceId: string,
  targetIp: string
): string[] {
  const res = simulatePing(topology, state, sourceDeviceId, targetIp);
  const lines = [` traceroute to ${targetIp}, 30 hops max`];
  const l3Hops = res.hops.filter(
    (h) => h.direction === 'forward' && (h.action === 'l3-route' || h.action === 'deliver')
  );
  if (l3Hops.length === 0) {
    lines.push(` 1  *  *  *  (${res.summaryReason})`);
    return lines;
  }
  l3Hops.forEach((h, idx) => {
    const dev = topology.devices[h.deviceId];
    const ifObj = dev && h.inIf ? dev.interfaces[h.inIf] : dev && h.outIf ? dev.interfaces[h.outIf] : undefined;
    const ip =
      h.action === 'deliver'
        ? targetIp
        : ifObj?.ip || dev?.pcConfig?.ip || h.deviceName;
    lines.push(` ${idx + 1}  ${ip} (${h.deviceName})  ${(idx + 1) * 3} ms  ${(idx + 1) * 3} ms  ${(idx + 1) * 3} ms`);
  });
  if (!res.success) {
    lines.push(` ${l3Hops.length + 1}  *  *  *  (${res.summaryReason})`);
  }
  return lines;
}

export function getFirstReachableIpOfDevice(
  topology: Topology,
  state: ComputedNetworkState,
  deviceId: string
): string | null {
  const dev = topology.devices[deviceId];
  if (!dev) return null;
  if (dev.type === 'pc' || dev.type === 'sta') {
    return state.dhcpLeases[dev.id]?.ip || dev.pcConfig?.ip || null;
  }
  for (const iface of Object.values(dev.interfaces)) {
    if (state.interfaceUp[dev.id]?.[iface.name] && iface.ip) {
      return iface.ip;
    }
  }
  for (const iface of Object.values(dev.interfaces)) {
    if (iface.ip) return iface.ip;
  }
  return null;
}

export { findDeviceOwningIp, intToIp };
