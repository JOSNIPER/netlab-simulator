import { describe, expect, it } from 'vitest';
import { computeNetworkState, simulatePing } from './network';
import { createInitialSession, executeCliCommand } from './cli';
import { createDevice } from './vendor';
import { Topology, VendorMode } from './types';
import { LABS, SANDBOX_PRESETS } from '../data/labs';
import { buildPingPackets, buildDhcpPackets, writePcap } from './capture';

function runCommands(
  topology: Topology,
  deviceId: string,
  commands: string[],
  vendor: VendorMode
): Topology {
  let curTopo = topology;
  let session = createInitialSession();
  for (const cmd of commands) {
    const res = executeCliCommand(cmd, curTopo, deviceId, session, vendor);
    curTopo = res.topology;
    session = res.session;
  }
  return curTopo;
}

describe('NetLab simulation & CLI engine', () => {
  it('completes Lab 1 (Huawei VRP CLI) and brings link UP', () => {
    const lab1 = LABS[0];
    let topo = lab1.createTopology();

    // Initially ping fails because R1 GE0/0/0 is shutdown & unconfigured
    let state = computeNetworkState(topo);
    expect(lab1.checks[0].verify(topo, state)).toBe(false);

    topo = runCommands(
      topo,
      'r1',
      ['sys', 'int g0/0/0', 'ip add 192.168.1.1 24', 'undo sh', 'quit'],
      'huawei'
    );
    topo = runCommands(
      topo,
      'pc1',
      ['ipconfig 192.168.1.10 255.255.255.0 192.168.1.1'],
      'huawei'
    );

    state = computeNetworkState(topo);
    expect(lab1.checks.every((c) => c.verify(topo, state))).toBe(true);
  });

  it('completes Lab 2 (H3C Comware CLI) with VLAN isolation and Trunk forwarding', () => {
    const lab2 = LABS[1];
    let topo = lab2.createTopology();

    // Cross-vendor guard: Huawei syntax should fail with helpful error in H3C mode
    const errRes = executeCliCommand(
      'port trunk allow-pass vlan 10',
      topo,
      'sw1',
      { view: 'interface', currentIf: 'GE0/0/6', history: [] },
      'h3c'
    );
    expect(errRes.lines[0]).toContain('port trunk permit vlan');

    const swCommands = [
      'sys',
      'vlan 10',
      'quit',
      'vlan 20',
      'quit',
      'int g0/1',
      'port link-type access',
      'port access vlan 10',
      'int g0/2',
      'port link-type access',
      'port access vlan 20',
      'int g0/6',
      'port link-type trunk',
      'port trunk permit vlan 10 20',
    ];
    topo = runCommands(topo, 'sw1', swCommands, 'h3c');
    topo = runCommands(topo, 'sw2', swCommands, 'h3c');

    const state = computeNetworkState(topo);
    expect(lab2.checks.every((c) => c.verify(topo, state))).toBe(true);
  });

  it('completes Lab 3 (L3 Switch Vlanif inter-VLAN routing)', () => {
    const lab3 = LABS[2];
    let topo = lab3.createTopology();

    topo = runCommands(
      topo,
      'lsw1',
      [
        'sys',
        'vlan batch 10 20',
        'int g0/0/1',
        'port link-type access',
        'port default vlan 10',
        'int g0/0/2',
        'port link-type access',
        'port default vlan 20',
        'int vlanif 10',
        'ip add 192.168.10.1 24',
        'int vlanif 20',
        'ip add 192.168.20.1 24',
      ],
      'huawei'
    );

    const state = computeNetworkState(topo);
    expect(lab3.checks.every((c) => c.verify(topo, state))).toBe(true);
  });

  it('detects missing return route in Lab 4 and succeeds once fixed', () => {
    const lab4 = LABS[3];
    let topo = lab4.createTopology();
    let state = computeNetworkState(topo);

    const failPing = simulatePing(topo, state, 'pc1', '192.168.2.10');
    expect(failPing.success).toBe(false);
    expect(failPing.beginnerTip).toContain('回程');

    topo = runCommands(
      topo,
      'r2',
      ['sys', 'ip route-static 192.168.1.0 24 10.0.12.1'],
      'huawei'
    );
    state = computeNetworkState(topo);
    expect(lab4.checks.every((c) => c.verify(topo, state))).toBe(true);
  });

  it('fails over floating static route in Lab 5 when primary link shuts down', () => {
    const lab5 = LABS[4];
    let topo = lab5.createTopology();

    topo = runCommands(
      topo,
      'r1',
      [
        'sys',
        'ip route-static 192.168.2.0 24 10.0.12.2',
        'ip route-static 192.168.2.0 24 10.0.21.2 preference 80',
      ],
      'huawei'
    );
    topo = runCommands(
      topo,
      'r2',
      [
        'sys',
        'ip route-static 192.168.1.0 24 10.0.12.1',
        'ip route-static 192.168.1.0 24 10.0.21.1 preference 80',
      ],
      'huawei'
    );

    let state = computeNetworkState(topo);
    expect(lab5.checks.every((c) => c.verify(topo, state))).toBe(true);
    // Primary route active
    expect(
      state.routingTables['r1'].find((r) => r.active && r.destination === '192.168.2.0')
        ?.nextHop
    ).toBe('10.0.12.2');

    // Shutdown primary interface on R1 -> backup floating route takes over
    topo = runCommands(topo, 'r1', ['sys', 'int g0/0/1', 'shutdown'], 'huawei');
    state = computeNetworkState(topo);
    expect(
      state.routingTables['r1'].find((r) => r.active && r.destination === '192.168.2.0')
        ?.nextHop
    ).toBe('10.0.21.2');
    expect(simulatePing(topo, state, 'pc1', '192.168.2.10').success).toBe(true);
  });

  it('establishes OSPF Full adjacencies and learns routes in Lab 6', () => {
    const lab6 = LABS[5];
    let topo = lab6.createTopology();

    topo = runCommands(
      topo,
      'r3',
      [
        'sys',
        'ospf 1 router-id 3.3.3.3',
        'area 0',
        'network 10.0.13.0 0.0.0.3',
        'network 10.0.23.0 0.0.0.3',
        'network 192.168.3.0 0.0.0.255',
      ],
      'h3c'
    );

    const state = computeNetworkState(topo);
    expect(lab6.checks.every((c) => c.verify(topo, state))).toBe(true);
  });

  it('supports Router-on-a-Stick subinterfaces in H3C mode', () => {
    const roas = SANDBOX_PRESETS[1];
    let topo = roas.createTopology();

    topo = runCommands(
      topo,
      'sw1',
      [
        'sys',
        'vlan 10',
        'quit',
        'vlan 20',
        'quit',
        'int g0/1',
        'port link-type access',
        'port access vlan 10',
        'int g0/2',
        'port link-type access',
        'port access vlan 20',
        'int g0/6',
        'port link-type trunk',
        'port trunk permit vlan 10 20',
      ],
      'h3c'
    );

    topo = runCommands(
      topo,
      'r1',
      [
        'sys',
        'int g0/0.10',
        'vlan-type dot1q vid 10',
        'ip add 192.168.10.1 24',
        'int g0/0.20',
        'vlan-type dot1q vid 20',
        'ip add 192.168.20.1 24',
      ],
      'h3c'
    );

    const state = computeNetworkState(topo);
    expect(simulatePing(topo, state, 'pc1', '192.168.20.10').success).toBe(true);
  });

  it('brings a Fit AP online via AC and serves DHCP to an associated STA', () => {
    let topo: Topology = { devices: {}, links: [] };
    const add = (id: string, type: Parameters<typeof createDevice>[1], model: string, x: number, y: number) => {
      topo.devices[id] = createDevice(id, type, id, x, y, model);
      topo.devices[id].running = true;
    };
    add('ac', 'ac', 'WX3024H', 100, 100);
    add('ap', 'ap', 'WA4320', 300, 100);
    add('sta', 'sta', 'Phone', 300, 320);
    topo.links.push({ id: 'l1', fromDeviceId: 'ac', fromIf: 'GE0/0/1', toDeviceId: 'ap', toIf: 'GE0/0/0' });

    // Before AC registration the AP stays offline
    expect(computeNetworkState(topo).apOnline['ap'].online).toBe(false);

    topo = runCommands(topo, 'ac', [
      'system-view',
      'interface Vlan-interface 1',
      'ip address 192.168.10.1 24',
      'quit',
      'dhcp enable',
      'dhcp server ip-pool p1',
      'network 192.168.10.0 mask 24',
      'gateway-list 192.168.10.1',
      'quit',
      'wlan service-template 1',
      'ssid NetLab-WLAN',
      'service-template enable',
      'quit',
      'wlan ap ap1 model WA4320',
      `serial-id ${topo.devices['ap'].serialId}`,
      'radio 1',
      'radio enable',
      'service-template 1',
    ], 'h3c');
    topo = runCommands(topo, 'sta', ['ssid NetLab-WLAN', 'ipconfig dhcp'], 'h3c');

    const state = computeNetworkState(topo);
    expect(state.apOnline['ap'].online).toBe(true);
    expect(state.radioUp['ap'][1].ssid).toBe('NetLab-WLAN');
    expect(state.wireless['sta']?.apId).toBe('ap');
    expect(state.dhcpLeases['sta']?.ip).toBe('192.168.10.10');
    expect(simulatePing(topo, state, 'sta', '192.168.10.1').success).toBe(true);

    // Fit AP refuses local configuration
    const apRes = executeCliCommand('system-view', topo, 'ap', createInitialSession(), 'h3c');
    expect(apRes.lines[0]).toContain('Fit AP');
  });

  it('blocks inter-zone firewall traffic by default and passes it once a policy permits', () => {
    let topo: Topology = { devices: {}, links: [] };
    const add = (id: string, type: Parameters<typeof createDevice>[1], model: string, x: number, y: number) => {
      topo.devices[id] = createDevice(id, type, id, x, y, model);
      topo.devices[id].running = true;
    };
    add('fw', 'firewall', 'F1060', 300, 100);
    add('r', 'router', 'MSR36-20', 500, 100);
    add('pc', 'pc', 'PC', 300, 300);
    topo.links.push({ id: 'l1', fromDeviceId: 'fw', fromIf: 'GE0/0/0', toDeviceId: 'pc', toIf: 'Eth0' });
    topo.links.push({ id: 'l2', fromDeviceId: 'fw', fromIf: 'GE0/0/1', toDeviceId: 'r', toIf: 'GE0/0/0' });
    topo = runCommands(topo, 'pc', ['ipconfig 192.168.20.10 24 192.168.20.1'], 'h3c');
    topo = runCommands(topo, 'fw', [
      'system-view',
      'interface GE0/0/0', 'ip address 192.168.20.1 24', 'quit',
      'interface GE0/0/1', 'ip address 10.0.0.1 24', 'quit',
      'security-zone name Trust', 'import interface GE0/0/0', 'quit',
      'security-zone name Untrust', 'import interface GE0/0/1', 'quit',
    ], 'h3c');
    topo = runCommands(topo, 'r', [
      'system-view',
      'interface GE0/0/0', 'ip address 10.0.0.2 24', 'quit',
      'ip route-static 192.168.20.0 24 10.0.0.1',
    ], 'h3c');

    let state = computeNetworkState(topo);
    const denied = simulatePing(topo, state, 'pc', '10.0.0.2');
    expect(denied.success).toBe(false);
    expect(denied.beginnerTip).toContain('默认拒绝');

    topo = runCommands(topo, 'fw', [
      'system-view',
      'security-policy ip',
      'rule name t2u',
      'source-zone Trust',
      'destination-zone Untrust',
      'action pass',
    ], 'h3c');
    state = computeNetworkState(topo);
    expect(simulatePing(topo, state, 'pc', '10.0.0.2').success).toBe(true);
  });

  it('synthesises capture packets and a valid pcap binary', () => {
    const r1 = createDevice('r1', 'router', 'R1', 100, 100);
    const r2 = createDevice('r2', 'router', 'R2', 300, 100);
    r1.interfaces['GE0/0/0'] = { ...r1.interfaces['GE0/0/0'], ip: '10.0.0.1', mask: '255.255.255.0', adminUp: true };
    r2.interfaces['GE0/0/0'] = { ...r2.interfaces['GE0/0/0'], ip: '10.0.0.2', mask: '255.255.255.0', adminUp: true };
    const topo: Topology = {
      devices: { r1, r2 },
      links: [{ id: 'l1', fromDeviceId: 'r1', fromIf: 'GE0/0/0', toDeviceId: 'r2', toIf: 'GE0/0/0' }],
    };
    const state = computeNetworkState(topo);
    const res = simulatePing(topo, state, 'r1', '10.0.0.2');
    expect(res.success).toBe(true);
    const pk = buildPingPackets(res, topo, () => 'R1 ↔ R2', 0);
    expect(pk.length).toBeGreaterThanOrEqual(2);
    expect(pk.some((p) => p.proto === 'ICMP' && p.info.includes('request'))).toBe(true);
    expect(pk.some((p) => p.proto === 'ICMP' && p.info.includes('reply'))).toBe(true);
    expect(pk.every((p) => p.srcMac !== p.dstMac)).toBe(true);
    expect(pk.some((p) => p.proto === 'ARP')).toBe(true);
    const buf = writePcap(pk);
    expect(Array.from(buf.slice(0, 4))).toEqual([0xd4, 0xc3, 0xb2, 0xa1]);
    expect(buf.length).toBe(24 + pk.reduce((n, p) => n + 16 + p.bytes.length, 0));
    const dhcp = buildDhcpPackets('sta1', 'STA1', 'AP1', { ip: '10.0.0.10', mask: '255.255.255.0', gateway: '10.0.0.1' }, '10.0.0.1', 'wlan-sta1', 0);
    expect(dhcp.map((p) => p.info.split(' ')[1])).toEqual(['Discover', 'Offer', 'Request', 'ACK']);
  });
});
