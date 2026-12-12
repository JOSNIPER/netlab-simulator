import { PingResult, Topology } from './types';

/**
 * Simulated packet capture (pure-frontend substitute for HCL's Wireshark hook).
 * HCL captures real frames off VirtualBox NICs; NetLab has no real VMs, so packets
 * are synthesised from the engine's simulated traffic and can be exported as a
 * genuine .pcap file that Wireshark opens natively.
 */

export interface CapturedPacket {
  id: number;
  timeMs: number;
  linkId: string;
  linkLabel: string;
  deviceId: string;
  ifName: string;
  proto: 'ICMP' | 'ARP' | 'DHCP';
  srcIp?: string;
  dstIp?: string;
  srcMac: string;
  dstMac: string;
  ttl?: number;
  info: string;
  layers: { name: string; fields: [string, string][] }[];
  bytes: Uint8Array;
}

let seq = 0;
const resolvedPairs = new Set<string>();
export const resetCaptureSeq = () => {
  seq = 0;
  resolvedPairs.clear();
};

/** Deterministic locally-administered MAC for a device interface (simulated). */
export const macFor = (deviceId: string, ifName: string): string => {
  let h = 2166136261;
  const s = `${deviceId}/${ifName}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const b = (n: number) => ((h >>> (n * 8)) & 0xff).toString(16).padStart(2, '0');
  return `02:${b(0)}:${b(1)}:${b(2)}:${b(3)}:${b(4)}`;
};

const ipBytes = (ip: string): number[] => (ip || '0.0.0.0').split('.').map((n) => Number(n) & 0xff);
const macBytes = (mac: string): number[] => mac.split(':').map((x) => parseInt(x, 16));

const checksum = (data: number[]): number => {
  let sum = 0;
  for (let i = 0; i + 1 < data.length; i += 2) sum += (data[i] << 8) | data[i + 1];
  if (data.length % 2) sum += data[data.length - 1] << 8;
  while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);
  return (~sum) & 0xffff;
};

const ipv4Header = (proto: number, ttl: number, src: string, dst: string, payloadLen: number): number[] => {
  const total = 20 + payloadLen;
  const h = [
    0x45, 0x00, (total >> 8) & 0xff, total & 0xff,
    0x00, 0x01, 0x00, 0x00,
    ttl & 0xff, proto, 0x00, 0x00,
    ...ipBytes(src), ...ipBytes(dst),
  ];
  const cs = checksum(h);
  h[10] = (cs >> 8) & 0xff;
  h[11] = cs & 0xff;
  return h;
};

const ethHeader = (srcMac: string, dstMac: string, type: number): number[] => [
  ...macBytes(dstMac), ...macBytes(srcMac), (type >> 8) & 0xff, type & 0xff,
];

const icmpBytes = (type: number, id: number, seqNum: number): number[] => {
  const payload = Array.from({ length: 32 }, (_, i) => 0x61 + (i % 26));
  const body = [type, 0x00, 0x00, 0x00, (id >> 8) & 0xff, id & 0xff, (seqNum >> 8) & 0xff, seqNum & 0xff, ...payload];
  const cs = checksum(body);
  body[2] = (cs >> 8) & 0xff;
  body[3] = cs & 0xff;
  return body;
};

const arpBytes = (oper: number, sha: string, spa: string, tha: string, tpa: string): number[] => [
  0x00, 0x01, 0x08, 0x00, 0x06, 0x04, (oper >> 8) & 0xff, oper & 0xff,
  ...macBytes(sha), ...ipBytes(spa), ...macBytes(tha), ...ipBytes(tpa),
];

const dhcpBytes = (op: number, msgType: number, xid: number, yiaddr: string, chaddr: string): number[] => {
  const b = [
    op, 0x01, 0x06, 0x00,
    (xid >>> 24) & 0xff, (xid >>> 16) & 0xff, (xid >>> 8) & 0xff, xid & 0xff,
    0x00, 0x00, 0x00, 0x00,
    ...ipBytes('0.0.0.0'), ...ipBytes(yiaddr), ...ipBytes('0.0.0.0'), ...ipBytes('0.0.0.0'),
    ...macBytes(chaddr), ...Array(10).fill(0),
    ...Array(64).fill(0), ...Array(128).fill(0),
    0x63, 0x82, 0x53, 0x63,
    0x35, 0x01, msgType, 0xff,
  ];
  return b;
};

const udpBytes = (srcPort: number, dstPort: number, payload: number[]): number[] => {
  const len = 8 + payload.length;
  return [(srcPort >> 8) & 0xff, srcPort & 0xff, (dstPort >> 8) & 0xff, dstPort & 0xff, (len >> 8) & 0xff, len & 0xff, 0x00, 0x00, ...payload];
};

interface MkOpts {
  timeMs: number;
  linkId: string;
  linkLabel: string;
  deviceId: string;
  ifName: string;
  srcMac: string;
  dstMac: string;
  srcIp?: string;
  dstIp?: string;
  ttl?: number;
  info: string;
  proto: CapturedPacket['proto'];
  bytes: Uint8Array;
  layers: { name: string; fields: [string, string][] }[];
}

const mk = (o: MkOpts): CapturedPacket => ({ id: ++seq, ...o });

const frameLayer = (bytes: Uint8Array, timeMs: number): { name: string; fields: [string, string][] } => ({
  name: 'Frame',
  fields: [
    ['Arrival Time', `${(timeMs / 1000).toFixed(6)} s`],
    ['Frame Length', `${bytes.length} bytes`],
    ['Capture Source', 'NetLab 模拟报文（非真实网卡抓包）'],
  ],
});

const ethLayer = (srcMac: string, dstMac: string, type: number): { name: string; fields: [string, string][] } => ({
  name: 'Ethernet II',
  fields: [
    ['Destination', dstMac],
    ['Source', srcMac],
    ['Type', type === 0x0800 ? 'IPv4 (0x0800)' : 'ARP (0x0806)'],
  ],
});

const ipLayer = (src: string, dst: string, ttl: number, proto: number): { name: string; fields: [string, string][] } => ({
  name: 'Internet Protocol Version 4',
  fields: [
    ['Version', '4'],
    ['Header Length', '20 bytes'],
    ['Time to Live', String(ttl)],
    ['Protocol', proto === 1 ? 'ICMP (1)' : 'UDP (17)'],
    ['Source Address', src],
    ['Destination Address', dst],
  ],
});

/** Synthesise ICMP echo request/reply (plus initial ARP) per traversed link of a ping. */
export const buildPingPackets = (
  res: PingResult,
  topology: Topology,
  linkLabelOf: (linkId: string) => string,
  startMs: number,
): CapturedPacket[] => {
  const out: CapturedPacket[] = [];
  const hops = res.hops.filter((h) => h.linkId);
  const first = hops.find((h) => h.direction === 'forward');
  const pairKey = `${res.sourceDeviceId}>${res.targetIp}`;
  const needArp = first && !resolvedPairs.has(pairKey);
  let t = startMs;
  if (needArp && first) {
    const srcMac = macFor(first.deviceId, first.outIf || first.inIf || 'eth0');
    const fl = topology.links.find((l) => l.id === first.linkId);
    const peerId = fl ? (fl.fromDeviceId === first.deviceId ? fl.toDeviceId : fl.fromDeviceId) : first.deviceId;
    const peerIf = fl ? (fl.fromDeviceId === first.deviceId ? fl.toIf : fl.fromIf) : (first.inIf || first.outIf || 'eth0');
    const dstMac = macFor(peerId, peerIf);
    const req = arpBytes(1, srcMac, res.sourceIp, '00:00:00:00:00:00', res.targetIp);
    out.push(mk({
      timeMs: t, linkId: first.linkId!, linkLabel: linkLabelOf(first.linkId!), deviceId: first.deviceId,
      ifName: first.outIf || first.inIf || '', srcMac, dstMac: 'ff:ff:ff:ff:ff:ff', proto: 'ARP',
      info: `Who has ${res.targetIp}? Tell ${res.sourceIp}`,
      bytes: new Uint8Array([...ethHeader(srcMac, 'ff:ff:ff:ff:ff:ff', 0x0806), ...req]),
      layers: [
        frameLayer(new Uint8Array(42), t),
        ethLayer(srcMac, 'ff:ff:ff:ff:ff:ff', 0x0806),
        { name: 'Address Resolution Protocol (request)', fields: [['Opcode', 'request (1)'], ['Sender IP address', res.sourceIp], ['Target IP address', res.targetIp]] },
      ],
    }));
    t += 0.4;
    const rep = arpBytes(2, dstMac, res.targetIp, srcMac, res.sourceIp);
    out.push(mk({
      timeMs: t, linkId: first.linkId!, linkLabel: linkLabelOf(first.linkId!), deviceId: peerId,
      ifName: peerIf, srcMac: dstMac, dstMac: srcMac, proto: 'ARP',
      info: `${res.targetIp} is at ${dstMac}`,
      bytes: new Uint8Array([...ethHeader(dstMac, srcMac, 0x0806), ...rep]),
      layers: [
        frameLayer(new Uint8Array(42), t),
        ethLayer(dstMac, srcMac, 0x0806),
        { name: 'Address Resolution Protocol (reply)', fields: [['Opcode', 'reply (2)'], ['Sender IP address', res.targetIp], ['Sender MAC address', dstMac]] },
      ],
    }));
    t += 0.4;
    resolvedPairs.add(pairKey);
  }
  hops.forEach((h, i) => {
    const isReq = h.direction === 'forward';
    const link = topology.links.find((l) => l.id === h.linkId);
    const peerId = link ? (link.fromDeviceId === h.deviceId ? link.toDeviceId : link.fromDeviceId) : h.deviceId;
    const peerIf = link ? (link.fromDeviceId === h.deviceId ? link.toIf : link.fromIf) : (h.inIf || h.outIf || 'eth0');
    const srcMac = macFor(h.deviceId, (isReq ? h.outIf : h.inIf) || h.outIf || h.inIf || 'eth0');
    const dstMac = macFor(peerId, peerIf);
    const ttl = isReq ? res.reqTtl ?? 64 : res.ttl ?? 64;
    const icmp = icmpBytes(isReq ? 8 : 0, 0x0001, Math.floor(i / 2) + 1);
    const ip = ipv4Header(1, ttl, isReq ? res.sourceIp : res.targetIp, isReq ? res.targetIp : res.sourceIp, icmp.length);
    const bytes = new Uint8Array([...ethHeader(srcMac, dstMac, 0x0800), ...ip, ...icmp]);
    out.push(mk({
      timeMs: t, linkId: h.linkId!, linkLabel: linkLabelOf(h.linkId!), deviceId: h.deviceId,
      ifName: (isReq ? h.outIf : h.inIf) || h.outIf || h.inIf || '', srcMac, dstMac,
      srcIp: isReq ? res.sourceIp : res.targetIp, dstIp: isReq ? res.targetIp : res.sourceIp, ttl,
      proto: 'ICMP',
      info: isReq ? `Echo (ping) request  id=0x0001, seq=${Math.floor(i / 2) + 1}` : `Echo (ping) reply    id=0x0001, seq=${Math.floor(i / 2) + 1}`,
      bytes,
      layers: [
        frameLayer(bytes, t),
        ethLayer(srcMac, dstMac, 0x0800),
        ipLayer(isReq ? res.sourceIp : res.targetIp, isReq ? res.targetIp : res.sourceIp, ttl, 1),
        { name: 'Internet Control Message Protocol', fields: [['Type', isReq ? '8 (Echo request)' : '0 (Echo reply)'], ['Code', '0'], ['Identifier', '0x0001'], ['Sequence Number', String(Math.floor(i / 2) + 1)], ['Data', '32 bytes']] },
      ],
    }));
    t += res.rttMs / Math.max(1, hops.length) / 2;
  });
  return out;
};

/** Synthesise the DHCP DORA exchange on a STA's wireless association link. */
export const buildDhcpPackets = (
  staId: string,
  staName: string,
  apName: string,
  lease: { ip: string; mask: string; gateway?: string },
  serverIp: string,
  linkId: string,
  startMs: number,
): CapturedPacket[] => {
  const linkLabel = `${staName} ⇄ ${apName}（无线关联）`;
  const clientMac = macFor(staId, 'Wlan0');
  const serverMac = macFor(serverIp, 'dhcp');
  const xid = 0x1a2b3c4d;
  const names = ['Discover', 'Offer', 'Request', 'ACK'];
  const out: CapturedPacket[] = [];
  let t = startMs;
  names.forEach((name, i) => {
    const fromClient = i === 0 || i === 2;
    const srcMac = fromClient ? clientMac : serverMac;
    const dstMac = fromClient ? 'ff:ff:ff:ff:ff:ff' : clientMac;
    const srcIp = fromClient ? '0.0.0.0' : serverIp;
    const dstIp = fromClient ? '255.255.255.255' : lease.ip;
    const msgType = [1, 2, 3, 5][i]; // Discover/Offer/Request/ACK (4 = Decline)
    const yiaddr = i === 1 || i === 3 ? lease.ip : '0.0.0.0';
    const dhcp = dhcpBytes(fromClient ? 1 : 2, msgType, xid, yiaddr, clientMac);
    const udp = udpBytes(fromClient ? 68 : 67, fromClient ? 67 : 68, dhcp);
    const ip = ipv4Header(17, 64, srcIp, dstIp, udp.length);
    const bytes = new Uint8Array([...ethHeader(srcMac, dstMac, 0x0800), ...ip, ...udp]);
    out.push(mk({
      timeMs: t, linkId, linkLabel, deviceId: staId, ifName: 'Wlan0', srcMac, dstMac, srcIp, dstIp, ttl: 64,
      proto: 'DHCP',
      info: `DHCP ${name}    - Transaction ID 0x1a2b3c4d`,
      bytes,
      layers: [
        frameLayer(bytes, t),
        ethLayer(srcMac, dstMac, 0x0800),
        ipLayer(srcIp, dstIp, 64, 17),
        { name: 'User Datagram Protocol', fields: [['Source Port', fromClient ? '68' : '67'], ['Destination Port', fromClient ? '67' : '68'], ['Length', String(udp.length)]] },
        { name: 'Dynamic Host Configuration Protocol', fields: [['Message type', `${name} (${msgType})`], ['Transaction ID', '0x1a2b3c4d'], ['Your (client) IP address', yiaddr], ['Client MAC address', clientMac], ['Subnet Mask', i >= 1 ? lease.mask : ''], ['Router', i >= 1 ? lease.gateway || '' : '']] },
      ],
    }));
    t += 1.2;
  });
  return out;
};

/** Serialise captured packets into a genuine pcap file (Ethernet link type). */
export const writePcap = (packets: CapturedPacket[]): Uint8Array => {
  const header = 24 + packets.reduce((n, p) => n + 16 + p.bytes.length, 0);
  const buf = new Uint8Array(header);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, 0xa1b2c3d4, true);
  dv.setUint16(4, 2, true);
  dv.setUint16(6, 4, true);
  dv.setInt32(8, 0, true);
  dv.setUint32(12, 0, true);
  dv.setUint32(16, 65535, true);
  dv.setUint32(20, 1, true);
  let off = 24;
  const base = Date.now() / 1000;
  for (const p of packets) {
    const ts = base + p.timeMs / 1000;
    const sec = Math.floor(ts);
    const usec = Math.round((ts - sec) * 1e6);
    dv.setUint32(off, sec, true);
    dv.setUint32(off + 4, usec, true);
    dv.setUint32(off + 8, p.bytes.length, true);
    dv.setUint32(off + 12, p.bytes.length, true);
    buf.set(p.bytes, off + 16);
    off += 16 + p.bytes.length;
  }
  return buf;
};