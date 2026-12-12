import { describe, expect, it } from 'vitest';
import { createInitialSession, executeCliCommand } from './cli';
import { computeNetworkState, simulatePing } from './network';
import { buildDhcpPackets, writePcap } from './capture';
import { isValidTopology } from './validate';
import { LABS } from '../data/labs';
import type { Topology } from './types';

function run(topo: Topology, id: string, cmds: string[]) {
  let t = topo; let s = createInitialSession(); const out: string[] = [];
  for (const c of cmds) {
    const r = executeCliCommand(c, t, id, s, 'h3c');
    t = r.topology; s = r.session; out.push(r.lines.join('\n'));
  }
  return { topo: t, out };
}

describe('review fixes', () => {
  it('rejects port access vlan before VLAN exists, accepts after', () => {
    const topo = LABS[1].createTopology();
    const bad = run(topo, 'sw1', ['sys', 'int g0/1', 'port link-type access', 'port access vlan 10']);
    expect(bad.out[3]).toContain('不存在');
    const good = run(topo, 'sw1', ['sys', 'vlan 10', 'quit', 'int g0/1', 'port link-type access', 'port access vlan 10']);
    expect(good.out[5]).not.toContain('Error');
    expect(good.topo.devices['sw1'].interfaces['GE0/0/1'].pvid).toBe(10);
  });

  it('permit vlan all covers VLAN 200', () => {
    const topo = LABS[1].createTopology();
    const r = run(topo, 'sw1', ['sys', 'int g0/6', 'port link-type trunk', 'port trunk permit vlan all']);
    expect(r.topo.devices['sw1'].interfaces['GE0/0/6'].allowedVlans).toContain(200);
  });

  it('validates ip address, ospf pid, acl number', () => {
    const topo = LABS[0].createTopology();
    const r = run(topo, 'r1', ['sys', 'int g0/0/0', 'ip address 192.168.1.0 24', 'ip address 224.0.0.1 24', 'ip address 10.0.0.1 32']);
    expect(r.out[2]).toContain('网络地址');
    expect(r.out[3]).toContain('单播');
    expect(r.out[4]).toContain('1-31');
    const o = run(topo, 'r1', ['sys', 'ospf abc', 'ospf 99999', 'acl basic 3000', 'acl 100']);
    expect(o.out[1]).toContain('Error');
    expect(o.out[2]).toContain('Error');
    expect(o.out[3]).toContain('Error');
    expect(o.out[4]).toContain('Error');
  });

  it('ping loopback works with no IP configured', () => {
    const topo = LABS[1].createTopology();
    const state = computeNetworkState(topo);
    const res = simulatePing(topo, state, 'pc1', '127.0.0.1');
    expect(res.success).toBe(true);
  });

  it('DHCP ACK is message type 5 and pcap timestamps are monotonic', () => {
    const pk = buildDhcpPackets('sta1', 'STA1', 'AP1', { ip: '10.0.0.10', mask: '255.255.255.0', gateway: '10.0.0.1' }, '10.0.0.1', 'wlan-sta1', 0);
    const ack = pk[3];
    const dhcpLayer = ack.layers.find((l) => l.name.includes('Dynamic'));
    expect(dhcpLayer?.fields[0][1]).toBe('ACK (5)');
    const pcap = writePcap(pk);
    const dv = new DataView(pcap.buffer, pcap.byteOffset, pcap.byteLength);
    let off = 24; let prev = -1;
    for (const p of pk) {
      const ts = dv.getUint32(off, true) + dv.getUint32(off + 4, true) / 1e6;
      expect(ts).toBeGreaterThanOrEqual(prev);
      prev = ts; off += 16 + p.bytes.length;
    }
  });

  it('topology guard rejects corrupt data', () => {
    expect(isValidTopology({ devices: { x: null }, links: [{}] })).toBe(false);
    expect(isValidTopology(LABS[0].createTopology())).toBe(true);
    expect(isValidTopology(null)).toBe(false);
  });
});
