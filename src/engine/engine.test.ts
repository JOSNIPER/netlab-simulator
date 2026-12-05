import { describe, expect, it } from 'vitest';
import { computeNetworkState, simulatePing } from './network';
import { createInitialSession, executeCliCommand } from './cli';
import { createDevice } from './vendor';
import { Topology, VendorMode } from './types';
import { BASIC_LABS, LABS, LAB_PACKS, RS_PLUS_LABS, SANDBOX_PRESETS, SECURITY_LABS } from '../data/labs';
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

  it('creates a second VLAN while staying in VLAN view (H3C style)', () => {
    let topo = LABS[1].createTopology();
    let session = createInitialSession();
    for (const cmd of ['sys', 'vlan 10', 'vlan 20']) {
      const res = executeCliCommand(cmd, topo, 'sw1', session, 'h3c');
      topo = res.topology;
      session = res.session;
    }
    expect(session.view).toBe('vlan');
    expect(session.currentVlanId).toBe(20);
    expect(topo.devices['sw1'].vlans[10]).toBeTruthy();
    expect(topo.devices['sw1'].vlans[20]).toBeTruthy();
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

  it('sandbox roas preset is ping-ready out of the box', () => {
    const topo = SANDBOX_PRESETS[1].createTopology();
    const state = computeNetworkState(topo);
    expect(simulatePing(topo, state, 'pc1', '192.168.10.1').success).toBe(true);
    expect(simulatePing(topo, state, 'pc2', '192.168.20.1').success).toBe(true);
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

  it('completes H3CNE-RS+ (13 labs) and H3CNE-Security (5 labs) course packs', () => {
    expect(LAB_PACKS).toHaveLength(3);
    expect(BASIC_LABS).toHaveLength(6);
    expect(RS_PLUS_LABS).toHaveLength(13);
    expect(SECURITY_LABS).toHaveLength(5);

    // rs-1: IP / Telnet / FTP
    let t1 = RS_PLUS_LABS[0].createTopology();
    t1 = runCommands(t1, 'r1', ['sys', 'int g0/0', 'ip add 1.1.1.1 24'], 'h3c');
    t1 = runCommands(
      t1,
      'r2',
      [
        'sys',
        'int g0/0',
        'ip add 1.1.1.2 24',
        'quit',
        'telnet server enable',
        'ftp server enable',
        'local-user wangdaye class manage',
        'password simple 123456',
        'service-type telnet ftp',
      ],
      'h3c'
    );
    expect(RS_PLUS_LABS[0].checks.every((c) => c.verify(t1, computeNetworkState(t1)))).toBe(true);

    // rs-4: Port isolate
    let t4 = RS_PLUS_LABS[3].createTopology();
    t4 = runCommands(
      t4,
      'sw1',
      ['sys', 'port-isolate group 1', 'int g1/0/1', 'port-isolate enable group 1', 'int g1/0/2', 'port-isolate enable group 1'],
      'h3c'
    );
    expect(RS_PLUS_LABS[3].checks.every((c) => c.verify(t4, computeNetworkState(t4)))).toBe(true);

    // rs-6: Wired PC DHCP + forbidden-ip
    let t6 = RS_PLUS_LABS[5].createTopology();
    t6 = runCommands(
      t6,
      'r1',
      [
        'sys',
        'dhcp enable',
        'dhcp server ip-pool 1',
        'network 192.168.1.0 mask 255.255.255.0',
        'gateway-list 192.168.1.254',
        'quit',
        'dhcp server forbidden-ip 192.168.1.10 192.168.1.20',
      ],
      'h3c'
    );
    t6 = runCommands(t6, 'pc3', ['ipconfig dhcp'], 'h3c');
    t6 = runCommands(t6, 'pc4', ['ipconfig dhcp'], 'h3c');
    const s6 = computeNetworkState(t6);
    expect(s6.dhcpLeases['pc3']?.ip).toBe('192.168.1.21');
    expect(RS_PLUS_LABS[5].checks.every((c) => c.verify(t6, s6))).toBe(true);

    // rs-10: RIP v2
    let t10 = RS_PLUS_LABS[9].createTopology();
    t10 = runCommands(
      t10,
      'r3',
      ['sys', 'rip 1', 'version 2', 'undo summary', 'network 192.168.2.0', 'network 172.16.0.0', 'silent-interface g0/1'],
      'h3c'
    );
    expect(RS_PLUS_LABS[9].checks.every((c) => c.verify(t10, computeNetworkState(t10)))).toBe(true);

    // rs-12: ACL packet-filter
    let t12 = RS_PLUS_LABS[11].createTopology();
    t12 = runCommands(
      t12,
      'r1',
      ['sys', 'acl basic 2000', 'rule deny source 192.168.1.1 0', 'rule permit source any', 'quit', 'int g0/0', 'packet-filter 2000 inbound'],
      'h3c'
    );
    expect(RS_PLUS_LABS[11].checks.every((c) => c.verify(t12, computeNetworkState(t12)))).toBe(true);

    // sec-2: L3 Firewall
    let sec2 = SECURITY_LABS[1].createTopology();
    sec2 = runCommands(
      sec2,
      'fw',
      [
        'sys',
        'security-zone name Trust',
        'import interface GE0/0/0',
        'quit',
        'security-zone name Untrust',
        'import interface GE0/0/2',
        'quit',
        'ip route-static 192.168.101.0 24 10.1.1.2',
        'security-policy ip',
        'rule name Permit_Trust_Untrust',
        'source-zone Trust',
        'destination-zone Untrust',
        'action pass',
      ],
      'h3c'
    );
    expect(SECURITY_LABS[1].checks.every((c) => c.verify(sec2, computeNetworkState(sec2)))).toBe(true);

    // sec-4: Trust / DMZ / Untrust
    let sec4 = SECURITY_LABS[3].createTopology();
    sec4 = runCommands(
      sec4,
      'fw',
      [
        'sys',
        'security-zone name Trust',
        'import interface GE0/0/0',
        'quit',
        'security-zone name DMZ',
        'import interface GE0/0/3',
        'quit',
        'security-zone name Untrust',
        'import interface GE0/0/2',
        'quit',
        'security-policy ip',
        'rule name Trust_DMZ',
        'source-zone Trust',
        'destination-zone DMZ',
        'action pass',
      ],
      'h3c'
    );
    expect(SECURITY_LABS[3].checks.every((c) => c.verify(sec4, computeNetworkState(sec4)))).toBe(true);

    // sec-5: Firewall NAT
    let sec5 = SECURITY_LABS[4].createTopology();
    sec5 = runCommands(
      sec5,
      'fw',
      [
        'sys',
        'security-policy ip',
        'rule name Trust_Untrust',
        'source-zone Trust',
        'destination-zone Untrust',
        'action pass',
        'quit',
        'quit',
        'acl basic 2000',
        'rule permit source 192.168.101.0 0.0.0.255',
        'quit',
        'int g0/2',
        'nat outbound 2000',
      ],
      'h3c'
    );
    expect(SECURITY_LABS[4].checks.every((c) => c.verify(sec5, computeNetworkState(sec5)))).toBe(true);
  });
});

describe('H3C command batches (dengfm alignment)', () => {
  function chainTopo(): Topology {
    const devices: Topology['devices'] = {
      pc1: createDevice('pc1', 'pc', 'PC1', 0, 0),
      r1: createDevice('r1', 'router', 'R1', 100, 0, 'MSR36-20'),
      r2: createDevice('r2', 'router', 'R2', 200, 0, 'MSR36-20'),
      pc2: createDevice('pc2', 'pc', 'PC2', 300, 0),
    };
    const links: Topology['links'] = [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/0', toDeviceId: 'r2', toIf: 'GE0/0/0' },
      { id: 'l3', fromDeviceId: 'r2', fromIf: 'GE0/0/1', toDeviceId: 'pc2', toIf: 'Eth0' },
    ];
    let topo: Topology = { devices, links };
    topo = runCommands(topo, 'pc1', ['ipconfig 192.168.1.1 255.255.255.0 192.168.1.254'], 'h3c');
    topo = runCommands(topo, 'pc2', ['ipconfig 192.168.2.1 255.255.255.0 192.168.2.254'], 'h3c');
    topo = runCommands(topo, 'r1', ['sys', 'int g0/0/1', 'ip address 192.168.1.254 24', 'int g0/0/0', 'ip address 10.0.12.1 24'], 'h3c');
    topo = runCommands(topo, 'r2', ['sys', 'int g0/0/1', 'ip address 192.168.2.254 24', 'int g0/0/0', 'ip address 10.0.12.2 24'], 'h3c');
    return topo;
  }

  it('RIP v2 propagates routes between routers', () => {
    let topo = chainTopo();
    topo = runCommands(topo, 'r1', ['sys', 'rip 1', 'version 2', 'undo summary', 'network 10.0.0.0', 'network 192.168.1.0'], 'h3c');
    topo = runCommands(topo, 'r2', ['sys', 'rip 1', 'version 2', 'undo summary', 'network 10.0.0.0', 'network 192.168.2.0'], 'h3c');
    const state = computeNetworkState(topo);
    const r1rip = state.routingTables['r1'].find((r) => r.protocol === 'RIP' && r.destination === '192.168.2.0');
    expect(r1rip).toBeTruthy();
    expect(r1rip!.nextHop).toBe('10.0.12.2');
    const ping = simulatePing(topo, state, 'pc1', '192.168.2.1');
    expect(ping.success).toBe(true);
  });

  it('packet-filter outbound denies matching traffic and permits others', () => {
    let topo = chainTopo();
    topo = runCommands(topo, 'r1', ['sys', 'ip route-static 192.168.2.0 24 10.0.12.2'], 'h3c');
    topo = runCommands(topo, 'r2', ['sys', 'ip route-static 192.168.1.0 24 10.0.12.1'], 'h3c');
    let state = computeNetworkState(topo);
    expect(simulatePing(topo, state, 'pc1', '192.168.2.1').success).toBe(true);

    topo = runCommands(topo, 'r1', ['sys', 'acl basic 2000', 'rule deny source 192.168.1.0 0.0.0.255', 'quit', 'int g0/0/0', 'packet-filter 2000 outbound'], 'h3c');
    state = computeNetworkState(topo);
    const blocked = simulatePing(topo, state, 'pc1', '192.168.2.1');
    expect(blocked.success).toBe(false);
    expect(blocked.summaryReason).toContain('ACL 2000');
  });

  it('advanced ACL tcp rule blocks telnet but not icmp ping', () => {
    let topo = chainTopo();
    topo = runCommands(topo, 'r1', ['sys', 'ip route-static 192.168.2.0 24 10.0.12.2'], 'h3c');
    topo = runCommands(topo, 'r2', ['sys', 'ip route-static 192.168.1.0 24 10.0.12.1', 'telnet server enable', 'local-user admin class manage', 'password simple 123456', 'service-type telnet', 'authorization-attribute user-role level-15', 'quit', 'user-interface vty 0 4', 'authentication-mode scheme'], 'h3c');
    let state = computeNetworkState(topo);
    // telnet 先通
    const ok = executeCliCommand('telnet 192.168.2.254', topo, 'pc1', createInitialSession(), 'h3c');
    expect(ok.lines.join('\n')).toContain('Connected');

    // 高级 ACL：只挡 tcp 23，不影响 ping
    topo = runCommands(topo, 'r1', ['sys', 'acl advanced 3000', 'rule deny tcp source 192.168.1.1 0 destination 192.168.2.254 0 destination-port eq 23', 'quit', 'int g0/0/0', 'packet-filter 3000 outbound'], 'h3c');
    state = computeNetworkState(topo);
    expect(simulatePing(topo, state, 'pc1', '192.168.2.254').success).toBe(true);
    const blocked = executeCliCommand('telnet 192.168.2.254', topo, 'pc1', createInitialSession(), 'h3c');
    expect(blocked.lines.join('\n')).toContain('Connection failed');
  });

  it('HCL slot-style interface names (g1/0/x) resolve to GE0/0/x', () => {
    let topo: Topology = {
      devices: { sw1: createDevice('sw1', 'l2-switch', 'SW1', 0, 0, 'S5820') },
      links: [],
    };
    topo = runCommands(topo, 'sw1', ['sys', 'vlan 10', 'port g1/0/1', 'vlan 20', 'port g1/0/2', 'quit', 'interface g1/0/3', 'port link-type trunk', 'port trunk permit vlan 10 20'], 'h3c');
    const sw = topo.devices['sw1'];
    expect(sw.interfaces['GE0/0/1'].pvid).toBe(10);
    expect(sw.interfaces['GE0/0/2'].pvid).toBe(20);
    expect(sw.interfaces['GE0/0/3'].linkMode).toBe('trunk');
    expect(sw.interfaces['GE0/0/3'].allowedVlans).toEqual(expect.arrayContaining([10, 20]));
  });

  it('nat address-group pool NAT stores config and nat server mapping', () => {
    let topo: Topology = {
      devices: { r1: createDevice('r1', 'router', 'R1', 0, 0, 'MSR36-20') },
      links: [],
    };
    topo = runCommands(topo, 'r1', [
      'sys', 'acl basic 2000', 'rule permit source 192.168.1.0 0.0.0.255', 'quit',
      'nat address-group 1', 'address 100.1.1.1 100.1.1.1', 'quit',
      'int g0/0/1', 'nat outbound 2000 address-group 1',
      'nat server protocol tcp global current-interface 20 21 inside 192.168.1.10 20 21',
    ], 'h3c');
    const r1 = topo.devices['r1'];
    expect(r1.natAddressGroups?.[1]).toEqual({ id: 1, start: '100.1.1.1', end: '100.1.1.1' });
    expect(r1.interfaces['GE0/0/1'].natOutboundGroup).toBe(1);
    expect(r1.interfaces['GE0/0/1'].natServers?.[0]).toMatchObject({ protocol: 'tcp', globalPort: 20, globalPortEnd: 21, insideIp: '192.168.1.10', insidePort: 20, insidePortEnd: 21 });
  });

  it('address-group NAT translates source to pool address on forward path', () => {
    let topo = chainTopo();
    topo = runCommands(topo, 'r1', ['sys', 'ip route-static 192.168.2.0 24 10.0.12.2'], 'h3c');
    topo = runCommands(topo, 'r2', ['sys', 'ip route-static 192.168.1.0 24 10.0.12.1'], 'h3c');
    topo = runCommands(topo, 'r1', [
      'sys', 'acl basic 2000', 'rule permit source 192.168.1.0 0.0.0.255', 'quit',
      'nat address-group 1', 'address 100.1.1.1 100.1.1.1', 'quit',
      'int g0/0/0', 'nat outbound 2000 address-group 1',
    ], 'h3c');
    const state = computeNetworkState(topo);
    const ping = simulatePing(topo, state, 'pc1', '192.168.2.1');
    const natHop = ping.hops.find((h) => h.action === 'nat');
    expect(natHop).toBeTruthy();
    expect(natHop!.detail).toContain('address-group 1');
    expect(natHop!.detail).toContain('-> 100.1.1.1');
  });
});
