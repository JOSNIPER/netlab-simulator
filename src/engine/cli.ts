import {
  AclRule,
  CliSessionState,
  ComputedNetworkState,
  Device,
  PingResult,
  SecurityRule,
  Topology,
  VendorMode,
} from './types';
import {
  ipInNetwork,
  ipToInt,
  isValidIpv4,
  maskToPrefix,
  networkAddress,
  normalizeAreaId,
  parseMaskInput,
} from './ip';
import { formatIfFull, formatIfShort, getModelSpec, resolveInterfaceName, SESSION_START } from './vendor';
import { simulatePing, simulateTracert, packetFilterDenies } from './network';

export interface CliExecResult {
  topology: Topology;
  session: CliSessionState;
  lines: string[];
  pingResult?: PingResult;
  triggerSave?: boolean;
  clearScreen?: boolean;
}

export function createInitialSession(): CliSessionState {
  return {
    view: 'user',
    history: [],
  };
}

export function getCliPrompt(
  device: Device,
  session: CliSessionState,
  vendor: VendorMode
): string {
  if (device.type === 'pc' || device.type === 'sta') {
    return `${device.name}>`;
  }
  switch (session.view) {
    case 'user':
      return `<${device.name}>`;
    case 'system':
      return `[${device.name}]`;
    case 'interface':
      return `[${device.name}-${formatIfFull(session.currentIf || '', vendor)}]`;
    case 'ospf':
      return `[${device.name}-ospf-${session.currentOspfId ?? 1}]`;
    case 'ospf-area':
      return `[${device.name}-ospf-${session.currentOspfId ?? 1}-area-${session.currentAreaId ?? '0.0.0.0'}]`;
    case 'vlan':
      return `[${device.name}-vlan${session.currentVlanId ?? 1}]`;
    case 'acl':
      return `[${device.name}-acl-${(session.currentAclId ?? 2000) >= 3000 ? 'ipv4-adv' : 'ipv4-basic'}-${session.currentAclId ?? 2000}]`;
    case 'security-zone':
      return `[${device.name}-security-zone-${session.currentZone ?? 'Trust'}]`;
    case 'security-policy':
      return `[${device.name}-security-policy-ip]`;
    case 'policy-rule':
      return `[${device.name}-security-policy-ip-rule-${session.currentRule ?? ''}]`;
    case 'wlan-st':
      return `[${device.name}-wlan-st-${session.currentSt ?? 1}]`;
    case 'wlan-ap':
      return `[${device.name}-wlan-ap-${session.currentAp ?? ''}]`;
    case 'wlan-radio':
      return `[${device.name}-wlan-ap-${session.currentAp ?? ''}-radio-${session.currentRadio ?? 1}]`;
    case 'dhcp-pool':
      return `[${device.name}-dhcp-pool-${session.currentPool ?? ''}]`;
    case 'rip':
      return `[${device.name}-rip-${session.currentRipId ?? 1}]`;
    case 'luser': {
      const u = device.localUsers?.[session.currentUser ?? ''];
      return `[${device.name}-luser-${u?.class ?? 'manage'}-${session.currentUser ?? ''}]`;
    }
    case 'vty':
      return `[${device.name}-line-vty${device.vty?.first ?? 0}-${device.vty?.last ?? 4}]`;
    case 'nat-group':
      return `[${device.name}-address-group-${session.currentNatGroup ?? 1}]`;
  }
}

function matchPrefix(input: string, target: string): boolean {
  const a = input.toLowerCase();
  const b = target.toLowerCase();
  return a.length > 0 && b.startsWith(a);
}

function parseVlanList(tokens: string[], expandAll = false): number[] {
  const result = new Set<number>();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].toLowerCase();
    if (t === 'all') {
      if (expandAll) { for (let v = 1; v <= 4094; v++) result.add(v); }
      else for (const v of [1, 10, 20, 30, 40, 50, 100]) result.add(v);
      continue;
    }
    if (t === 'to' && i > 0 && i + 1 < tokens.length) {
      const start = Number(tokens[i - 1]);
      const end = Number(tokens[i + 1]);
      if (Number.isInteger(start) && Number.isInteger(end) && start <= end) {
        for (let v = Math.max(1, start); v <= Math.min(4094, end); v++) {
          result.add(v);
        }
      }
      i++;
      continue;
    }
    const n = Number(t);
    if (Number.isInteger(n) && n >= 1 && n <= 4094) {
      result.add(n);
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

function cloneTopology(topology: Topology): Topology {
  return structuredClone(topology);
}

function pad(str: string, width: number): string {
  if (str.length >= width) return str + ' ';
  return str + ' '.repeat(width - str.length);
}

function renderDisplayCurrentConfig(device: Device, vendor: VendorMode): string[] {
  const lines: string[] = [
    '#',
    ` sysname ${device.name}`,
    '#',
  ];

  const vlanIds = Object.keys(device.vlans)
    .map(Number)
    .filter((v) => v !== 1)
    .sort((a, b) => a - b);
  if (vlanIds.length > 0) {
    if (vendor === 'huawei') {
      lines.push(`vlan batch ${vlanIds.join(' ')}`);
    } else {
      for (const v of vlanIds) {
        lines.push(`vlan ${v}`);
      }
    }
    lines.push('#');
  }

  for (const [aclIdStr, rules] of Object.entries(device.acls)) {
    lines.push(vendor === 'huawei' ? `acl number ${aclIdStr}` : `acl basic ${aclIdStr}`);
    for (const r of rules) {
      if (r.source === 'any') {
        lines.push(` rule ${r.id} ${r.action} source any`);
      } else {
        lines.push(` rule ${r.id} ${r.action} source ${r.source} ${r.wildcard ?? '0.0.0.0'}`);
      }
    }
    lines.push('#');
  }

  for (const iface of Object.values(device.interfaces)) {
    const ifLabel = formatIfFull(iface.name, vendor);
    const body: string[] = [];

    if (iface.description) {
      body.push(` description ${iface.description}`);
    }
    if (iface.kind === 'subif' && iface.vlanTag !== undefined) {
      body.push(
        vendor === 'huawei'
          ? ` dot1q termination vid ${iface.vlanTag}`
          : ` vlan-type dot1q vid ${iface.vlanTag}`
      );
    }
    if (iface.linkMode === 'route' && device.type === 'l3-switch' && iface.kind === 'physical') {
      body.push(vendor === 'huawei' ? ' undo portswitch' : ' port link-mode route');
    }
    if (iface.ip && iface.mask) {
      body.push(` ip address ${iface.ip} ${iface.mask}`);
    }
    if (iface.kind === 'physical' && (device.type === 'l2-switch' || device.type === 'l3-switch')) {
      if (iface.linkMode === 'access' && iface.pvid !== 1) {
        body.push(' port link-type access');
        body.push(
          vendor === 'huawei'
            ? ` port default vlan ${iface.pvid}`
            : ` port access vlan ${iface.pvid}`
        );
      } else if (iface.linkMode === 'trunk') {
        body.push(' port link-type trunk');
        if (iface.pvid !== 1) {
          body.push(` port trunk pvid vlan ${iface.pvid}`);
        }
        const allowed = iface.allowedVlans.filter((v) => v !== 1);
        if (allowed.length > 0) {
          body.push(
            vendor === 'huawei'
              ? ` port trunk allow-pass vlan ${iface.allowedVlans.length > 100 ? 'all' : iface.allowedVlans.join(' ')}`
              : ` port trunk permit vlan ${iface.allowedVlans.length > 100 ? 'all' : iface.allowedVlans.join(' ')}`
          );
        }
      }
    }
    if (iface.natOutboundAcl !== undefined) {
      body.push(` nat outbound ${iface.natOutboundAcl}`);
    }
    if (!iface.adminUp) {
      body.push(' shutdown');
    }

    if (body.length > 0 || iface.kind !== 'physical') {
      lines.push(`interface ${ifLabel}`);
      lines.push(...body);
      lines.push('#');
    }
  }

  if (device.ospf) {
    lines.push(
      `ospf ${device.ospf.processId}${
        device.ospf.routerId ? ` router-id ${device.ospf.routerId}` : ''
      }`
    );
    const byArea = new Map<string, typeof device.ospf.networks>();
    for (const n of device.ospf.networks) {
      const list = byArea.get(n.area) || [];
      list.push(n);
      byArea.set(n.area, list);
    }
    for (const [area, nets] of byArea.entries()) {
      lines.push(` area ${area}`);
      for (const n of nets) {
        lines.push(`  network ${n.network} ${n.wildcard}`);
      }
    }
    lines.push('#');
  }

  for (const sr of device.staticRoutes) {
    const prefPart = sr.preference !== 60 ? ` preference ${sr.preference}` : '';
    lines.push(`ip route-static ${sr.destination} ${sr.mask} ${sr.nextHop}${prefPart}`);
  }
  if (device.staticRoutes.length > 0) {
    lines.push('#');
  }

  lines.push('return');
  return lines;
}

function renderDisplayIpInterfaceBrief(
  device: Device,
  state: ComputedNetworkState,
  vendor: VendorMode
): string[] {
  const lines: string[] = [
    '*down: administratively down',
    '(s): spoofing  (l): loopback',
    pad('Interface', 26) + pad('IP Address/Mask', 20) + pad('Physical', 10) + 'Protocol',
  ];

  for (const iface of Object.values(device.interfaces)) {
    const up = Boolean(state.interfaceUp[device.id]?.[iface.name]);
    const physical = !iface.adminUp ? '*down' : up ? 'up' : 'down';
    const protocol = up && (iface.ip || iface.kind === 'physical') ? 'up' : 'down';
    const prefix = iface.ip && iface.mask ? maskToPrefix(iface.mask) : null;
    const ipStr =
      iface.ip && prefix !== null ? `${iface.ip}/${prefix}` : 'unassigned';
    lines.push(
      pad(formatIfShort(iface.name, vendor), 26) +
        pad(ipStr, 20) +
        pad(physical, 10) +
        protocol
    );
  }
  return lines;
}

function renderDisplayRoutingTable(
  device: Device,
  state: ComputedNetworkState,
  vendor: VendorMode
): string[] {
  const routes = (state.routingTables[device.id] || []).filter((r) => r.active);
  const lines: string[] = [
    `Route Flags: R - relay, D - download to fib`,
    `------------------------------------------------------------------------------`,
    `Routing Tables: Public`,
    `         Destinations : ${routes.length}        Routes : ${routes.length}`,
    ``,
    pad('Destination/Mask', 20) +
      pad('Proto', 8) +
      pad('Pre', 5) +
      pad('Cost', 6) +
      pad('NextHop', 17) +
      'Interface',
  ];

  for (const r of routes) {
    lines.push(
      pad(`${r.destination}/${r.prefixLen}`, 20) +
        pad(r.protocol, 8) +
        pad(String(r.preference), 5) +
        pad(String(r.cost), 6) +
        pad(r.nextHop, 17) +
        formatIfShort(r.outIf, vendor)
    );
  }
  return lines;
}

function renderDisplayVlan(device: Device, vendor: VendorMode): string[] {
  const lines: string[] = [
    `The total number of vlans is : ${Object.keys(device.vlans).length}`,
    `--------------------------------------------------------------------------------`,
    pad('VID', 6) + pad('Type', 10) + 'Ports',
  ];
  const vids = Object.keys(device.vlans)
    .map(Number)
    .sort((a, b) => a - b);

  for (const vid of vids) {
    const ports: string[] = [];
    for (const iface of Object.values(device.interfaces)) {
      if (iface.kind !== 'physical') continue;
      if (iface.linkMode === 'access' && iface.pvid === vid) {
        ports.push(`UT:${formatIfShort(iface.name, vendor)}`);
      } else if (
        (iface.linkMode === 'trunk' || iface.linkMode === 'hybrid') &&
        iface.allowedVlans.includes(vid)
      ) {
        const tag = iface.pvid === vid ? 'UT' : 'TG';
        ports.push(`${tag}:${formatIfShort(iface.name, vendor)}`);
      }
    }
    lines.push(pad(String(vid), 6) + pad('common', 10) + (ports.join(' ') || '-'));
  }
  return lines;
}

function renderDisplayOspfPeer(
  device: Device,
  state: ComputedNetworkState,
  vendor: VendorMode
): string[] {
  if (!device.ospf) {
    return ['Info: OSPF process is not enabled on this device.'];
  }
  const routerId = state.ospfRouterIds[device.id] || '0.0.0.0';
  const peers = state.ospfNeighbors[device.id] || [];
  const lines: string[] = [
    `         OSPF Process ${device.ospf.processId} with Router ID ${routerId}`,
    `                         Neighbors`,
    ``,
    pad('Area', 17) +
      pad('Interface', 16) +
      pad('Neighbor ID', 17) +
      pad('Address', 16) +
      'State',
  ];

  if (peers.length === 0) {
    lines.push('  (No OSPF neighbors discovered yet)');
  } else {
    for (const p of peers) {
      lines.push(
        pad(p.area, 17) +
          pad(formatIfShort(p.localIf, vendor), 16) +
          pad(p.routerId, 17) +
          pad(p.neighborIp, 16) +
          p.state +
          (p.reason ? ` (${p.reason})` : '')
      );
    }
  }
  return lines;
}

function handleDisplayCommand(
  tokens: string[],
  device: Device,
  session: CliSessionState,
  state: ComputedNetworkState,
  vendor: VendorMode,
  topology: Topology
): string[] {
  if (tokens.length < 2) {
    return ['Error: Incomplete command. Try "display ip interface brief" or "display current-configuration".'];
  }
  const sub = tokens[1].toLowerCase();
  if (sub === '?') {
    return [
      '  current-configuration   显示当前生效配置',
      '  ip interface brief      显示接口 IP 与状态简表',
      '  ip routing-table        显示 IPv4 路由表',
      '  vlan                    显示 VLAN 信息',
      '  ospf peer               显示 OSPF 邻居状态',
      '  mac-address             显示 MAC 地址表',
      '  arp                     显示 ARP 表',
      '  version                 显示系统版本与硬件信息',
      '  acl / nat               显示 ACL / NAT 配置',
      '  hotkey / history-command / clock / this',
    ];
  }

  if (matchPrefix(sub, 'hotkey')) {
    return [
      '----------------- Hotkeys -----------------',
      'CTRL_A  Move the cursor to the beginning of the line.',
      'CTRL_B  Move the cursor one character to the left.',
      'CTRL_C  Stop the current command.',
      'CTRL_D  Erase the character at the cursor.',
      'CTRL_E  Move the cursor to the end of the line.',
      'CTRL_F  Move the cursor one character to the right.',
      'CTRL_H  Erase the character to the left of the cursor.',
      'CTRL_N  Display the next command in the history buffer.',
      'CTRL_P  Display the previous command in the history buffer.',
      'CTRL_R  Redisplay the current line.',
      'CTRL_W  Delete the word to the left of the cursor.',
      'CTRL_X  Delete all characters from the beginning of the line to the cursor.',
      'CTRL_Y  Delete all characters from the cursor to the end of the line.',
      'CTRL_Z  Return to the User View.',
      'ESC_B   Move the cursor back one word.',
      'ESC_D   Delete all characters from the cursor to the end of the word.',
    ];
  }
  if (matchPrefix(sub, 'history-command')) {
    const hist = session.history;
    if (!hist.length) return ['No history commands.'];
    return hist.map((h, i) => `  ${i + 1}  ${h}`);
  }
  if (matchPrefix(sub, 'clock')) {
    const now = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return [`${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())} UTC+8 ${now.getFullYear()}/${p(now.getMonth() + 1)}/${p(now.getDate())}`];
  }
  if (matchPrefix(sub, 'acl')) {
    const ids = Object.keys(device.acls).map(Number).sort((a, b) => a - b);
    const want = tokens[2] ? Number(tokens[2]) : null;
    const list = want !== null && !Number.isNaN(want) ? ids.filter((i) => i === want) : ids;
    if (!list.length) return ['No ACLs configured.'];
    const lines: string[] = [];
    for (const id of list) {
      const rules = device.acls[id] || [];
      lines.push(`Basic IPv4 ACL ${id}, ${rules.length} rules,`);
      lines.push(`ACL's step is 5`);
      rules.forEach((r) => {
        lines.push(`rule ${r.id} ${r.action} source ${r.source || 'any'} ${r.wildcard || ''}`.trimEnd());
      });
    }
    return lines;
  }
  if (matchPrefix(sub, 'nat')) {
    const lines: string[] = [];
    for (const iface of Object.values(device.interfaces)) {
      if (iface.natOutboundAcl !== undefined) {
        lines.push(`Interface: ${formatIfFull(iface.name, vendor)}`);
        lines.push(`  nat outbound ${iface.natOutboundAcl}`);
      }
    }
    return lines.length ? lines : ['No NAT outbound configured.'];
  }
  if (matchPrefix(sub, 'version')) {
    const spec = getModelSpec(device.type, device.model);
    const upMin = Math.max(0, Math.floor((Date.now() - (device.bootedAt ?? SESSION_START)) / 60000));
    const upW = Math.floor(upMin / 10080);
    const upD = Math.floor((upMin % 10080) / 1440);
    const upH = Math.floor((upMin % 1440) / 60);
    const upM = upMin % 60;
    return [
      `${vendor === 'huawei' ? 'Huawei VRP' : 'H3C Comware'} Software, Version ${vendor === 'huawei' ? 'V200R010C00SPC600' : '7.1.064, Release 0633P18'}`,
      `NetLab simulated uptime is ${upW} week, ${upD} day, ${upH} hour, ${upM} minutes`,
      `Model: ${spec.model}`,
      `CPU: simulated 1000MHz single-core`,
      `Memory: simulated 512M bytes`,
      `Flash: simulated 256M bytes`,
    ];
  }

  if (matchPrefix(sub, 'current-configuration')) {
    return renderDisplayCurrentConfig(device, vendor);
  }
  if (matchPrefix(sub, 'this')) {
    if (session.view === 'interface' && session.currentIf) {
      const iface = device.interfaces[session.currentIf];
      if (!iface) return ['#', 'return'];
      return [
        '#',
        `interface ${formatIfFull(iface.name, vendor)}`,
        iface.ip && iface.mask ? ` ip address ${iface.ip} ${iface.mask}` : '',
        iface.linkMode === 'access' && iface.pvid !== 1
          ? ` port link-type access\n ${vendor === 'huawei' ? 'port default vlan' : 'port access vlan'} ${iface.pvid}`
          : '',
        iface.linkMode === 'trunk'
          ? ` port link-type trunk\n ${vendor === 'huawei' ? 'port trunk allow-pass vlan' : 'port trunk permit vlan'} ${iface.allowedVlans.join(' ')}`
          : '',
        !iface.adminUp ? ' shutdown' : '',
        '#',
        'return',
      ].filter(Boolean);
    }
    return renderDisplayCurrentConfig(device, vendor);
  }
  if (matchPrefix(sub, 'vlan')) {
    return renderDisplayVlan(device, vendor);
  }
  if (matchPrefix(sub, 'mac-address')) {
    const macs = state.macTables[device.id] || [];
    const lines = [
      `Total MAC addresses: ${macs.length}`,
      pad('MAC Address', 18) + pad('VLAN', 8) + pad('Port', 16) + 'Type',
    ];
    for (const m of macs) {
      lines.push(
        pad(m.mac, 18) + pad(String(m.vlanId), 8) + pad(formatIfShort(m.port, vendor), 16) + m.type
      );
    }
    return lines;
  }
  if (matchPrefix(sub, 'arp')) {
    const arps = state.arpTables[device.id] || [];
    const lines = [
      pad('IP ADDRESS', 18) + pad('MAC ADDRESS', 18) + 'INTERFACE',
    ];
    for (const a of arps) {
      lines.push(
        pad(a.ip, 18) + pad(a.mac, 18) + formatIfShort(a.interfaceName, vendor)
      );
    }
    return lines;
  }
  if (matchPrefix(sub, 'ospf')) {
    return renderDisplayOspfPeer(device, state, vendor);
  }
  if (matchPrefix(sub, 'ip') && tokens.length >= 3) {
    const t2 = tokens[2].toLowerCase();
    if (matchPrefix(t2, 'interface')) {
      return renderDisplayIpInterfaceBrief(device, state, vendor);
    }
    if (matchPrefix(t2, 'routing-table')) {
      return renderDisplayRoutingTable(device, state, vendor);
    }
  }
  if (matchPrefix(sub, 'interface')) {
    return renderDisplayIpInterfaceBrief(device, state, vendor);
  }
  if (matchPrefix(sub, 'security-zone')) {
    const zones = device.zones || {};
    const lines = ['Security zone information:'];
    for (const [name, ifs] of Object.entries(zones)) {
      lines.push(`  ${name}: ${ifs.length ? ifs.map((i) => formatIfShort(i, vendor)).join(', ') : '(no interface)'}`);
    }
    lines.push('  Local: (device itself)');
    return lines;
  }
  if (matchPrefix(sub, 'security-policy')) {
    const rules = device.securityPolicy || [];
    if (!rules.length) return ['No security policy rule configured. (Default: inter-zone deny)'];
    return [
      'Security policy ip rules:',
      ...rules.map(
        (r) =>
          `  rule name ${r.name}: ${r.sourceZone ?? 'any'} -> ${r.destinationZone ?? 'any'}, ` +
          `source ${r.sourceIp ?? 'any'}${r.sourceMask ? '/' + r.sourceMask : ''}, ` +
          `destination ${r.destinationIp ?? 'any'}${r.destinationMask ? '/' + r.destinationMask : ''}, action ${r.action}`
      ),
    ];
  }
  if (matchPrefix(sub, 'wlan') && tokens.length >= 3) {
    const t2 = tokens[2].toLowerCase();
    if (matchPrefix(t2, 'ap')) {
      if (device.type === 'ap') {
        const on = state.apOnline[device.id];
        return [
          `AP name: ${device.name}`,
          `Serial ID: ${device.serialId ?? '-'}`,
          `State: ${on?.online ? 'Online (AC: ' + (state.apOnline[device.id]?.acId ?? '') + ')' : 'Offline'}${on?.reason ? ' - ' + on.reason : ''}`,
          `Radio 1: ${state.radioUp[device.id]?.[1]?.up ? 'Up, SSID ' + state.radioUp[device.id][1].ssid : 'Down'}`,
        ];
      }
      const wlan = device.wlan;
      if (!wlan) return ['Error: WLAN is only configurable on AC.'];
      const entries = Object.values(wlan.aps);
      const apDevices = Object.values(topology.devices).filter((d) => d.type === 'ap');
      const rows = entries.map((e) => {
        const apDev = apDevices.find((d) => d.serialId === e.serialId);
        const st = apDev ? state.apOnline[apDev.id] : undefined;
        const radio = apDev ? state.radioUp[apDev.id]?.[1] : undefined;
        return (
          pad(e.name, 16) + pad(e.serialId ?? '-', 22) + pad(st?.online ? 'Online' : 'Offline', 10) +
          (radio?.up ? `Up (${radio.ssid})` : 'Down')
        );
      });
      for (const apDev of apDevices) {
        const st = state.apOnline[apDev.id];
        if (st?.online && st.acId === device.id && !entries.some((e) => e.serialId === apDev.serialId)) {
          const radio = state.radioUp[apDev.id]?.[1];
          rows.push(
            pad(apDev.name + ' (auto)', 16) + pad(apDev.serialId ?? '-', 22) + pad('Online', 10) +
            (radio?.up ? `Up (${radio.ssid})` : 'Down')
          );
        }
      }
      return [
        `Auto AP: ${wlan.autoAp ? 'enable' : 'disable'}`,
        pad('AP name', 16) + pad('Serial ID', 22) + pad('State', 10) + 'Radio 1',
        ...rows,
      ];
    }
    if (matchPrefix(t2, 'service-template')) {
      const wlan = device.wlan;
      if (!wlan) return ['Error: WLAN is only configurable on AC.'];
      const sts = Object.values(wlan.serviceTemplates);
      if (!sts.length) return ['No WLAN service template configured.'];
      return sts.map(
        (s) => `  service-template ${s.id}: ssid ${s.ssid ?? '(unset)'}, ${s.enabled ? 'enable' : 'disable'}`
      );
    }
    if (matchPrefix(t2, 'client')) {
      const rows = Object.entries(state.wireless);
      if (!rows.length) return ['No wireless client associated.'];
      return rows.map(([staId, w]) => `  ${staId} associated, SSID ${w.ssid}, lease ${state.dhcpLeases[staId]?.ip ?? 'static/unset'}`);
    }
  }
  if (matchPrefix(sub, 'dhcp')) {
    const pools = Object.values(device.dhcpPools || {});
    return [
      `DHCP server: ${device.dhcpEnabled ? 'enable' : 'disable'}`,
      ...pools.map(
        (p) => `  pool ${p.name}: network ${p.network ?? '-'} mask ${p.mask ?? '-'}, gateway ${p.gateway ?? '-'}`
      ),
    ];
  }
  if (matchPrefix(sub, 'device')) {
    return [
      `Device name: ${device.name}`,
      `Model: ${device.model ?? '-'}`,
      `Serial ID: ${device.serialId ?? '(not applicable)'}`,
    ];
  }

  if (matchPrefix(sub, 'stp')) {
    const switches = Object.values(topology.devices).filter((d) => d.type === 'l2-switch' || d.type === 'l3-switch');
    const root = [...switches].sort((a, b) => {
      const pa = a.stp?.priority ?? 32768;
      const pb = b.stp?.priority ?? 32768;
      return pa - pb || a.name.localeCompare(b.name);
    })[0];
    const brief = tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'brief');
    const myPri = device.stp?.priority ?? 32768;
    const ports = Object.values(device.interfaces).filter((i) => i.kind === 'physical');
    if (brief) {
      return [
        ' MST ID   Port                    Role  STP State     Protection',
        ...ports.map((i) => {
          const up = state.interfaceUp[device.id]?.[i.name];
          const role = i.stpEdgedPort ? 'DESI' : 'DESI';
          const st = !up ? 'DOWN' : i.stpEdgedPort ? 'FORWARDING(EDGE)' : 'FORWARDING';
          return ` 0        ${pad(i.name, 24)}${pad(role, 6)}${pad(st, 14)}NONE`;
        }),
        '（模拟简化：未计算真实 STP 阻塞端口，所有在用端口按转发显示）',
      ];
    }
    return [
      '-------[CIST Global Info][Mode MSTP]-------',
      ` Bridge ID           : ${myPri}.${device.name}`,
      ` Root ID             : ${root ? (root.stp?.priority ?? 32768) + '.' + root.name : '(none)'}`,
      ` Root priority       : ${root?.stp?.priority ?? 32768}`,
      ` Bridge priority     : ${myPri}`,
      ` Port(s)             : ${ports.length}`,
      ...ports.map((i) =>
        `  ${i.name}: cost ${i.stpCost ?? 20000}${i.stpEdgedPort ? ', edged-port' : ''}`
      ),
      '（模拟简化：根桥按优先级最小者选举，未计算路径开销与阻塞状态）',
    ];
  }
  if (matchPrefix(sub, 'link-aggregation')) {
    const aggs = Object.values(device.interfaces).filter((i) => i.kind === 'agg');
    if (!aggs.length) return ['No link aggregation group configured.'];
    const out: string[] = [];
    for (const agg of aggs) {
      const gid = Number(agg.name.replace('BAGG', ''));
      const members = Object.values(device.interfaces).filter((i) => i.aggGroup === gid);
      out.push(`Aggregation Interface: Bridge-Aggregation${gid}`);
      out.push(`Aggregation Mode: Static`);
      out.push(`Loadsharing Type: Shar`);
      out.push(`  Port                     Status   Priority Oper-Key`);
      for (const m of members) {
        const up = state.interfaceUp[device.id]?.[m.name] && m.adminUp;
        out.push(`  ${pad(m.name, 25)}${pad(up ? 'S' : 'U', 9)}32768    ${gid}`);
      }
      if (!members.length) out.push('  (no member port)');
    }
    out.push('（S=Selected 生效，U=Unselected 未生效；模拟按成员口物理状态判定）');
    return out;
  }

  return [`Error: Unrecognized display option "${tokens.slice(1).join(' ')}".`];
}

function executePcCommand(
  rawLine: string,
  topology: Topology,
  device: Device,
  session: CliSessionState,
  state: ComputedNetworkState
): CliExecResult {
  const trimmed = rawLine.trim();
  const tokens = trimmed.split(/\s+/);
  const cmd = tokens[0].toLowerCase();

  if (cmd === 'cls' || cmd === 'clear') {
    return { topology, session, lines: [], clearScreen: true };
  }
  if (device.type === 'sta' && (cmd === 'help' || cmd === '?')) {
    return {
      topology,
      session,
      lines: [
        '无线终端常用命令：',
        '  ssid <name>                    设置要关联的无线 SSID',
        '  ipconfig                       查看 IP / 掩码 / 网关 / 关联状态',
        '  ipconfig <ip> <mask> [gateway] 静态配置本机 IP 与网关',
        '  ipconfig dhcp                  改为 DHCP 自动获取地址',
        '  ping <ip> / tracert <ip>       连通性测试 / 路径追踪',
        '  clear / cls                    清屏',
      ],
    };
  }
  if (cmd === 'help' || cmd === '?') {
    return {
      topology,
      session,
      lines: [
        'PC 终端常用命令：',
        '  ipconfig                       查看当前 IP / 掩码 / 网关',
        '  ipconfig <ip> <mask> [gateway] 配置本机 IP 地址与网关',
        '  ping <ip>                      测试到目标 IP 的连通性',
        '  tracert <ip>                   追踪数据包经过的路由跳数',
        '  arp -a                         查看 ARP 缓存表',
        '  clear / cls                    清屏',
      ],
    };
  }
  /* ---- PC 侧 telnet / ftp 客户端（H3CNE ACL/NAT 实验用） ---- */
  if ((cmd === 'telnet' || cmd === 'ftp') && tokens[1]) {
    const targetIp = tokens[1];
    if (!isValidIpv4(targetIp)) {
      return { topology, session, lines: [`Error: 无效的目标地址 ${targetIp}。`] };
    }
    const pingRes = simulatePing(topology, state, device.id, targetIp);
    if (!pingRes.success) {
      return {
        topology,
        session,
        lines: [
          `Trying ${targetIp} ...`,
          `% Connection timed out.（${cmd} 依赖网络可达：${pingRes.summaryReason}）`,
        ],
      };
    }
    // TCP 端口级 ACL 检查（telnet 23 / ftp 21）：沿 ICMP 探测经过的路径逐跳核对 packet-filter
    const tcpPort = cmd === 'telnet' ? 23 : 21;
    const srcIp = device.pcConfig?.ip || '';
    for (const hop of pingRes.hops) {
      const hopDev = topology.devices[hop.deviceId];
      if (!hopDev) continue;
      const deny =
        packetFilterDenies(hopDev, hop.inIf, 'inbound', srcIp, targetIp, 'tcp', tcpPort) ??
        packetFilterDenies(hopDev, hop.outIf, 'outbound', srcIp, targetIp, 'tcp', tcpPort);
      if (deny) {
        return {
          topology,
          session,
          lines: [`Trying ${targetIp} ...`, `% Connection failed.（${deny}）`],
        };
      }
    }
    // 找到拥有该 IP 的设备，检查服务是否开启
    let server: Device | undefined;
    for (const d of Object.values(topology.devices)) {
      if (d.pcConfig?.ip === targetIp) { server = d; break; }
      if (Object.values(d.interfaces).some((i) => i.ip === targetIp)) { server = d; break; }
    }
    const enabled = cmd === 'telnet' ? server?.telnetEnabled : server?.ftpEnabled;
    if (!enabled) {
      return {
        topology,
        session,
        lines: [
          `Trying ${targetIp} ...`,
          `% Connection refused.（目标可达但未开启 ${cmd} server，请在目标设备系统视图执行 ${cmd} server enable）`,
        ],
      };
    }
    const users = Object.values(server?.localUsers ?? {}).filter((u) => u.serviceTypes.includes(cmd));
    const lines = cmd === 'telnet'
      ? [
          `Trying ${targetIp} ...`,
          `Connected to ${targetIp} ...`,
          users.length
            ? `login: ${users[0].name}` + `\nPassword: ********\n（模拟登录成功，进入 <${server!.name}> 用户视图）`
            : '（服务已开启；提示：还需 local-user + service-type telnet + user-interface vty authentication-mode scheme 才能完整认证）',
        ]
      : [
          `Connecting to ${targetIp} ...`,
          `220 FTP service ready.`,
          users.length ? `User(${targetIp}): ${users[0].name}\n230 User logged in.（模拟）` : '（服务已开启，但未配置 ftp 类型的 local-user）',
        ];
    return { topology, session, lines };
  }

  if (device.type === 'sta' && cmd === 'ssid' && tokens[1]) {
    const ssid = tokens.slice(1).join(' ');
    const nextTopo = cloneTopology(topology);
    nextTopo.devices[device.id].staSsid = ssid;
    return {
      topology: nextTopo,
      session,
      lines: [`SSID 已设置为 ${ssid}，将自动关联射频范围内广播该 SSID 的 AP。`],
    };
  }
  if ((device.type === 'sta' || device.type === 'pc') && cmd === 'ipconfig' && (tokens[1] || '').toLowerCase() === 'dhcp') {
    const nextTopo = cloneTopology(topology);
    nextTopo.devices[device.id].dhcpClient = true;
    nextTopo.devices[device.id].pcConfig = { ip: '', mask: '255.255.255.0', gateway: '' };
    const ethDhcp = nextTopo.devices[device.id].interfaces[device.type === 'sta' ? 'Wlan0' : 'Eth0'];
    if (ethDhcp) {
      ethDhcp.ip = undefined;
      ethDhcp.mask = undefined;
    }
    return {
      topology: nextTopo,
      session,
      lines: ['已切换为 DHCP 自动获取（需同广播域内存在已启用的 DHCP 地址池）。'],
    };
  }
  if (cmd === 'ipconfig') {
    if (tokens.length === 1) {
      const cfg = device.pcConfig || { ip: '', mask: '255.255.255.0', gateway: '' };
      const lease = state.dhcpLeases[device.id];
      const assoc = state.wireless[device.id];
      const lines = [
        device.type === 'sta' ? 'Wireless adapter Wlan0:' : 'Ethernet adapter Eth0:',
        `   IPv4 Address. . . . . . . . . . . : ${lease?.ip || cfg.ip || '(未配置)'}`,
        `   Subnet Mask . . . . . . . . . . . : ${lease?.mask || cfg.mask || '255.255.255.0'}`,
        `   Default Gateway . . . . . . . . . : ${lease?.gateway || cfg.gateway || '(未配置)'}`,
      ];
      if (device.type === 'sta') {
        lines.push(`   SSID . . . . . . . . . . . . . . : ${device.staSsid || '(未设置)'}`);
        lines.push(`   Association . . . . . . . . . . : ${assoc ? '已关联 AP' : '未关联'}`);
        lines.push(`   Address mode . . . . . . . . . : ${device.dhcpClient ? 'DHCP' : 'static'}`);
      }
      return { topology, session, lines };
    }
    const ip = tokens[1];
    const mask = tokens[2] ? parseMaskInput(tokens[2]) : '255.255.255.0';
    const gw = tokens[3] || '';
    if (!isValidIpv4(ip) || !mask) {
      return {
        topology,
        session,
        lines: ['Error: 用法 ipconfig <ip> <mask|prefix> [gateway]'],
      };
    }
    if (gw && !isValidIpv4(gw)) {
      return {
        topology,
        session,
        lines: [`Error: 无效的网关地址 ${gw}`],
      };
    }
    const nextTopo = cloneTopology(topology);
    nextTopo.devices[device.id].pcConfig = { ip, mask, gateway: gw };
    if (device.type === 'sta') nextTopo.devices[device.id].dhcpClient = false;
    // keep the interface store in sync so panel / canvas never show a stale address
    const ethStatic = nextTopo.devices[device.id].interfaces[device.type === 'sta' ? 'Wlan0' : 'Eth0'];
    if (ethStatic) {
      ethStatic.ip = ip;
      ethStatic.mask = mask;
    }
    return {
      topology: nextTopo,
      session,
      lines: [`IP 已配置: ${ip} / ${mask}${gw ? `, 网关 ${gw}` : ''}`],
    };
  }

  if (cmd === 'ping' && tokens[1]) {
    const pingRes = simulatePing(topology, state, device.id, tokens[1]);
    return {
      topology,
      session,
      lines: pingRes.cliLines,
      pingResult: pingRes,
    };
  }

  if (cmd === 'tracert' && tokens[1]) {
    return {
      topology,
      session,
      lines: simulateTracert(topology, state, device.id, tokens[1]),
    };
  }

  if (cmd === 'arp') {
    const arps = state.arpTables[device.id] || [];
    if (arps.length === 0) return { topology, session, lines: ['No ARP Entries Found.'] };
    return {
      topology,
      session,
      lines: [
        'Interface: ' + (device.pcConfig?.ip || '0.0.0.0'),
        '  Internet Address      Physical Address      Type',
        ...arps.map((a) => `  ${pad(a.ip, 22)}${pad(a.mac, 22)}dynamic`),
      ],
    };
  }

  return {
    topology,
    session,
    lines: [`'${tokens[0]}' 不是可识别命令，输入 help 查看支持命令。`],
  };
}

function executeCliCommandInner(
  rawLine: string,
  topology: Topology,
  deviceId: string,
  session: CliSessionState,
  vendor: VendorMode
): CliExecResult {
  const trimmed = rawLine.trim();
  const device = topology.devices[deviceId];
  if (!device) {
    return { topology, session, lines: ['Error: Device not found.'] };
  }

  if (device.running === false) {
    return {
      topology,
      session,
      lines: ['Error: 设备处于停止状态。请在拓扑中右键该设备，选择“启动”后再操作。'],
    };
  }

  if (!trimmed) {
    return { topology, session, lines: [] };
  }

  const nextHistory =
    session.history[session.history.length - 1] === trimmed
      ? session.history
      : [...session.history.slice(-49), trimmed];
  const nextSession: CliSessionState = { ...session, history: nextHistory };
  const state = computeNetworkStateSafe(topology);

  if (device.type === 'pc' || device.type === 'sta') {
    return executePcCommand(trimmed, topology, device, nextSession, state);
  }

  const tokens = trimmed.split(/\s+/);
  const first = tokens[0].toLowerCase();

  if (first === '?') {
    return {
      topology,
      session: nextSession,
      lines: getCliHelpLines(device, nextSession, vendor),
    };
  }

  if (first === 'clear' || first === 'cls') {
    return { topology, session: nextSession, lines: [], clearScreen: true };
  }

  // Universal navigation & display commands
  if (matchPrefix(first, 'quit')) {
    const parent: Partial<Record<CliSessionState['view'], CliSessionState['view']>> = {
      'ospf-area': 'ospf',
      interface: 'system',
      ospf: 'system',
      vlan: 'system',
      acl: 'system',
      'security-zone': 'system',
      'security-policy': 'system',
      'policy-rule': 'security-policy',
      'wlan-st': 'system',
      'wlan-ap': 'system',
      'wlan-radio': 'wlan-ap',
      'dhcp-pool': 'system',
      rip: 'system',
      luser: 'system',
      vty: 'system',
      'nat-group': 'system',
    };
    const p = parent[nextSession.view];
    if (p) {
      const next: CliSessionState = { ...nextSession, view: p };
      if (p === 'system' || p === 'user') {
        next.currentIf = undefined;
        next.currentOspfId = undefined;
        next.currentAreaId = undefined;
        next.currentVlanId = undefined;
        next.currentAclId = undefined;
        next.currentZone = undefined;
        next.currentRule = undefined;
        next.currentSt = undefined;
        next.currentAp = undefined;
        next.currentRadio = undefined;
        next.currentPool = undefined;
        next.currentRipId = undefined;
        next.currentUser = undefined;
        next.currentNatGroup = undefined;
      } else if (p === 'ospf') {
        next.currentAreaId = undefined;
      } else if (p === 'wlan-ap') {
        next.currentRadio = undefined;
      } else if (p === 'security-policy') {
        next.currentRule = undefined;
      }
      return { topology, session: next, lines: [] };
    }
    if (nextSession.view === 'system') {
      return {
        topology,
        session: { ...nextSession, view: 'user' },
        lines: [],
      };
    }
    return { topology, session: nextSession, lines: [] };
  }

  if (matchPrefix(first, 'return')) {
    return {
      topology,
      session: {
        ...nextSession,
        view: 'user',
        currentIf: undefined,
        currentOspfId: undefined,
        currentAreaId: undefined,
        currentVlanId: undefined,
        currentAclId: undefined,
        currentZone: undefined,
        currentRule: undefined,
        currentSt: undefined,
        currentAp: undefined,
        currentRadio: undefined,
        currentPool: undefined,
        currentRipId: undefined,
        currentUser: undefined,
        currentNatGroup: undefined,
      },
      lines: [],
    };
  }

  if (matchPrefix(first, 'display')) {
    return {
      topology,
      session: nextSession,
      lines: handleDisplayCommand(tokens, device, nextSession, state, vendor, topology),
    };
  }

  if (matchPrefix(first, 'ping') && tokens[1]) {
    const pingRes = simulatePing(topology, state, device.id, tokens[1]);
    return {
      topology,
      session: nextSession,
      lines: pingRes.cliLines,
      pingResult: pingRes,
    };
  }

  if (matchPrefix(first, 'tracert') && tokens[1]) {
    return {
      topology,
      session: nextSession,
      lines: simulateTracert(topology, state, device.id, tokens[1]),
    };
  }

  // Comware/VRP user-view terminal setting (also accepted in system view on real devices)
  if (matchPrefix(first, 'screen-length')) {
    return { topology, session: nextSession, lines: [] };
  }

  if (matchPrefix(first, 'save')) {
    return {
      topology,
      session: nextSession,
      lines: [
        'The current configuration will be written to the device.',
        'Save the configuration successfully.',
      ],
      triggerSave: true,
    };
  }

  /* ---- H3C 配置文件管理（用户视图） ---- */
  if (nextSession.view === 'user') {
    if (matchPrefix(first, 'reset') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'saved-configuration')) {
      return {
        topology,
        session: nextSession,
        lines: [
          'The saved configuration file will be erased. Are you sure? [Y/N]:Y',
          'Configuration file in flash is cleared.',
          '（模拟：已清除保存的配置，当前运行配置不受影响，reboot 后生效）',
        ],
      };
    }
    if (matchPrefix(first, 'reboot')) {
      return {
        topology,
        session: nextSession,
        lines: [
          'Start to check configuration with next startup configuration file, please wait.........DONE!',
          'Current configuration may be lost after the reboot, save current configuration if you have not done so.',
          '（模拟：设备重启完成，运行配置保留。真实设备重启会加载保存的配置）',
        ],
      };
    }
    if (matchPrefix(first, 'startup') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'saved-configuration') && tokens[2]) {
      return {
        topology,
        session: nextSession,
        lines: [`Please wait...... Done. 下次启动配置文件已设置为 ${tokens[2]}（模拟）。`],
      };
    }
  }

  // Fit AP: configuration is pushed centrally by its AC
  if (device.type === 'ap') {
    return {
      topology,
      session: nextSession,
      lines: [
        'Error: Fit AP 由 AC 集中管理，本地不支持配置命令。',
        '提示：在 AC 上配置 wlan ap <name> model ... / serial-id ... / radio 1 / service-template；',
        '      本机可用 display device manuinfo 查看序列号，display wlan ap 查看上线与射频状态。',
      ],
    };
  }

  // USER VIEW
  if (nextSession.view === 'user') {
    if (matchPrefix(first, 'system-view')) {
      return {
        topology,
        session: { ...nextSession, view: 'system' },
        lines: [
          vendor === 'h3c' ? 'System View: return to User View with Ctrl+Z.' : 'Enter system view, return user view with Ctrl+Z or return.',
        ],
      };
    }
    return {
      topology,
      session: nextSession,
      lines: [
        `Error: Unrecognized command "${trimmed}" in user view.`,
        `提示：请先输入 "system-view" (简写 sys) 进入系统视图后再做配置。`,
      ],
    };
  }

  // Allow jumping to interface / ospf / vlan from subviews too (real VRP/Comware convenience)
  if (nextSession.view === 'system' || nextSession.view === 'interface' || nextSession.view === 'vlan' || nextSession.view === 'ospf' || nextSession.view === 'ospf-area' || nextSession.view === 'acl' || nextSession.view === 'security-zone' || nextSession.view === 'security-policy' || nextSession.view === 'policy-rule' || nextSession.view === 'wlan-st' || nextSession.view === 'wlan-ap' || nextSession.view === 'wlan-radio' || nextSession.view === 'dhcp-pool') {
    // Allow direct interface switch from system or another view if `interface ...`
    if (matchPrefix(first, 'interface') && tokens.length >= 2) {
      const ifInput = tokens.slice(1).join('');
      const resolved = resolveInterfaceName(device, ifInput);
      if (!resolved) {
        return {
          topology,
          session: nextSession,
          lines: [`Error: Wrong interface name "${tokens.slice(1).join(' ')}".`],
        };
      }
      const nextTopo = cloneTopology(topology);
      const nextDev = nextTopo.devices[device.id];
      if (resolved.isNewSubifOrVlanif === 'vlanif' && resolved.vlanId !== undefined) {
        if (!nextDev.vlans[resolved.vlanId]) {
          // Course material creates Vlan-interface directly; auto-create the VLAN
          // instead of erroring (port access/trunk still require prior creation).
          nextDev.vlans[resolved.vlanId] = { id: resolved.vlanId };
        }
        if (nextDev.type === 'router' || nextDev.type === 'l2-switch' || nextDev.type === 'ap') {
          return {
            topology,
            session: nextSession,
            lines: [
              `Error: ${nextDev.type === 'l2-switch' ? '二层交换机不支持多三层 Vlanif 网关路由（请使用三层交换机）' : nextDev.type === 'ap' ? 'Fit AP 不支持 Vlanif' : '路由器请直接在物理接口或子接口配 IP'}。`,
            ],
          };
        }
        nextDev.interfaces[resolved.canonical] = {
          name: resolved.canonical,
          kind: 'vlanif',
          adminUp: true,
          linkMode: 'route',
          pvid: resolved.vlanId,
          allowedVlans: [],
          vlanTag: resolved.vlanId,
        };
      } else if (resolved.isNewSubifOrVlanif === 'subif' && resolved.parentIf) {
        if (nextDev.type !== 'router' && nextDev.type !== 'firewall') {
          return {
            topology,
            session: nextSession,
            lines: ['Error: 仅路由器 / 防火墙支持单臂路由子接口。'],
          };
        }
        nextDev.interfaces[resolved.canonical] = {
          name: resolved.canonical,
          kind: 'subif',
          adminUp: true,
          linkMode: 'route',
          pvid: 1,
          allowedVlans: [],
          parentIf: resolved.parentIf,
        };
      } else if (resolved.isNewSubifOrVlanif === 'agg') {
        if (nextDev.type !== 'l2-switch' && nextDev.type !== 'l3-switch') {
          return { topology, session: nextSession, lines: ['Error: 仅交换机支持 Bridge-Aggregation 聚合口。'] };
        }
        nextDev.interfaces[resolved.canonical] = {
          name: resolved.canonical,
          kind: 'agg',
          adminUp: true,
          linkMode: 'access',
          pvid: 1,
          allowedVlans: [1],
        };
      }
      return {
        topology: nextTopo,
        session: {
          ...nextSession,
          view: 'interface',
          currentIf: resolved.canonical,
          currentOspfId: undefined,
          currentAreaId: undefined,
          currentVlanId: undefined,
        },
        lines: [],
      };
    }
  }

  // SYSTEM VIEW commands (also allow sysname etc. in system view)
  if (nextSession.view === 'system') {
    if (matchPrefix(first, 'sysname') && tokens[1]) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].name = tokens[1];
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    if (matchPrefix(first, 'vlan') && tokens.length >= 2) {
      if (device.type === 'router') {
        return {
          topology,
          session: nextSession,
          lines: ['Error: 路由器不支持二层 VLAN 表配置（单臂路由请进入子接口）。'],
        };
      }
      const second = tokens[1].toLowerCase();
      const nextTopo = cloneTopology(topology);
      const nextDev = nextTopo.devices[device.id];
      if (matchPrefix(second, 'batch')) {
        const vids = parseVlanList(tokens.slice(2));
        if (vids.length === 0) {
          return { topology, session: nextSession, lines: ['Error: 请指定有效的 VLAN ID，如 vlan batch 10 20'] };
        }
        for (const vid of vids) {
          if (!nextDev.vlans[vid]) nextDev.vlans[vid] = { id: vid };
        }
        return { topology: nextTopo, session: nextSession, lines: [] };
      }
      const vids = parseVlanList(tokens.slice(1));
      if (vids.length === 0) {
        return { topology, session: nextSession, lines: ['Error: 无效的 VLAN ID (1-4094)。'] };
      }
      for (const vid of vids) {
        if (!nextDev.vlans[vid]) nextDev.vlans[vid] = { id: vid };
      }
      if (vids.length === 1 && !tokens.includes('to')) {
        return {
          topology: nextTopo,
          session: { ...nextSession, view: 'vlan', currentVlanId: vids[0] },
          lines: [],
        };
      }
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    if (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'vlan')) {
      const vids = parseVlanList(tokens.slice(2));
      if (vids.includes(1)) {
        return { topology, session: nextSession, lines: ['Error: VLAN 1 是默认 VLAN，不能删除。'] };
      }
      const missing = vids.filter((v) => !device.vlans[v]);
      if (missing.length) {
        return { topology, session: nextSession, lines: [`Error: VLAN ${missing.join(' ')} 不存在。`] };
      }
      const nextTopo = cloneTopology(topology);
      const nd = nextTopo.devices[device.id];
      for (const vid of vids) {
        delete nd.vlans[vid];
        for (const iface of Object.values(nd.interfaces)) {
          if (iface.pvid === vid) { iface.pvid = 1; iface.allowedVlans = iface.allowedVlans.filter((v) => v !== vid); if (!iface.allowedVlans.length) iface.allowedVlans = [1]; }
          else iface.allowedVlans = iface.allowedVlans.filter((v) => v !== vid);
        }
      }
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    if (matchPrefix(first, 'ip') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'route-static')) {
      if (device.type === 'l2-switch') {
        return { topology, session: nextSession, lines: ['Error: 二层交换机不支持静态路由。'] };
      }
      if (tokens.length < 5) {
        return {
          topology,
          session: nextSession,
          lines: ['Error: 用法 ip route-static <目的网段> <掩码|位数> <下一跳IP> [preference <值>]'],
        };
      }
      const dest = tokens[2];
      const mask = parseMaskInput(tokens[3]);
      const nextHop = tokens[4];
      if (!isValidIpv4(dest) || !mask || !isValidIpv4(nextHop)) {
        return { topology, session: nextSession, lines: ['Error: 参数中存在无效的 IP 或子网掩码。'] };
      }
      let pref = 60;
      if (tokens[5] && matchPrefix(tokens[5].toLowerCase(), 'preference') && tokens[6]) {
        const p = Number(tokens[6]);
        if (!Number.isInteger(p) || p < 1 || p > 255) {
          return { topology, session: nextSession, lines: ['Error: 优先级 preference 范围 1-255。'] };
        }
        pref = p;
      }
      const nextTopo = cloneTopology(topology);
      const routes = nextTopo.devices[device.id].staticRoutes;
      const dup = routes.findIndex((r) => r.destination === dest && r.mask === mask && r.nextHop === nextHop);
      const entry = { destination: dest, mask, nextHop, preference: pref };
      if (dup >= 0) routes[dup] = entry; else routes.push(entry);
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    if (
      matchPrefix(first, 'undo') &&
      tokens[1] &&
      matchPrefix(tokens[1].toLowerCase(), 'ip') &&
      tokens[2] &&
      matchPrefix(tokens[2].toLowerCase(), 'route-static')
    ) {
      const dest = tokens[3];
      const mask = tokens[4] ? parseMaskInput(tokens[4]) : null;
      const nextHop = tokens[5];
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].staticRoutes = nextTopo.devices[device.id].staticRoutes.filter(
        (r) => !(r.destination === dest && (!mask || r.mask === mask) && (!nextHop || r.nextHop === nextHop))
      );
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    if (matchPrefix(first, 'ospf')) {
      if (device.type === 'l2-switch') {
        return { topology, session: nextSession, lines: ['Error: 二层交换机不支持 OSPF。'] };
      }
      if (tokens[1] && !/^\d+$/.test(tokens[1]) && !matchPrefix(tokens[1].toLowerCase(), 'router-id')) {
        return { topology, session: nextSession, lines: ['Error: OSPF 进程号必须是 1-65535 的整数，如 ospf 1。'] };
      }
      const pid = tokens[1] && /^\d+$/.test(tokens[1]) ? Number(tokens[1]) : 1;
      if (pid < 1 || pid > 65535) {
        return { topology, session: nextSession, lines: ['Error: OSPF 进程号范围 1-65535。'] };
      }
      if (device.ospf && device.ospf.processId !== pid) {
        return { topology, session: nextSession, lines: [`Error: 本模拟器只支持单 OSPF 进程，当前已有进程 ${device.ospf.processId}，请用 ospf ${device.ospf.processId} 进入或 undo ospf 后重建。`] };
      }
      let routerId: string | undefined;
      const ridIdx = tokens.findIndex((t) => matchPrefix(t.toLowerCase(), 'router-id'));
      if (ridIdx !== -1 && tokens[ridIdx + 1] && isValidIpv4(tokens[ridIdx + 1])) {
        routerId = tokens[ridIdx + 1];
      }
      const nextTopo = cloneTopology(topology);
      if (!nextTopo.devices[device.id].ospf) {
        nextTopo.devices[device.id].ospf = { processId: pid, routerId, networks: [] };
      } else if (routerId) {
        nextTopo.devices[device.id].ospf!.routerId = routerId;
      }
      return {
        topology: nextTopo,
        session: { ...nextSession, view: 'ospf', currentOspfId: pid },
        lines: [],
      };
    }

    if (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'ospf')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].ospf = null;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    if (matchPrefix(first, 'acl')) {
      const numToken = tokens.find((t) => /^\d+$/.test(t));
      if (!numToken) {
        return { topology, session: nextSession, lines: ['Error: 用法 acl basic <2000-2999> 或 acl advanced <3000-3999>。'] };
      }
      const aclId = Number(numToken);
      const kw = tokens[1]?.toLowerCase();
      const isBasic = kw ? matchPrefix(kw, 'basic') : aclId >= 2000 && aclId <= 2999;
      const isAdv = kw ? matchPrefix(kw, 'advanced') : aclId >= 3000 && aclId <= 3999;
      if ((isBasic && (aclId < 2000 || aclId > 2999)) || (isAdv && (aclId < 3000 || aclId > 3999)) || (!isBasic && !isAdv)) {
        return { topology, session: nextSession, lines: ['Error: ACL 编号与类型不对应：basic 为 2000-2999，advanced 为 3000-3999。'] };
      }
      const nextTopo = cloneTopology(topology);
      if (!nextTopo.devices[device.id].acls[aclId]) {
        nextTopo.devices[device.id].acls[aclId] = [];
      }
      return {
        topology: nextTopo,
        session: { ...nextSession, view: 'acl', currentAclId: aclId },
        lines: [],
      };
    }

    /* ---- Firewall: security zones & policy ---- */
    if (device.type === 'firewall') {
      if (matchPrefix(first, 'security-zone') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'name') && tokens[2]) {
        const zone = tokens[2];
        const nextTopo = cloneTopology(topology);
        const dev = nextTopo.devices[device.id];
        if (!dev.zones) dev.zones = { Trust: [], Untrust: [], DMZ: [] };
        if (!dev.zones[zone]) dev.zones[zone] = [];
        return {
          topology: nextTopo,
          session: { ...nextSession, view: 'security-zone', currentZone: zone },
          lines: [],
        };
      }
      if (matchPrefix(first, 'security-policy') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'ip')) {
        const nextTopo = cloneTopology(topology);
        if (!nextTopo.devices[device.id].securityPolicy) nextTopo.devices[device.id].securityPolicy = [];
        return {
          topology: nextTopo,
          session: { ...nextSession, view: 'security-policy' },
          lines: [],
        };
      }
    }

    /* ---- AC: WLAN service-template / AP registry / auto-ap ---- */
    if (device.type === 'ac' && matchPrefix(first, 'wlan') && tokens[1]) {
      const t1 = tokens[1].toLowerCase();
      const nextTopo = cloneTopology(topology);
      const wlan = nextTopo.devices[device.id].wlan!;
      if (matchPrefix(t1, 'auto-ap')) {
        if (tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'enable')) {
          wlan.autoAp = true;
          return { topology: nextTopo, session: nextSession, lines: [] };
        }
        if (matchPrefix(first, 'undo') === false && tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'disable')) {
          wlan.autoAp = false;
          return { topology: nextTopo, session: nextSession, lines: [] };
        }
      }
      if (matchPrefix(t1, 'service-template') && tokens[2] && /^\d+$/.test(tokens[2])) {
        const id = Number(tokens[2]);
        if (!wlan.serviceTemplates[id]) wlan.serviceTemplates[id] = { id, enabled: false };
        return {
          topology: nextTopo,
          session: { ...nextSession, view: 'wlan-st', currentSt: id },
          lines: [],
        };
      }
      if (matchPrefix(t1, 'ap') && tokens[2]) {
        const name = tokens[2];
        const modelIdx = tokens.findIndex((t) => matchPrefix(t.toLowerCase(), 'model'));
        const model = modelIdx !== -1 ? tokens[modelIdx + 1] : undefined;
        if (!wlan.aps[name]) wlan.aps[name] = { name, model, radios: {} };
        else if (model) wlan.aps[name].model = model;
        return {
          topology: nextTopo,
          session: { ...nextSession, view: 'wlan-ap', currentAp: name },
          lines: [],
        };
      }
    }
    if (device.type === 'ac' && matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'wlan')) {
      const nextTopo = cloneTopology(topology);
      const wlan = nextTopo.devices[device.id].wlan!;
      if (tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'auto-ap')) {
        wlan.autoAp = false;
        return { topology: nextTopo, session: nextSession, lines: [] };
      }
      if (tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'ap') && tokens[3]) {
        delete wlan.aps[tokens[3]];
        return { topology: nextTopo, session: nextSession, lines: [] };
      }
      if (tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'service-template') && tokens[3]) {
        delete wlan.serviceTemplates[Number(tokens[3])];
        return { topology: nextTopo, session: nextSession, lines: [] };
      }
    }

    /* ---- DHCP server (router / L3 switch / AC) ---- */
    if (device.type === 'router' || device.type === 'l3-switch' || device.type === 'ac') {
      if (matchPrefix(first, 'dhcp') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'enable')) {
        const nextTopo = cloneTopology(topology);
        nextTopo.devices[device.id].dhcpEnabled = true;
        return { topology: nextTopo, session: nextSession, lines: [] };
      }
      if (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'dhcp')) {
        const nextTopo = cloneTopology(topology);
        nextTopo.devices[device.id].dhcpEnabled = false;
        return { topology: nextTopo, session: nextSession, lines: [] };
      }
      if (
        matchPrefix(first, 'dhcp') &&
        tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'server') &&
        tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'ip-pool') &&
        tokens[3]
      ) {
        const name = tokens[3];
        const nextTopo = cloneTopology(topology);
        const dev = nextTopo.devices[device.id];
        if (!dev.dhcpPools) dev.dhcpPools = {};
        if (!dev.dhcpPools[name]) dev.dhcpPools[name] = { name };
        return {
          topology: nextTopo,
          session: { ...nextSession, view: 'dhcp-pool', currentPool: name },
          lines: [],
        };
      }
      if (
        matchPrefix(first, 'dhcp') &&
        tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'server') &&
        tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'forbidden-ip') &&
        tokens[3]
      ) {
        const low = tokens[3];
        const high = tokens[4] || low;
        if (!isValidIpv4(low) || !isValidIpv4(high)) {
          return { topology, session: nextSession, lines: ['Error: 用法 dhcp server forbidden-ip <低IP> [高IP]'] };
        }
        const nextTopo = cloneTopology(topology);
        const dev = nextTopo.devices[device.id];
        if (!dev.dhcpForbidden) dev.dhcpForbidden = [];
        dev.dhcpForbidden.push({ low, high });
        return { topology: nextTopo, session: nextSession, lines: [] };
      }
    }

    /* ---- H3C STP ---- */
    if (matchPrefix(first, 'stp') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'priority') && tokens[2]) {
      const pri = Number(tokens[2]);
      if (!Number.isInteger(pri) || pri < 0 || pri > 61440 || pri % 4096 !== 0) {
        return { topology, session: nextSession, lines: ['Error: 优先级须为 4096 的倍数 (0-61440)。'] };
      }
      const nextTopo = cloneTopology(topology);
      const dev = nextTopo.devices[device.id];
      dev.stp = { ...(dev.stp ?? { priority: 32768 }), priority: pri };
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C 802.1X / port-isolate ---- */
    if (first === 'dot1x' && tokens.length === 1) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].dot1xEnabled = true;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'port-isolate') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'group') && tokens[2]) {
      const g = Number(tokens[2]);
      if (!Number.isInteger(g) || g < 1) {
        return { topology, session: nextSession, lines: ['Error: 用法 port-isolate group <组号>'] };
      }
      const nextTopo = cloneTopology(topology);
      const dev = nextTopo.devices[device.id];
      if (!dev.isolateGroups) dev.isolateGroups = [];
      if (!dev.isolateGroups.includes(g)) dev.isolateGroups.push(g);
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C AAA local-user ---- */
    if (matchPrefix(first, 'local-user') && tokens[1]) {
      const uname = tokens[1];
      let cls: 'manage' | 'network' = 'manage';
      const ci = tokens.findIndex((t) => t.toLowerCase() === 'class');
      if (ci >= 0 && tokens[ci + 1]) {
        cls = tokens[ci + 1].toLowerCase() === 'network' ? 'network' : 'manage';
      }
      const nextTopo = cloneTopology(topology);
      const dev = nextTopo.devices[device.id];
      if (!dev.localUsers) dev.localUsers = {};
      if (!dev.localUsers[uname]) dev.localUsers[uname] = { name: uname, class: cls, serviceTypes: [] };
      return {
        topology: nextTopo,
        session: { ...nextSession, view: 'luser', currentUser: uname },
        lines: [],
      };
    }

    /* ---- H3C VTY lines ---- */
    if (matchPrefix(first, 'user-interface') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'vty')) {
      const firstNum = Number(tokens[2] ?? 0);
      const lastNum = Number(tokens[3] ?? tokens[2] ?? 0);
      if (!Number.isInteger(firstNum) || !Number.isInteger(lastNum) || lastNum < firstNum) {
        return { topology, session: nextSession, lines: ['Error: 用法 user-interface vty <起始> [结束]'] };
      }
      const nextTopo = cloneTopology(topology);
      const dev = nextTopo.devices[device.id];
      dev.vty = { ...(dev.vty ?? { first: firstNum, last: lastNum }), first: firstNum, last: lastNum };
      return { topology: nextTopo, session: { ...nextSession, view: 'vty' }, lines: [] };
    }

    /* ---- H3C Telnet / FTP server ---- */
    if (matchPrefix(first, 'telnet') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'server') && tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'enable')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].telnetEnabled = true;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'ftp') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'server') && tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'enable')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].ftpEnabled = true;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C RIP process ---- */
    if (matchPrefix(first, 'rip')) {
      if (device.type === 'l2-switch') {
        return { topology, session: nextSession, lines: ['Error: 二层交换机不支持 RIP。'] };
      }
      if (tokens[1] && !/^\d+$/.test(tokens[1]) && !matchPrefix(tokens[1].toLowerCase(), 'router-id')) {
        return { topology, session: nextSession, lines: ['Error: OSPF 进程号必须是 1-65535 的整数，如 ospf 1。'] };
      }
      const pid = tokens[1] && /^\d+$/.test(tokens[1]) ? Number(tokens[1]) : 1;
      if (pid < 1 || pid > 65535) {
        return { topology, session: nextSession, lines: ['Error: OSPF 进程号范围 1-65535。'] };
      }
      if (device.ospf && device.ospf.processId !== pid) {
        return { topology, session: nextSession, lines: [`Error: 本模拟器只支持单 OSPF 进程，当前已有进程 ${device.ospf.processId}，请用 ospf ${device.ospf.processId} 进入或 undo ospf 后重建。`] };
      }
      const nextTopo = cloneTopology(topology);
      const dev = nextTopo.devices[device.id];
      if (!dev.rip) dev.rip = { processId: pid, version: 1, summary: true, networks: [], silentInterfaces: [] };
      return {
        topology: nextTopo,
        session: { ...nextSession, view: 'rip', currentRipId: pid },
        lines: [],
      };
    }

    /* ---- H3C NAT address-group ---- */
    if (matchPrefix(first, 'nat') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'address-group') && tokens[2]) {
      const gid = Number(tokens[2]);
      if (!Number.isInteger(gid) || gid < 1) {
        return { topology, session: nextSession, lines: ['Error: 用法 nat address-group <编号>'] };
      }
      const nextTopo = cloneTopology(topology);
      const dev = nextTopo.devices[device.id];
      if (!dev.natAddressGroups) dev.natAddressGroups = {};
      if (!dev.natAddressGroups[gid]) dev.natAddressGroups[gid] = { id: gid, start: '', end: '' };
      return {
        topology: nextTopo,
        session: { ...nextSession, view: 'nat-group', currentNatGroup: gid },
        lines: [],
      };
    }
  }

  // INTERFACE VIEW
  if (nextSession.view === 'interface' && nextSession.currentIf) {
    const ifName = nextSession.currentIf;
    const iface = device.interfaces[ifName];
    if (!iface) {
      return { topology, session: { ...nextSession, view: 'system' }, lines: ['Error: Interface missing.'] };
    }

    if (matchPrefix(first, 'shutdown')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].adminUp = false;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    if (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'shutdown')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].adminUp = true;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    if (matchPrefix(first, 'description') && tokens.length >= 2) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].description = tokens.slice(1).join(' ');
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    if (matchPrefix(first, 'ip') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'address')) {
      if (device.type === 'l2-switch') {
        return {
          topology,
          session: nextSession,
          lines: ['Error: 二层交换机物理接口不能直接配 IP（如需管理/路由请使用三层交换机）。'],
        };
      }
      if (iface.linkMode !== 'route' && iface.kind === 'physical') {
        return {
          topology,
          session: nextSession,
          lines: [
            `Error: 三层交换机物理接口默认工作在二层交换模式。请先配置 Vlanif 接口，或执行 ${
              vendor === 'huawei' ? 'undo portswitch' : 'port link-mode route'
            } 切换为三层路由口。`,
          ],
        };
      }
      if (tokens.length < 4) {
        return { topology, session: nextSession, lines: ['Error: 用法 ip address <IP> <掩码|位数>'] };
      }
      const ip = tokens[2];
      const mask = parseMaskInput(tokens[3]);
      if (!isValidIpv4(ip) || !mask) {
        return { topology, session: nextSession, lines: ['Error: 无效的 IP 或掩码。'] };
      }
      const prefix = maskToPrefix(mask) ?? -1;
      const firstOctet = Number(ip.split('.')[0]);
      if (ip === '0.0.0.0' || ip === '255.255.255.255' || firstOctet >= 224) {
        return { topology, session: nextSession, lines: [`Error: ${ip} 不是可配置的单播地址（0.0.0.0/组播/广播地址真机拒绝）。`] };
      }
      if (prefix === 0 || (prefix === 32 && iface.kind === 'physical')) {
        return { topology, session: nextSession, lines: ['Error: 掩码位数范围 1-31（/32 仅 LoopBack 接口）。'] };
      }
      if (prefix <= 30) {
        const net = networkAddress(ip, mask);
        const bcastInt = (ipToInt(net) | (~ipToInt(mask) >>> 0)) >>> 0;
        if (ip === net || ipToInt(ip) === bcastInt) {
          return { topology, session: nextSession, lines: [`Error: ${ip}/${prefix} 是网络地址或广播地址，不能配给接口。`] };
        }
      }
      const overlap = Object.values(device.interfaces).find(
        (o) => o.name !== ifName && o.ip && o.mask && (ipInNetwork(ip, o.ip, o.mask) || ipInNetwork(o.ip, ip, mask)),
      );
      if (overlap) {
        return { topology, session: nextSession, lines: [`Error: 与接口 ${overlap.name}（${overlap.ip}/${maskToPrefix(overlap.mask!)}）网段重叠，真机要求不同接口位于不同网段。`] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].ip = ip;
      nextTopo.devices[device.id].interfaces[ifName].mask = mask;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    if (
      matchPrefix(first, 'undo') &&
      tokens[1] &&
      matchPrefix(tokens[1].toLowerCase(), 'ip') &&
      tokens[2] &&
      matchPrefix(tokens[2].toLowerCase(), 'address')
    ) {
      const nextTopo = cloneTopology(topology);
      delete nextTopo.devices[device.id].interfaces[ifName].ip;
      delete nextTopo.devices[device.id].interfaces[ifName].mask;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    // L3 Switch route mode toggle
    if (
      (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'portswitch')) ||
      (matchPrefix(first, 'port') && tokens[1] === 'link-mode' && tokens[2] === 'route')
    ) {
      if (device.type !== 'l3-switch' || iface.kind !== 'physical') {
        return { topology, session: nextSession, lines: ['Error: 仅三层交换机物理端口支持切换路由模式。'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].linkMode = 'route';
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    // Subinterface dot1q
    if (
      (matchPrefix(first, 'dot1q') && tokens.includes('vid')) ||
      (matchPrefix(first, 'vlan-type') && tokens[1] === 'dot1q')
    ) {
      const isHuaweiSyntax = matchPrefix(first, 'dot1q');
      if (vendor === 'h3c' && isHuaweiSyntax) {
        return {
          topology,
          session: nextSession,
          lines: ['Error: 当前为华三 Comware 模式，子接口封装请用 "vlan-type dot1q vid <vlan-id>"。'],
        };
      }
      if (vendor === 'huawei' && !isHuaweiSyntax) {
        return {
          topology,
          session: nextSession,
          lines: ['Error: 当前为华为 VRP 模式，子接口封装请用 "dot1q termination vid <vlan-id>"。'],
        };
      }
      const vidToken = tokens.find((t) => /^\d+$/.test(t));
      const vid = vidToken ? Number(vidToken) : NaN;
      if (!Number.isInteger(vid) || vid < 1 || vid > 4094) {
        return { topology, session: nextSession, lines: ['Error: 请指定有效的 VLAN ID (1-4094)。'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].vlanTag = vid;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    // Switchport link-type & VLAN assignment
    if (matchPrefix(first, 'port')) {
      if (device.type === 'router') {
        return { topology, session: nextSession, lines: ['Error: 路由器接口不支持二层 port 命令。'] };
      }
      const t1 = (tokens[1] || '').toLowerCase();
      const t2 = (tokens[2] || '').toLowerCase();
      const t3 = (tokens[3] || '').toLowerCase();

      // port link-type access | trunk
      if (matchPrefix(t1, 'link-type')) {
        if (matchPrefix(t2, 'access')) {
          const nextTopo = cloneTopology(topology);
          const target = nextTopo.devices[device.id].interfaces[ifName];
          target.linkMode = 'access';
          target.allowedVlans = [target.pvid];
          return { topology: nextTopo, session: nextSession, lines: [] };
        }
        if (matchPrefix(t2, 'trunk')) {
          const nextTopo = cloneTopology(topology);
          const target = nextTopo.devices[device.id].interfaces[ifName];
          target.linkMode = 'trunk';
          if (!target.allowedVlans.includes(1)) target.allowedVlans = [1, ...target.allowedVlans];
          return { topology: nextTopo, session: nextSession, lines: [] };
        }
      }

      // Access VLAN: Huawei `port default vlan X`, H3C `port access vlan X`
      if (matchPrefix(t1, 'default') && matchPrefix(t2, 'vlan') && tokens[3]) {
        if (vendor === 'h3c') {
          return {
            topology,
            session: nextSession,
            lines: ['Error: 当前为华三 Comware 模式，Access 口划分 VLAN 请用 "port access vlan <id>"（提示：华为才用 port default vlan）。'],
          };
        }
        const vid = Number(tokens[3]);
        if (!Number.isInteger(vid) || vid < 1 || vid > 4094) {
          return { topology, session: nextSession, lines: ['Error: 无效的 VLAN ID。'] };
        }
        if (!device.vlans[vid]) {
          return { topology, session: nextSession, lines: [`Error: VLAN ${vid} 不存在，请先在系统视图执行 "vlan ${vid}" 创建再划分端口。`] };
        }
        const nextTopo = cloneTopology(topology);
        const target = nextTopo.devices[device.id].interfaces[ifName];
        target.linkMode = 'access';
        target.pvid = vid;
        target.allowedVlans = [vid];
        return { topology: nextTopo, session: nextSession, lines: [] };
      }

      if (matchPrefix(t1, 'access') && matchPrefix(t2, 'vlan') && tokens[3]) {
        if (vendor === 'huawei') {
          return {
            topology,
            session: nextSession,
            lines: ['Error: 当前为华为 VRP 模式，Access 口划分 VLAN 请用 "port default vlan <id>"（提示：华三才用 port access vlan）。'],
          };
        }
        const vid = Number(tokens[3]);
        if (!Number.isInteger(vid) || vid < 1 || vid > 4094) {
          return { topology, session: nextSession, lines: ['Error: 无效的 VLAN ID。'] };
        }
        if (!device.vlans[vid]) {
          return { topology, session: nextSession, lines: [`Error: VLAN ${vid} 不存在，请先在系统视图执行 "vlan ${vid}" 创建再划分端口。`] };
        }
        const nextTopo = cloneTopology(topology);
        const target = nextTopo.devices[device.id].interfaces[ifName];
        target.linkMode = 'access';
        target.pvid = vid;
        target.allowedVlans = [vid];
        return { topology: nextTopo, session: nextSession, lines: [] };
      }

      // Trunk allow-pass (Huawei) / permit (H3C)
      if (matchPrefix(t1, 'trunk') && (matchPrefix(t2, 'allow-pass') || matchPrefix(t2, 'permit')) && matchPrefix(t3, 'vlan')) {
        const isAllowPass = matchPrefix(t2, 'allow-pass');
        if (vendor === 'h3c' && isAllowPass) {
          return {
            topology,
            session: nextSession,
            lines: ['Error: 当前为华三 Comware 模式，Trunk 放行 VLAN 请用 "port trunk permit vlan <id...>"（华为才用 allow-pass）。'],
          };
        }
        if (vendor === 'huawei' && !isAllowPass) {
          return {
            topology,
            session: nextSession,
            lines: ['Error: 当前为华为 VRP 模式，Trunk 放行 VLAN 请用 "port trunk allow-pass vlan <id...>"（华三才用 permit）。'],
          };
        }
        if (iface.linkMode !== 'trunk') {
          return {
            topology,
            session: nextSession,
            lines: ['Error: 请先执行 "port link-type trunk" 将端口设为 Trunk 模式。'],
          };
        }
        const vids = parseVlanList(tokens.slice(4), true);
        if (vids.length === 0) {
          return { topology, session: nextSession, lines: ['Error: 请指定要放行的 VLAN 列表，如 10 20 或 all。'] };
        }
        if (vids.length <= 100) {
          const missing = vids.filter((v) => !device.vlans[v]);
          if (missing.length) {
            return { topology, session: nextSession, lines: [`Error: VLAN ${missing.join(' ')} 不存在，请先创建再放行。`] };
          }
        }
        const nextTopo = cloneTopology(topology);
        const target = nextTopo.devices[device.id].interfaces[ifName];
        target.allowedVlans = Array.from(new Set([...target.allowedVlans, ...vids])).sort((a, b) => a - b);
        return { topology: nextTopo, session: nextSession, lines: [] };
      }

      // port trunk pvid vlan X
      if (matchPrefix(t1, 'trunk') && matchPrefix(t2, 'pvid') && matchPrefix(t3, 'vlan') && tokens[4]) {
        const vid = Number(tokens[4]);
        if (!Number.isInteger(vid) || vid < 1 || vid > 4094) {
          return { topology, session: nextSession, lines: ['Error: 无效的 VLAN ID。'] };
        }
        const nextTopo = cloneTopology(topology);
        nextTopo.devices[device.id].interfaces[ifName].pvid = vid;
        return { topology: nextTopo, session: nextSession, lines: [] };
      }
    }

    // NAT outbound <acl> [address-group <n>]
    if (matchPrefix(first, 'nat') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'outbound') && tokens[2]) {
      const aclId = Number(tokens[2]);
      if (!Number.isInteger(aclId)) {
        return { topology, session: nextSession, lines: ['Error: 请指定合法的 ACL 编号，如 nat outbound 2000。'] };
      }
      const gi = tokens.findIndex((t) => t.toLowerCase() === 'address-group');
      const gid = gi >= 0 && tokens[gi + 1] ? Number(tokens[gi + 1]) : undefined;
      if (gid !== undefined && (!Number.isInteger(gid) || !device.natAddressGroups?.[gid])) {
        return { topology, session: nextSession, lines: ['Error: 地址池不存在，请先 nat address-group 创建并配置 address。'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].natOutboundAcl = aclId;
      nextTopo.devices[device.id].interfaces[ifName].natOutboundGroup = gid;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C NAT server (static port mapping) ---- */
    if (matchPrefix(first, 'nat') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'server')) {
      // nat server protocol tcp global current-interface 20 21 inside 192.168.1.10 20 21
      const pi = tokens.findIndex((t) => t.toLowerCase() === 'protocol');
      const gi = tokens.findIndex((t) => t.toLowerCase() === 'global');
      const ii = tokens.findIndex((t) => t.toLowerCase() === 'inside');
      if (pi < 0 || gi < 0 || ii < 0 || ii <= gi) {
        return { topology, session: nextSession, lines: ['Error: 用法 nat server protocol tcp|udp global current-interface <端口>[结束端口] inside <IP> <端口>[结束端口]'] };
      }
      const proto = tokens[pi + 1]?.toLowerCase();
      if (proto !== 'tcp' && proto !== 'udp') {
        return { topology, session: nextSession, lines: ['Error: 协议须为 tcp 或 udp。'] };
      }
      const globalTokens = tokens.slice(gi + 1, ii);
      const insideTokens = tokens.slice(ii + 1);
      const gPorts = globalTokens.filter((t) => /^\d+$/.test(t)).map(Number);
      const insideIp = insideTokens.find((t) => isValidIpv4(t));
      const iPorts = insideTokens.filter((t) => /^\d+$/.test(t)).map(Number);
      if (!gPorts.length || !insideIp || !iPorts.length) {
        return { topology, session: nextSession, lines: ['Error: 缺少端口或 inside 地址。'] };
      }
      const nextTopo = cloneTopology(topology);
      const target = nextTopo.devices[device.id].interfaces[ifName];
      if (!target.natServers) target.natServers = [];
      target.natServers.push({
        protocol: proto,
        globalPort: gPorts[0],
        globalPortEnd: gPorts[1],
        insideIp,
        insidePort: iPorts[0],
        insidePortEnd: iPorts[1],
      });
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C DHCP relay ---- */
    if (matchPrefix(first, 'dhcp') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'select') && tokens[2]) {
      const mode = tokens[2].toLowerCase();
      if (mode !== 'relay' && mode !== 'server') {
        return { topology, session: nextSession, lines: ['Error: 用法 dhcp select relay|server'] };
      }
      const nextTopo = cloneTopology(topology);
      const target = nextTopo.devices[device.id].interfaces[ifName];
      target.dhcpRelayServers = mode === 'relay' ? (target.dhcpRelayServers ?? []) : undefined;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'dhcp') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'relay') &&
        tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'server-address') && tokens[3]) {
      if (!isValidIpv4(tokens[3])) {
        return { topology, session: nextSession, lines: ['Error: 无效的 DHCP 服务器地址。'] };
      }
      const nextTopo = cloneTopology(topology);
      const target = nextTopo.devices[device.id].interfaces[ifName];
      if (!target.dhcpRelayServers) target.dhcpRelayServers = [];
      if (!target.dhcpRelayServers.includes(tokens[3])) target.dhcpRelayServers.push(tokens[3]);
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C STP per-port ---- */
    if (matchPrefix(first, 'stp') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'cost') && tokens[2]) {
      const cost = Number(tokens[2]);
      if (!Number.isInteger(cost) || cost < 1) {
        return { topology, session: nextSession, lines: ['Error: 用法 stp cost <1-200000000>'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].stpCost = cost;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'stp') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'edged-port')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].stpEdgedPort = true;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C link aggregation membership ---- */
    if (matchPrefix(first, 'port') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'link-aggregation') &&
        tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'group') && tokens[3]) {
      const g = Number(tokens[3]);
      if (!Number.isInteger(g) || !device.interfaces[`BAGG${g}`]) {
        return { topology, session: nextSession, lines: ['Error: 聚合组不存在，请先 interface Bridge-Aggregation 创建。'] };
      }
      if (iface.kind !== 'physical') {
        return { topology, session: nextSession, lines: ['Error: 仅物理接口可加入聚合组。'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].aggGroup = g;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C port-isolate membership ---- */
    if (matchPrefix(first, 'port-isolate') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'enable') &&
        tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'group') && tokens[3]) {
      const g = Number(tokens[3]);
      if (!Number.isInteger(g) || !device.isolateGroups?.includes(g)) {
        return { topology, session: nextSession, lines: ['Error: 隔离组不存在，请先在系统视图 port-isolate group 创建。'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].isolateGroup = g;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C interface dot1x ---- */
    if (first === 'dot1x' && tokens.length === 1) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].dot1xEnabled = true;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C packet-filter ---- */
    if (matchPrefix(first, 'packet-filter') && tokens[1]) {
      const aclId = Number(tokens[1]);
      const dir = tokens[2]?.toLowerCase();
      if (!Number.isInteger(aclId) || (dir !== 'inbound' && dir !== 'outbound')) {
        return { topology, session: nextSession, lines: ['Error: 用法 packet-filter <acl编号> inbound|outbound'] };
      }
      if (!device.acls[aclId]) {
        return { topology, session: nextSession, lines: ['Error: ACL 不存在，请先创建。'] };
      }
      const nextTopo = cloneTopology(topology);
      const target = nextTopo.devices[device.id].interfaces[ifName];
      if (!target.packetFilters) target.packetFilters = [];
      target.packetFilters = target.packetFilters.filter((f) => f.direction !== dir);
      target.packetFilters.push({ acl: aclId, direction: dir as 'inbound' | 'outbound' });
      return { topology: nextTopo, session: nextSession, lines: [] };
    }

    /* ---- H3C RIP per-interface ---- */
    if (matchPrefix(first, 'rip') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'summary-address') && tokens[2] && tokens[3]) {
      const mask = parseMaskInput(tokens[3]);
      if (!isValidIpv4(tokens[2]) || !mask) {
        return { topology, session: nextSession, lines: ['Error: 用法 rip summary-address <网段> <掩码|位数>'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].ripSummary = { network: tokens[2], mask };
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'rip') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'authentication-mode') && tokens[2]) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].interfaces[ifName].ripAuth = tokens.slice(2).join(' ');
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // VLAN VIEW
  if (nextSession.view === 'vlan' && nextSession.currentVlanId !== undefined) {
    // Comware 允许在 VLAN 视图里直接敲 vlan <id> 切到下一个 VLAN 视图
    // （H3CNE 实验文档里的写法：[SW1-vlan10] vlan 20 -> [SW1-vlan20]）
    if (matchPrefix(first, 'vlan') && tokens.length >= 2) {
      const vids = parseVlanList(tokens.slice(1));
      if (vids.length === 0) {
        return { topology, session: nextSession, lines: ['Error: 无效的 VLAN ID (1-4094)。'] };
      }
      const nextTopo = cloneTopology(topology);
      const nextDev = nextTopo.devices[device.id];
      for (const vid of vids) {
        if (!nextDev.vlans[vid]) nextDev.vlans[vid] = { id: vid };
      }
      return {
        topology: nextTopo,
        session: { ...nextSession, view: 'vlan', currentVlanId: vids[0] },
        lines: [],
      };
    }

    if (matchPrefix(first, 'name') && tokens[1]) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].vlans[nextSession.currentVlanId] = {
        id: nextSession.currentVlanId,
        name: tokens[1],
      };
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'port') && tokens.length >= 2) {
      // H3C style: inside `vlan 10`, `port GigabitEthernet 0/1` or `port g0/1`
      const ifResolved = resolveInterfaceName(device, tokens.slice(1).join(''));
      if (!ifResolved) {
        return { topology, session: nextSession, lines: ['Error: 未找到该接口。'] };
      }
      const nextTopo = cloneTopology(topology);
      const target = nextTopo.devices[device.id].interfaces[ifResolved.canonical];
      if (target && target.kind === 'physical') {
        target.linkMode = 'access';
        target.pvid = nextSession.currentVlanId;
        target.allowedVlans = [nextSession.currentVlanId];
      }
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // OSPF VIEW
  if (nextSession.view === 'ospf') {
    if (matchPrefix(first, 'area') && tokens[1]) {
      const areaId = normalizeAreaId(tokens[1]);
      if (!areaId) {
        return { topology, session: nextSession, lines: ['Error: 无效的 Area ID (如 0 或 0.0.0.0)。'] };
      }
      return {
        topology,
        session: { ...nextSession, view: 'ospf-area', currentAreaId: areaId },
        lines: [],
      };
    }
  }

  // OSPF AREA VIEW
  if (nextSession.view === 'ospf-area' && nextSession.currentAreaId) {
    // Comware 允许在 area 视图内直接切另一个 area（[R1-ospf-1-area-0.0.0.0] area 1）
    if (matchPrefix(first, 'area') && tokens[1]) {
      const areaId = normalizeAreaId(tokens[1]);
      if (!areaId) {
        return { topology, session: nextSession, lines: ['Error: 无效的 Area ID (如 0 或 0.0.0.0)。'] };
      }
      return { topology, session: { ...nextSession, currentAreaId: areaId }, lines: [] };
    }
    if (matchPrefix(first, 'network') && tokens.length >= 3) {
      const net = tokens[1];
      const wc = tokens[2];
      if (!isValidIpv4(net) || !isValidIpv4(wc)) {
        return { topology, session: nextSession, lines: ['Error: 用法 network <网段IP> <反掩码>，如 network 10.0.12.0 0.0.0.3'] };
      }
      const nextTopo = cloneTopology(topology);
      if (!nextTopo.devices[device.id].ospf) {
        nextTopo.devices[device.id].ospf = { processId: nextSession.currentOspfId ?? 1, networks: [] };
      }
      const ospf = nextTopo.devices[device.id].ospf!;
      const exists = ospf.networks.some(
        (n) => n.network === net && n.wildcard === wc && n.area === nextSession.currentAreaId
      );
      if (!exists) {
        ospf.networks.push({ network: net, wildcard: wc, area: nextSession.currentAreaId });
      }
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'network') && tokens.length >= 4) {
      const net = tokens[2];
      const wc = tokens[3];
      const nextTopo = cloneTopology(topology);
      if (!nextTopo.devices[device.id].ospf) {
        nextTopo.devices[device.id].ospf = { processId: nextSession.currentOspfId ?? 1, networks: [] };
      }
      const ospf = nextTopo.devices[device.id].ospf!;
      ospf.networks = ospf.networks.filter(
        (n) => !(n.network === net && n.wildcard === wc && n.area === nextSession.currentAreaId)
      );
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // ACL VIEW
  if (nextSession.view === 'acl' && nextSession.currentAclId !== undefined) {
    if (matchPrefix(first, 'rule')) {
      let idx = 1;
      let ruleId = (device.acls[nextSession.currentAclId]?.length ?? 0) * 5 + 5;
      if (/^\d+$/.test(tokens[idx] || '')) {
        ruleId = Number(tokens[idx]);
        idx++;
      }
      const action = tokens[idx]?.toLowerCase();
      if (action !== 'permit' && action !== 'deny') {
        return { topology, session: nextSession, lines: ['Error: 用法 rule [id] permit|deny [ip|tcp|udp|icmp] source <ip|any> [反掩码] [destination <ip|any> [反掩码]] [destination-port eq <port>|range <p1> <p2>]'] };
      }
      idx++;
      // optional protocol (advanced ACL)
      let protocol: 'ip' | 'tcp' | 'udp' | 'icmp' | undefined;
      const protoTok = tokens[idx]?.toLowerCase();
      if (protoTok === 'ip' || protoTok === 'tcp' || protoTok === 'udp' || protoTok === 'icmp') {
        protocol = protoTok;
        idx++;
      }
      const rule: AclRule = { id: ruleId, action, source: 'any', protocol };
      // walk keyword fields
      while (idx < tokens.length) {
        const kw = tokens[idx].toLowerCase();
        if (kw === 'source') {
          idx++;
          const src = tokens[idx] || 'any';
          if (src !== 'any' && !isValidIpv4(src)) {
            return { topology, session: nextSession, lines: ['Error: 无效的源地址。'] };
          }
          rule.source = src;
          idx++;
          if (tokens[idx] && (isValidIpv4(tokens[idx]) || tokens[idx] === '0')) {
            rule.wildcard = tokens[idx] === '0' ? '0.0.0.0' : tokens[idx];
            idx++;
          }
        } else if (kw === 'destination') {
          idx++;
          const dst = tokens[idx] || 'any';
          if (dst !== 'any' && !isValidIpv4(dst)) {
            return { topology, session: nextSession, lines: ['Error: 无效的目的地址。'] };
          }
          rule.destination = dst;
          idx++;
          if (tokens[idx] && (isValidIpv4(tokens[idx]) || tokens[idx] === '0')) {
            rule.destWildcard = tokens[idx] === '0' ? '0.0.0.0' : tokens[idx];
            idx++;
          }
        } else if (kw === 'destination-port') {
          idx++;
          const op = tokens[idx]?.toLowerCase();
          if (op === 'eq' && tokens[idx + 1] && /^\d+$/.test(tokens[idx + 1])) {
            rule.destPortOp = 'eq';
            rule.destPort = Number(tokens[idx + 1]);
            idx += 2;
          } else if (op === 'range' && /^\d+$/.test(tokens[idx + 1] || '') && /^\d+$/.test(tokens[idx + 2] || '')) {
            rule.destPortOp = 'range';
            rule.destPort = Number(tokens[idx + 1]);
            rule.destPortEnd = Number(tokens[idx + 2]);
            idx += 3;
          } else {
            return { topology, session: nextSession, lines: ['Error: 用法 destination-port eq <端口> | range <端口1> <端口2>'] };
          }
        } else {
          return { topology, session: nextSession, lines: [`Error: 无法识别的规则字段 "${tokens[idx]}"。`] };
        }
      }
      const nextTopo = cloneTopology(topology);
      const list = nextTopo.devices[device.id].acls[nextSession.currentAclId] || [];
      list.push(rule);
      list.sort((a, b) => a.id - b.id);
      nextTopo.devices[device.id].acls[nextSession.currentAclId] = list;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // SECURITY ZONE VIEW
  if (nextSession.view === 'security-zone' && nextSession.currentZone) {
    const zone = nextSession.currentZone;
    const isImport = matchPrefix(first, 'import') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'interface');
    const isUndoImport =
      matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'import') &&
      tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'interface');
    if (isImport || isUndoImport) {
      const ifToken = isImport ? tokens.slice(2).join('') : tokens.slice(3).join('');
      const resolved = resolveInterfaceName(device, ifToken);
      if (!resolved || device.interfaces[resolved.canonical]?.kind !== 'physical') {
        return { topology, session: nextSession, lines: ['Error: 只能将物理接口加入安全域。'] };
      }
      const nextTopo = cloneTopology(topology);
      const zones = nextTopo.devices[device.id].zones!;
      for (const z of Object.keys(zones)) zones[z] = zones[z].filter((i) => i !== resolved.canonical);
      if (isImport) zones[zone] = [...(zones[zone] || []), resolved.canonical];
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // SECURITY POLICY VIEW
  if (nextSession.view === 'security-policy') {
    if (matchPrefix(first, 'rule') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'name') && tokens[2]) {
      const name = tokens[2];
      const nextTopo = cloneTopology(topology);
      const dev = nextTopo.devices[device.id];
      if (!dev.securityPolicy) dev.securityPolicy = [];
      if (!dev.securityPolicy.some((r) => r.name === name)) {
        dev.securityPolicy.push({ name, action: 'deny' });
      }
      return {
        topology: nextTopo,
        session: { ...nextSession, view: 'policy-rule', currentRule: name },
        lines: [],
      };
    }
    if (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'rule') && tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'name') && tokens[3]) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].securityPolicy = (nextTopo.devices[device.id].securityPolicy || []).filter((r) => r.name !== tokens[3]);
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // POLICY RULE VIEW
  if (nextSession.view === 'policy-rule' && nextSession.currentRule) {
    const ruleName = nextSession.currentRule;
    const mutate = (fn: (r: SecurityRule) => void): CliExecResult => {
      const nextTopo = cloneTopology(topology);
      const rule = (nextTopo.devices[device.id].securityPolicy || []).find((r) => r.name === ruleName);
      if (!rule) return { topology, session: nextSession, lines: ['Error: Rule missing.'] };
      fn(rule);
      return { topology: nextTopo, session: nextSession, lines: [] };
    };
    if (matchPrefix(first, 'source-zone') && tokens[1]) return mutate((r) => { r.sourceZone = tokens[1]; });
    if (matchPrefix(first, 'destination-zone') && tokens[1]) return mutate((r) => { r.destinationZone = tokens[1]; });
    if (matchPrefix(first, 'action') && tokens[1] && (tokens[1] === 'pass' || tokens[1] === 'deny')) {
      return mutate((r) => { r.action = tokens[1] as 'pass' | 'deny'; });
    }
    if ((matchPrefix(first, 'source-ip') || matchPrefix(first, 'destination-ip')) && tokens[1]) {
      const isSrc = matchPrefix(first, 'source-ip');
      if (tokens[1] === 'any') return mutate((r) => { if (isSrc) { r.sourceIp = undefined; r.sourceMask = undefined; } else { r.destinationIp = undefined; r.destinationMask = undefined; } });
      const mask = tokens[2] ? parseMaskInput(tokens[2]) : '255.255.255.255';
      if (!isValidIpv4(tokens[1]) || !mask) {
        return { topology, session: nextSession, lines: ['Error: 用法 source-ip <IP> <掩码|位数> 或 source-ip any'] };
      }
      return mutate((r) => {
        if (isSrc) { r.sourceIp = tokens[1]; r.sourceMask = mask; }
        else { r.destinationIp = tokens[1]; r.destinationMask = mask; }
      });
    }
  }

  // WLAN SERVICE-TEMPLATE VIEW
  if (nextSession.view === 'wlan-st' && nextSession.currentSt !== undefined) {
    const id = nextSession.currentSt;
    if (matchPrefix(first, 'ssid') && tokens[1]) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].wlan!.serviceTemplates[id].ssid = tokens.slice(1).join(' ');
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'service-template') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'enable')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].wlan!.serviceTemplates[id].enabled = true;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'service-template')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].wlan!.serviceTemplates[id].enabled = false;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // WLAN AP VIEW
  if (nextSession.view === 'wlan-ap' && nextSession.currentAp) {
    const apName = nextSession.currentAp;
    if (matchPrefix(first, 'serial-id') && tokens[1]) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].wlan!.aps[apName].serialId = tokens[1];
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'radio') && tokens[1] && /^\d+$/.test(tokens[1])) {
      const n = Number(tokens[1]);
      const nextTopo = cloneTopology(topology);
      const entry = nextTopo.devices[device.id].wlan!.aps[apName];
      if (!entry.radios[n]) entry.radios[n] = { enabled: false };
      return {
        topology: nextTopo,
        session: { ...nextSession, view: 'wlan-radio', currentRadio: n },
        lines: [],
      };
    }
  }

  // WLAN RADIO VIEW
  if (nextSession.view === 'wlan-radio' && nextSession.currentAp && nextSession.currentRadio !== undefined) {
    const apName = nextSession.currentAp;
    const n = nextSession.currentRadio;
    if (matchPrefix(first, 'radio') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'enable')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].wlan!.aps[apName].radios[n].enabled = true;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'radio')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].wlan!.aps[apName].radios[n].enabled = false;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'service-template') && tokens[1] && /^\d+$/.test(tokens[1])) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].wlan!.aps[apName].radios[n].serviceTemplate = Number(tokens[1]);
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // RIP VIEW
  if (nextSession.view === 'rip' && device.rip) {
    if (matchPrefix(first, 'version') && tokens[1]) {
      const v = Number(tokens[1]);
      if (v !== 1 && v !== 2) {
        return { topology, session: nextSession, lines: ['Error: 版本须为 1 或 2。'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].rip!.version = v as 1 | 2;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'summary')) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].rip!.summary = false;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'summary') && tokens.length === 1) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].rip!.summary = true;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'network') && tokens[1]) {
      if (!isValidIpv4(tokens[1])) {
        return { topology, session: nextSession, lines: ['Error: 用法 network <主类网段>，如 network 192.168.1.0'] };
      }
      const nextTopo = cloneTopology(topology);
      const rip = nextTopo.devices[device.id].rip!;
      if (!rip.networks.includes(tokens[1])) rip.networks.push(tokens[1]);
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'undo') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'network') && tokens[2]) {
      const nextTopo = cloneTopology(topology);
      const rip = nextTopo.devices[device.id].rip!;
      rip.networks = rip.networks.filter((n) => n !== tokens[2]);
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'silent-interface') && tokens[1]) {
      const resolved = resolveInterfaceName(device, tokens.slice(1).join(''));
      if (!resolved) {
        return { topology, session: nextSession, lines: ['Error: 未找到该接口。'] };
      }
      const nextTopo = cloneTopology(topology);
      const rip = nextTopo.devices[device.id].rip!;
      if (!rip.silentInterfaces.includes(resolved.canonical)) rip.silentInterfaces.push(resolved.canonical);
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // LOCAL USER VIEW
  if (nextSession.view === 'luser' && nextSession.currentUser && device.localUsers?.[nextSession.currentUser]) {
    const uname = nextSession.currentUser;
    if (matchPrefix(first, 'password') && tokens[1]) {
      // password simple <pwd> / password cipher <pwd>（模拟统一按明文存储）
      const mode = tokens[1].toLowerCase();
      const pwd = (mode === 'simple' || mode === 'cipher') ? tokens[2] : tokens[1];
      if (!pwd) {
        return { topology, session: nextSession, lines: ['Error: 用法 password simple|cipher <密码>'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].localUsers![uname].password = pwd;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'service-type') && tokens[1]) {
      const nextTopo = cloneTopology(topology);
      const u = nextTopo.devices[device.id].localUsers![uname];
      for (const st of tokens.slice(1)) {
        if (!u.serviceTypes.includes(st.toLowerCase())) u.serviceTypes.push(st.toLowerCase());
      }
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'authorization-attribute') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'user-role') && tokens[2]) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].localUsers![uname].userRole = tokens[2];
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // VTY VIEW
  if (nextSession.view === 'vty' && device.vty) {
    if (matchPrefix(first, 'authentication-mode') && tokens[1]) {
      const mode = tokens[1].toLowerCase();
      if (mode !== 'scheme' && mode !== 'password' && mode !== 'none') {
        return { topology, session: nextSession, lines: ['Error: 用法 authentication-mode scheme|password|none'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].vty!.authenticationMode = mode as 'scheme' | 'password' | 'none';
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'user-role') && tokens[1]) {
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].vty!.userRole = tokens[1];
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'protocol') && tokens[1] && matchPrefix(tokens[1].toLowerCase(), 'inbound')) {
      return { topology, session: nextSession, lines: [] };
    }
  }

  // NAT ADDRESS GROUP VIEW
  if (nextSession.view === 'nat-group' && nextSession.currentNatGroup !== undefined && device.natAddressGroups?.[nextSession.currentNatGroup]) {
    if (matchPrefix(first, 'address') && tokens[1] && tokens[2]) {
      if (!isValidIpv4(tokens[1]) || !isValidIpv4(tokens[2])) {
        return { topology, session: nextSession, lines: ['Error: 用法 address <起始IP> <结束IP>'] };
      }
      const nextTopo = cloneTopology(topology);
      const g = nextTopo.devices[device.id].natAddressGroups![nextSession.currentNatGroup];
      g.start = tokens[1];
      g.end = tokens[2];
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  // DHCP POOL VIEW
  if (nextSession.view === 'dhcp-pool' && nextSession.currentPool) {
    const poolName = nextSession.currentPool;
    if (matchPrefix(first, 'network') && tokens[1] && tokens[2] && matchPrefix(tokens[2].toLowerCase(), 'mask') && tokens[3]) {
      const mask = parseMaskInput(tokens[3]);
      if (!isValidIpv4(tokens[1]) || !mask) {
        return { topology, session: nextSession, lines: ['Error: 用法 network <网段IP> mask <掩码|位数>'] };
      }
      const nextTopo = cloneTopology(topology);
      const pool = nextTopo.devices[device.id].dhcpPools![poolName];
      pool.network = tokens[1];
      pool.mask = mask;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'gateway-list') && tokens[1]) {
      if (!isValidIpv4(tokens[1])) {
        return { topology, session: nextSession, lines: ['Error: 无效的网关地址。'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].dhcpPools![poolName].gateway = tokens[1];
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
    if (matchPrefix(first, 'dns-list') && tokens[1]) {
      const servers = tokens.slice(1);
      if (!servers.every(isValidIpv4)) {
        return { topology, session: nextSession, lines: ['Error: 用法 dns-list <DNS1> [DNS2 ...]'] };
      }
      const nextTopo = cloneTopology(topology);
      nextTopo.devices[device.id].dhcpPools![poolName].dns = servers;
      return { topology: nextTopo, session: nextSession, lines: [] };
    }
  }

  return {
    topology,
    session: nextSession,
    lines: [`Error: Unrecognized command "${trimmed}" at current view.`],
  };
}

function computeNetworkStateSafe(topology: Topology): ComputedNetworkState {
  // Imported lazily in callers or directly; circular import avoided since network.ts doesn't import cli.ts
  return _computeNetworkState(topology);
}

import { computeNetworkState as _computeNetworkState } from './network';

function getCliHelpLinesAll(
  device: Device,
  session: CliSessionState,
  vendor: VendorMode
): string[] {
  if (device.type === 'pc' || device.type === 'sta') {
    return device.type === 'sta'
      ? [
          '  ssid <name>                   设置要关联的无线 SSID',
          '  ipconfig [<ip> <mask> [gw]]   查看或静态配置地址',
          '  ipconfig dhcp                 DHCP 自动获取地址',
          '  ping <ip> / tracert <ip>      连通性测试 / 路径追踪',
        ]
      : [
          '  ipconfig [<ip> <mask> [gw]]   查看或配置 PC 网络参数',
          '  ping <ip>                     ICMP 连通性测试',
          '  tracert <ip>                  路由路径追踪',
          '  arp -a                        查看 ARP 表',
        ];
  }
  if (device.type === 'ap') {
    return [
      '  display wlan ap               查看本机上线 / 射频状态',
      '  display device manuinfo       查看本机序列号（AC 登记用）',
      '  display ip interface brief    查看上行口状态',
      '  ping <ip>                     连通性测试',
      '  配置命令请在 AC 上执行（Fit AP 集中管理）',
    ];
  }
  switch (session.view) {
    case 'user':
      return [
        '  system-view                   进入系统配置视图 (简写 sys)',
        '  display version               查看软件版本与设备型号 (简写 dis ver)',
        '  display acl [编号]            查看 ACL 规则 (简写 dis acl)',
        '  display hotkey                查看命令行编辑热键表',
        '  display history-command       查看本终端历史命令',
        '  display clock                 查看系统时间',
        '  display ip interface brief    查看接口 IP 与状态摘要 (简写 dis ip int b)',
        '  display ip routing-table      查看路由表 (简写 dis ip rou)',
        '  display current-configuration 查看当前全部配置 (简写 dis cur)',
        '  ping <ip>                     测试连通性',
        '  save                          保存当前配置',
      ];
    case 'system':
      return [
        '  sysname <name>                修改设备主机名',
        '  interface <name>              进入接口视图 (如 int g0/0/0 或 int vlanif10)',
        '  vlan <id> / vlan batch ...    创建或进入 VLAN',
        '  ip route-static <dst> <mask> <nh> [preference <n>]  配置静态路由',
        '  ospf [process-id]             启动/进入 OSPF 进程视图',
        '  acl [number] <2000-2999>      创建/进入基本 ACL',
        '  security-zone name <zone>     防火墙：进入安全域视图（import interface 划接口）',
        '  security-policy ip            防火墙：进入域间策略视图（rule name ... action pass）',
        '  wlan service-template <id>    AC：创建无线服务模板（ssid / enable）',
        '  wlan ap <name> model <model>  AC：登记 AP（serial-id / radio / 绑定模板）',
        '  wlan auto-ap enable           AC：允许 AP 自动上线',
        '  dhcp enable / dhcp server ip-pool <name>  DHCP 服务器与地址池',
        '  dhcp server forbidden-ip <low> [high]     排除不参与分配的地址',
        '  rip [进程号]                  启动 RIP（version 2 / undo summary / network）',
        '  stp priority <4096倍数>       STP 桥优先级',
        '  dot1x / port-isolate group <n>  802.1X 与端口隔离组',
        '  local-user <name> class manage|network  本地用户（密码/服务类型/角色）',
        '  user-interface vty 0 4        VTY 线路（authentication-mode scheme）',
        '  telnet server enable / ftp server enable  开启远程管理服务',
        '  nat address-group <n>         NAT 地址池（address 起止IP）',
        '  display ...                   查看配置、接口、路由表、VLAN、OSPF 邻居、STP、聚合',
        '  quit / return                 返回上一级 / 返回用户视图',
      ];
    case 'interface':
      return [
        '  ip address <ip> <mask|prefix> 配置接口 IP 地址',
        '  shutdown / undo shutdown      关闭 / 开启接口',
        '  port link-type access|trunk   设置交换机端口模式',
        vendor === 'huawei'
          ? '  port default vlan <id>        Access 端口加入指定 VLAN (华为)'
          : '  port access vlan <id>         Access 端口加入指定 VLAN (华三)',
        vendor === 'huawei'
          ? '  port trunk allow-pass vlan <ids>  Trunk 放行 VLAN 列表 (华为)'
          : '  port trunk permit vlan <ids>      Trunk 放行 VLAN 列表 (华三)',
        vendor === 'huawei'
          ? '  dot1q termination vid <id>    子接口终结 VLAN 标签 (华为)'
          : '  vlan-type dot1q vid <id>      子接口终结 VLAN 标签 (华三)',
        '  nat outbound <acl> [address-group <n>]  出方向 NAT（Easy IP 或地址池）',
        '  nat server protocol tcp global ... inside ...  端口映射',
        '  packet-filter <acl> inbound|outbound  接口挂 ACL 过滤',
        '  dhcp select relay / dhcp relay server-address <ip>  DHCP 中继',
        '  stp cost <n> / stp edged-port  STP 路径开销 / 边缘端口',
        '  port link-aggregation group <n>  加入聚合组',
        '  port-isolate enable group <n>  加入端口隔离组',
        '  rip summary-address <网段> <掩码> / rip authentication-mode ...  RIP 汇总与认证',
        '  display this                  查看当前接口配置',
        '  quit / return                 退出接口视图',
      ];
    case 'ospf':
      return [
        '  area <id>                     进入 OSPF 区域视图 (如 area 0)',
        '  display ospf peer             查看 OSPF 邻居状态',
        '  quit / return                 退出 OSPF 视图',
      ];
    case 'ospf-area':
      return [
        '  network <ip> <wildcard>       在当前区域宣告网段 (如 network 10.0.12.0 0.0.0.3)',
        '  undo network <ip> <wildcard>  撤销宣告网段',
        '  quit / return                 退出区域视图',
      ];
    case 'vlan':
      return [
        '  vlan <id>                     在 VLAN 视图内直接切到另一个 VLAN（H3C 写法）',
        '  name <vlan-name>              设置 VLAN 名称',
        '  port <interface>              将接口直接加入当前 VLAN (华三快捷写法)',
        '  quit / return                 退出 VLAN 视图',
      ];
    case 'acl':
      return [
        '  rule [id] permit|deny source <ip|any> [wildcard]  添加 ACL 规则',
        '  quit / return                 退出 ACL 视图',
      ];
    case 'security-zone':
      return [
        '  import interface <name>       将物理接口加入当前安全域',
        '  undo import interface <name>  移出接口',
        '  quit / return                 退出安全域视图',
      ];
    case 'security-policy':
      return [
        '  rule name <name>              创建 / 进入域间策略规则',
        '  undo rule name <name>         删除规则',
        '  quit / return                 退出策略视图',
      ];
    case 'policy-rule':
      return [
        '  source-zone <zone>            匹配源安全域',
        '  destination-zone <zone>       匹配目的安全域',
        '  source-ip <ip> <mask|any>     匹配源地址',
        '  destination-ip <ip> <mask|any> 匹配目的地址',
        '  action pass|deny              放行 / 拒绝（域间默认拒绝）',
        '  quit / return                 退出规则视图',
      ];
    case 'wlan-st':
      return [
        '  ssid <name>                   设置无线服务 SSID',
        '  service-template enable       启用服务模板',
        '  undo service-template enable  停用服务模板',
        '  quit / return                 退出模板视图',
      ];
    case 'wlan-ap':
      return [
        '  serial-id <id>                登记 AP 序列号（display device manuinfo 可查）',
        '  radio <n>                     进入射频视图（如 radio 1）',
        '  quit / return                 退出 AP 视图',
      ];
    case 'wlan-radio':
      return [
        '  radio enable                  启用射频',
        '  service-template <id>         绑定服务模板',
        '  quit / return                 退出射频视图',
      ];
    case 'dhcp-pool':
      return [
        '  network <ip> mask <mask|prefix> 地址池网段',
        '  gateway-list <ip>             下发给客户端的网关',
        '  dns-list <ip> [ip2 ...]       下发给客户端的 DNS',
        '  quit / return                 退出地址池视图',
      ];
    case 'rip':
      return [
        '  version 1|2                   RIP 版本（实验常用 version 2）',
        '  undo summary                  关闭自动汇总',
        '  network <主类网段>            宣告网段（如 network 192.168.1.0）',
        '  silent-interface <接口>       抑制该接口发送 RIP 更新（只收不发）',
        '  quit / return                 退出 RIP 视图',
      ];
    case 'luser':
      return [
        '  password simple|cipher <pwd>  设置用户密码',
        '  service-type telnet|ftp|lan-access ...  授权服务类型',
        '  authorization-attribute user-role level-15  授权用户角色',
        '  quit / return                 退出本地用户视图',
      ];
    case 'vty':
      return [
        '  authentication-mode scheme|password|none  认证方式',
        '  user-role level-<n>           登录后的用户角色',
        '  quit / return                 退出 VTY 视图',
      ];
    case 'nat-group':
      return [
        '  address <起始IP> <结束IP>     NAT 地址池范围',
        '  quit / return                 退出地址池视图',
      ];
  }
}

export function cliCandidates(
  device: Device,
  session: CliSessionState,
  vendor: VendorMode
): string[] {
  const candidatesByView: Record<string, string[]> = {
    pc: ['ipconfig', 'ping', 'tracert', 'arp', 'help', 'clear'],
    user: [
      'system-view',
      'display version',
      'display clock',
      'display hotkey',
      'display history-command',
      'display acl',
      'display nat',
      'display current-configuration',
      'display ip interface brief',
      'display ip routing-table',
      'display vlan',
      'display ospf peer',
      'display mac-address',
      'display arp',
      'ping',
      'tracert',
      'save',
    ],
    system: [
      'sysname',
      'interface',
      'vlan',
      'vlan batch',
      'ip route-static',
      'ospf',
      'acl',
      'security-zone name',
      'security-policy ip',
      'wlan service-template',
      'wlan ap',
      'wlan auto-ap enable',
      'dhcp enable',
      'dhcp server ip-pool',
      'dhcp server forbidden-ip',
      'rip',
      'stp priority',
      'dot1x',
      'port-isolate group',
      'local-user',
      'user-interface vty',
      'telnet server enable',
      'ftp server enable',
      'nat address-group',
      'undo',
      'display version',
      'display acl',
      'display nat',
      'display current-configuration',
      'display ip interface brief',
      'display ip routing-table',
      'display vlan',
      'display ospf peer',
      'quit',
      'return',
    ],
    interface: [
      'ip address',
      'shutdown',
      'undo shutdown',
      'description',
      'port link-type access',
      'port link-type trunk',
      vendor === 'huawei' ? 'port default vlan' : 'port access vlan',
      vendor === 'huawei' ? 'port trunk allow-pass vlan' : 'port trunk permit vlan',
      vendor === 'huawei' ? 'dot1q termination vid' : 'vlan-type dot1q vid',
      vendor === 'huawei' ? 'undo portswitch' : 'port link-mode route',
      'nat outbound',
      'nat server protocol',
      'packet-filter',
      'dhcp select relay',
      'dhcp relay server-address',
      'stp cost',
      'stp edged-port',
      'port link-aggregation group',
      'port-isolate enable group',
      'dot1x',
      'rip summary-address',
      'rip authentication-mode',
      'display this',
      'quit',
      'return',
    ],
    ospf: ['area 0', 'display ospf peer', 'quit', 'return'],
    'ospf-area': ['network', 'undo network', 'area', 'display ospf peer', 'quit', 'return'],
    vlan: ['vlan', 'name', 'port', 'quit', 'return'],
    acl: ['rule permit source', 'rule deny source', 'quit', 'return'],
    'security-zone': ['import interface', 'undo import interface', 'quit', 'return'],
    'security-policy': ['rule name', 'undo rule name', 'quit', 'return'],
    'policy-rule': ['source-zone', 'destination-zone', 'source-ip', 'destination-ip', 'action pass', 'action deny', 'quit', 'return'],
    'wlan-st': ['ssid', 'service-template enable', 'undo service-template enable', 'quit', 'return'],
    'wlan-ap': ['serial-id', 'radio 1', 'quit', 'return'],
    'wlan-radio': ['radio enable', 'undo radio enable', 'service-template', 'quit', 'return'],
    'dhcp-pool': ['network', 'gateway-list', 'dns-list', 'quit', 'return'],
    rip: ['version 2', 'undo summary', 'network', 'silent-interface', 'quit', 'return'],
    luser: ['password simple', 'service-type', 'authorization-attribute user-role', 'quit', 'return'],
    vty: ['authentication-mode scheme', 'user-role', 'quit', 'return'],
    'nat-group': ['address', 'quit', 'return'],
  };

  return device.type === 'pc' || device.type === 'sta'
    ? device.type === 'sta'
      ? ['ssid', 'ipconfig', 'ipconfig dhcp', 'ping', 'tracert', 'help', 'clear']
      : candidatesByView.pc
    : device.type === 'ap'
      ? ['display wlan ap', 'display device manuinfo', 'display ip interface brief', 'ping', 'clear']
      : candidatesByView[session.view] || [];
}

export function autocompleteCli(
  input: string,
  device: Device,
  session: CliSessionState,
  vendor: VendorMode
): { completed: string; suggestions: string[] } {
  // Interface-name completion: "interface g" / "int vlan" -> real interface names
  const ifMatch = input.match(/^(interface|int)\s+(\S*)$/i);
  if (ifMatch && device.interfaces) {
    const names = Object.keys(device.interfaces);
    const hits = names.filter((n) => n.toLowerCase().startsWith(ifMatch[2].toLowerCase()));
    if (hits.length === 1) return { completed: `interface ${hits[0]} `, suggestions: [] };
    if (hits.length > 1) return { completed: input, suggestions: hits.map((h) => `interface ${h}`) };
  }
  const list = cliCandidates(device, session, vendor);
  const lower = input.toLowerCase();
  const matches = list.filter((c) => c.toLowerCase().startsWith(lower));

  if (matches.length === 1) {
    return { completed: matches[0] + ' ', suggestions: [] };
  }
  if (matches.length > 1) {
    // Find longest common prefix
    let prefix = matches[0];
    for (const m of matches.slice(1)) {
      while (!m.toLowerCase().startsWith(prefix.toLowerCase())) {
        prefix = prefix.slice(0, -1);
      }
    }
    return {
      completed: prefix.length > input.length ? prefix : input,
      suggestions: matches,
    };
  }
  return { completed: input, suggestions: [] };
}

/** Contextual `?` help (Comware style): "dis?" filters by prefix, "display ?" lists sub-commands. */
export function getCliHelpLines(
  device: Device,
  session: CliSessionState,
  vendor: VendorMode,
  input = ''
): string[] {
  const all = getCliHelpLinesAll(device, session, vendor);
  const q = input.trim().toLowerCase();
  if (!q) return all;
  const hits = all.filter((l) => l.trim().toLowerCase().startsWith(q));
  if (hits.length) return hits;
  const first = q.split(/\s+/)[0];
  const byFirst = all.filter((l) => l.trim().toLowerCase().startsWith(first));
  return byFirst.length ? byFirst : all;
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/**
 * Public CLI entry: adds Comware pipe filters (| include/exclude/begin),
 * ambiguous-abbreviation detection and did-you-mean hints on top of the engine.
 */
export function executeCliCommand(
  rawLine: string,
  topology: Topology,
  deviceId: string,
  session: CliSessionState,
  vendor: VendorMode
): CliExecResult {
  const pipe = rawLine.match(/^(.*?)\s*\|\s*(include|exclude|begin)\s+(.+)$/i);
  if (pipe) {
    const res = executeCliCommand(pipe[1], topology, deviceId, session, vendor);
    const kw = pipe[3].trim().toLowerCase();
    const mode = pipe[2].toLowerCase();
    let lines = res.lines;
    if (mode === 'include') lines = lines.filter((l) => l.toLowerCase().includes(kw));
    else if (mode === 'exclude') lines = lines.filter((l) => !l.toLowerCase().includes(kw));
    else {
      const idx = lines.findIndex((l) => l.toLowerCase().includes(kw));
      lines = idx >= 0 ? lines.slice(idx) : [];
    }
    return { ...res, lines };
  }

  const device = topology.devices[deviceId];
  const trimmed = rawLine.trim();
  if (device && trimmed && device.type !== 'pc' && device.type !== 'sta') {
    const first = trimmed.split(/\s+/)[0].toLowerCase();
    const cands = cliCandidates(device, session, vendor);
    const firstWords = [...new Set(cands.map((c) => c.split(/\s+/)[0].toLowerCase()))];
    const hits = firstWords.filter((w) => w.startsWith(first));
    if (hits.length > 1 && !firstWords.includes(first)) {
      return {
        topology,
        session,
        lines: [
          `Error: Ambiguous command "${first}" — 缩写有歧义，可能是：${hits.join(' / ')}`,
          '  多敲几个字母，或按 Tab 补全、? 查看帮助。',
        ],
      };
    }
  }

  const res = executeCliCommandInner(rawLine, topology, deviceId, session, vendor);
  if (device && res.lines.some((l) => /Unrecognized|不是可识别命令/.test(l))) {
    const cands = cliCandidates(device, session, vendor);
    const q = trimmed.toLowerCase();
    const scored = cands
      .map((c) => ({ c, d: Math.min(editDistance(q, c), editDistance(q.split(/\s+/)[0], c.split(/\s+/)[0])) }))
      .filter((x) => x.d <= 3 || x.c.startsWith(q.split(/\s+/)[0]))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    if (scored.length) {
      return {
        ...res,
        lines: [...res.lines, `  你是不是想敲：${scored.map((x) => x.c).join('  |  ')}（Tab 可补全，? 看帮助）`],
      };
    }
  }
  return res;
}
