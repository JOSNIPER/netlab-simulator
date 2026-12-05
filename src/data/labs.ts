import { ComputedNetworkState, Topology, VendorMode } from '../engine/types';
import { createDevice } from '../engine/vendor';
import { simulatePing } from '../engine/network';
import { createInitialSession, executeCliCommand } from '../engine/cli';
import { RS_PLUS_LABS, SECURITY_LABS } from './dengfmLabs';

function runCommands(topology: Topology, deviceId: string, commands: string[], vendor: VendorMode): Topology {
  let curTopo = topology;
  let session = createInitialSession();
  for (const cmd of commands) {
    const res = executeCliCommand(cmd, curTopo, deviceId, session, vendor);
    curTopo = res.topology;
    session = res.session;
  }
  return curTopo;
}

export interface LabCheck {
  id: string;
  label: string;
  verify: (topology: Topology, state: ComputedNetworkState) => boolean;
}

export interface LabHintStep {
  title: string;
  huawei: string[];
  h3c: string[];
}

export type LabPackId = 'basic' | 'rs' | 'sec' | 'dengfm';

export interface LabDefinition {
  id: string;
  packId?: LabPackId;
  number: number;
  title: string;
  difficulty: '入门' | '基础' | '进阶';
  summary: string;
  scenario: string;
  createTopology: () => Topology;
  checks: LabCheck[];
  hints: LabHintStep[];
}

export interface LabPack {
  id: LabPackId;
  title: string;
  subtitle: string;
  labs: LabDefinition[];
}

function buildLab1Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 150, 190);
  const r1 = createDevice('r1', 'router', 'R1', 420, 190);
  // Start with R1 GE0/0/0 admin down so beginner learns `undo shutdown`
  r1.interfaces['GE0/0/0'].adminUp = false;

  return {
    devices: { pc1, r1 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
    ],
  };
}

function buildLab2Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 100, 110);
  pc1.pcConfig = { ip: '192.168.10.1', mask: '255.255.255.0', gateway: '' };

  const pc2 = createDevice('pc2', 'pc', 'PC2', 100, 290);
  pc2.pcConfig = { ip: '192.168.20.1', mask: '255.255.255.0', gateway: '' };

  const sw1 = createDevice('sw1', 'l2-switch', 'SW1', 260, 200);
  const sw2 = createDevice('sw2', 'l2-switch', 'SW2', 450, 200);

  const pc3 = createDevice('pc3', 'pc', 'PC3', 610, 110);
  pc3.pcConfig = { ip: '192.168.10.2', mask: '255.255.255.0', gateway: '' };

  const pc4 = createDevice('pc4', 'pc', 'PC4', 610, 290);
  pc4.pcConfig = { ip: '192.168.20.2', mask: '255.255.255.0', gateway: '' };

  return {
    devices: { pc1, pc2, sw1, sw2, pc3, pc4 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'pc2', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/2' },
      { id: 'l3', fromDeviceId: 'sw1', fromIf: 'GE0/0/6', toDeviceId: 'sw2', toIf: 'GE0/0/6' },
      { id: 'l4', fromDeviceId: 'sw2', fromIf: 'GE0/0/1', toDeviceId: 'pc3', toIf: 'Eth0' },
      { id: 'l5', fromDeviceId: 'sw2', fromIf: 'GE0/0/2', toDeviceId: 'pc4', toIf: 'Eth0' },
    ],
  };
}

function buildLab3Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 150, 120);
  pc1.pcConfig = { ip: '192.168.10.10', mask: '255.255.255.0', gateway: '192.168.10.1' };

  const pc2 = createDevice('pc2', 'pc', 'PC2', 150, 280);
  pc2.pcConfig = { ip: '192.168.20.10', mask: '255.255.255.0', gateway: '192.168.20.1' };

  const lsw1 = createDevice('lsw1', 'l3-switch', 'LSW1', 420, 200);

  return {
    devices: { pc1, pc2, lsw1 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'lsw1', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'pc2', fromIf: 'Eth0', toDeviceId: 'lsw1', toIf: 'GE0/0/2' },
    ],
  };
}

function buildLab4Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 90, 200);
  pc1.pcConfig = { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' };

  const r1 = createDevice('r1', 'router', 'R1', 260, 200);
  r1.interfaces['GE0/0/0'].ip = '192.168.1.1';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '10.0.12.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.252';
  r1.staticRoutes.push({
    destination: '192.168.2.0',
    mask: '255.255.255.0',
    nextHop: '10.0.12.2',
    preference: 60,
  });

  const r2 = createDevice('r2', 'router', 'R2', 450, 200);
  r2.interfaces['GE0/0/0'].ip = '10.0.12.2';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.252';
  r2.interfaces['GE0/0/1'].ip = '192.168.2.1';
  r2.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const pc2 = createDevice('pc2', 'pc', 'PC2', 620, 200);
  pc2.pcConfig = { ip: '192.168.2.10', mask: '255.255.255.0', gateway: '192.168.2.1' };

  return {
    devices: { pc1, r1, r2, pc2 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/0' },
      { id: 'l3', fromDeviceId: 'r2', fromIf: 'GE0/0/1', toDeviceId: 'pc2', toIf: 'Eth0' },
    ],
  };
}

function buildLab5Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 90, 200);
  pc1.pcConfig = { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' };

  const r1 = createDevice('r1', 'router', 'R1', 250, 200);
  r1.interfaces['GE0/0/0'].ip = '192.168.1.1';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '10.0.12.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.252';
  r1.interfaces['GE0/0/2'].ip = '10.0.21.1';
  r1.interfaces['GE0/0/2'].mask = '255.255.255.252';

  const r2 = createDevice('r2', 'router', 'R2', 460, 200);
  r2.interfaces['GE0/0/0'].ip = '192.168.2.1';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r2.interfaces['GE0/0/1'].ip = '10.0.12.2';
  r2.interfaces['GE0/0/1'].mask = '255.255.255.252';
  r2.interfaces['GE0/0/2'].ip = '10.0.21.2';
  r2.interfaces['GE0/0/2'].mask = '255.255.255.252';

  const pc2 = createDevice('pc2', 'pc', 'PC2', 620, 200);
  pc2.pcConfig = { ip: '192.168.2.10', mask: '255.255.255.0', gateway: '192.168.2.1' };

  return {
    devices: { pc1, r1, r2, pc2 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/1' },
      { id: 'l3', fromDeviceId: 'r1', fromIf: 'GE0/0/2', toDeviceId: 'r2', toIf: 'GE0/0/2' },
      { id: 'l4', fromDeviceId: 'r2', fromIf: 'GE0/0/0', toDeviceId: 'pc2', toIf: 'Eth0' },
    ],
  };
}

function buildLab6Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 100, 120);
  pc1.pcConfig = { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' };

  const r1 = createDevice('r1', 'router', 'R1', 240, 120);
  r1.interfaces['GE0/0/0'].ip = '192.168.1.1';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '10.0.12.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.252';
  r1.interfaces['GE0/0/2'].ip = '10.0.13.1';
  r1.interfaces['GE0/0/2'].mask = '255.255.255.252';
  r1.ospf = {
    processId: 1,
    routerId: '1.1.1.1',
    networks: [
      { network: '192.168.1.0', wildcard: '0.0.0.255', area: '0.0.0.0' },
      { network: '10.0.12.0', wildcard: '0.0.0.3', area: '0.0.0.0' },
      { network: '10.0.13.0', wildcard: '0.0.0.3', area: '0.0.0.0' },
    ],
  };

  const r2 = createDevice('r2', 'router', 'R2', 380, 290);
  r2.interfaces['GE0/0/0'].ip = '10.0.12.2';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.252';
  r2.interfaces['GE0/0/1'].ip = '10.0.23.1';
  r2.interfaces['GE0/0/1'].mask = '255.255.255.252';
  r2.ospf = {
    processId: 1,
    routerId: '2.2.2.2',
    networks: [
      { network: '10.0.12.0', wildcard: '0.0.0.3', area: '0.0.0.0' },
      { network: '10.0.23.0', wildcard: '0.0.0.3', area: '0.0.0.0' },
    ],
  };

  const r3 = createDevice('r3', 'router', 'R3', 510, 120);
  r3.interfaces['GE0/0/0'].ip = '10.0.13.2';
  r3.interfaces['GE0/0/0'].mask = '255.255.255.252';
  r3.interfaces['GE0/0/1'].ip = '10.0.23.2';
  r3.interfaces['GE0/0/1'].mask = '255.255.255.252';
  r3.interfaces['GE0/0/2'].ip = '192.168.3.1';
  r3.interfaces['GE0/0/2'].mask = '255.255.255.0';

  const pc2 = createDevice('pc2', 'pc', 'PC2', 640, 120);
  pc2.pcConfig = { ip: '192.168.3.10', mask: '255.255.255.0', gateway: '192.168.3.1' };

  return {
    devices: { pc1, r1, r2, r3, pc2 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/0' },
      { id: 'l3', fromDeviceId: 'r1', fromIf: 'GE0/0/2', toDeviceId: 'r3', toIf: 'GE0/0/0' },
      { id: 'l4', fromDeviceId: 'r2', fromIf: 'GE0/0/1', toDeviceId: 'r3', toIf: 'GE0/0/1' },
      { id: 'l5', fromDeviceId: 'r3', fromIf: 'GE0/0/2', toDeviceId: 'pc2', toIf: 'Eth0' },
    ],
  };
}

export const BASIC_LABS: LabDefinition[] = [
  {
    id: 'lab-1',
    number: 1,
    title: '初识命令行与直连互通',
    difficulty: '入门',
    summary: '熟悉用户视图、系统视图、接口视图切换，开启关闭状态的端口并配通 IP。',
    scenario:
      '新入网的路由器 R1 接口目前处于关闭状态。请为 R1 接口配置网关 IP 并激活端口，同时配置 PC1 的 IP 地址，让 PC1 能成功 ping 通网关 R1。',
    createTopology: buildLab1Topology,
    checks: [
      {
        id: 'c1',
        label: 'R1 接口 GE0/0 配置 IP 192.168.1.1/24 且物理 UP',
        verify: (topo, state) => {
          const r1 = topo.devices['r1'];
          const if0 = r1?.interfaces['GE0/0/0'];
          return Boolean(
            if0 &&
              if0.ip === '192.168.1.1' &&
              if0.mask === '255.255.255.0' &&
              state.interfaceUp['r1']?.['GE0/0/0']
          );
        },
      },
      {
        id: 'c2',
        label: 'PC1 配置同网段 IP 192.168.1.10/24',
        verify: (topo) => {
          const pc1 = topo.devices['pc1'];
          return Boolean(
            pc1?.pcConfig?.ip === '192.168.1.10' &&
              pc1?.pcConfig?.mask === '255.255.255.0'
          );
        },
      },
      {
        id: 'c3',
        label: 'PC1 成功 ping 通 R1 (192.168.1.1)',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '192.168.1.1').success,
      },
    ],
    hints: [
      {
        title: '1. 双击 R1（或右键 → 启动命令行终端），配置接口 IP 并激活端口',
        huawei: [
          'system-view',
          'interface GigabitEthernet 0/0/0   (可简写 int g0/0/0)',
          'ip address 192.168.1.1 24',
          'undo shutdown',
          'quit',
        ],
        h3c: [
          'system-view',
          'interface GigabitEthernet 0/0     (可简写 int g0/0)',
          'ip address 192.168.1.1 24',
          'undo shutdown',
          'quit',
        ],
      },
      {
        title: '2. 双击 PC1 打开终端配置 IP 并测试（也可右键 PC1 → 配置）',
        huawei: ['ipconfig 192.168.1.10 255.255.255.0 192.168.1.1', 'ping 192.168.1.1'],
        h3c: ['ipconfig 192.168.1.10 255.255.255.0 192.168.1.1', 'ping 192.168.1.1'],
      },
    ],
  },
  {
    id: 'lab-2',
    number: 2,
    title: 'VLAN 隔离与跨交换机 Trunk',
    difficulty: '基础',
    summary: '掌握二层 VLAN 创建、Access 接入端口划分与交换机间 Trunk 干道放行。',
    scenario:
      '公司有办公网（VLAN 10，192.168.10.0/24）和财务网（VLAN 20，192.168.20.0/24），分布在两台二层交换机 SW1 与 SW2 上。请完成 VLAN 隔离与跨交换机 Trunk 放行。',
    createTopology: buildLab2Topology,
    checks: [
      {
        id: 'c1',
        label: 'SW1 与 SW2 均已创建 VLAN 10 和 VLAN 20',
        verify: (topo) => {
          const sw1 = topo.devices['sw1'];
          const sw2 = topo.devices['sw2'];
          return Boolean(
            sw1?.vlans[10] && sw1?.vlans[20] && sw2?.vlans[10] && sw2?.vlans[20]
          );
        },
      },
      {
        id: 'c2',
        label: 'SW1 与 SW2 互联口配置为 Trunk 且放行 VLAN 10 和 20',
        verify: (topo) => {
          const p1 = topo.devices['sw1']?.interfaces['GE0/0/6'];
          const p2 = topo.devices['sw2']?.interfaces['GE0/0/6'];
          return Boolean(
            p1?.linkMode === 'trunk' &&
              p1.allowedVlans.includes(10) &&
              p1.allowedVlans.includes(20) &&
              p2?.linkMode === 'trunk' &&
              p2.allowedVlans.includes(10) &&
              p2.allowedVlans.includes(20)
          );
        },
      },
      {
        id: 'c3',
        label: '同 VLAN 跨交换机互通（PC1 通 PC3，PC2 通 PC4）',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '192.168.10.2').success &&
          simulatePing(topo, state, 'pc2', '192.168.20.2').success,
      },
      {
        id: 'c4',
        label: '不同 VLAN 保持二层隔离（PC1 不通 PC2）',
        verify: (topo, state) =>
          !simulatePing(topo, state, 'pc1', '192.168.20.1').success,
      },
    ],
    hints: [
      {
        title: '1. 在 SW1（以及同样的命令在 SW2）配置 VLAN 与端口',
        huawei: [
          'sys',
          'vlan batch 10 20',
          'int g0/0/1',
          'port link-type access',
          'port default vlan 10',
          'int g0/0/2',
          'port link-type access',
          'port default vlan 20',
          'int g0/0/6',
          'port link-type trunk',
          'port trunk allow-pass vlan 10 20',
        ],
        h3c: [
          'sys',
          'vlan 10',
          'vlan 20',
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
      },
    ],
  },
  {
    id: 'lab-3',
    number: 3,
    title: '三层交换机 Vlan-interface 跨网段互通',
    difficulty: '基础',
    summary: '在三层交换机上配置 Vlan-interface 作为网关，实现不同 VLAN 间路由通信。',
    scenario:
      'PC1（VLAN 10，192.168.10.10）和 PC2（VLAN 20，192.168.20.10）接在核心三层交换机 LSW1 上，它们的网关已经填好。请在 LSW1 上创建 VLAN、绑定端口并配置 Vlan-interface 网关 IP，打通跨 VLAN 访问。',
    createTopology: buildLab3Topology,
    checks: [
      {
        id: 'c1',
        label: 'LSW1 创建 VLAN 10、20 并将 GE0/1、GE0/2 分别划入',
        verify: (topo) => {
          const d = topo.devices['lsw1'];
          return Boolean(
            d?.vlans[10] &&
              d?.vlans[20] &&
              d.interfaces['GE0/0/1']?.pvid === 10 &&
              d.interfaces['GE0/0/2']?.pvid === 20
          );
        },
      },
      {
        id: 'c2',
        label: '配置 Vlan-interface10 (192.168.10.1/24) 和 Vlan-interface20 (192.168.20.1/24)',
        verify: (topo, state) => {
          const d = topo.devices['lsw1'];
          const v10 = d?.interfaces['Vlanif10'];
          const v20 = d?.interfaces['Vlanif20'];
          return Boolean(
            v10?.ip === '192.168.10.1' &&
              v20?.ip === '192.168.20.1' &&
              state.interfaceUp['lsw1']?.['Vlanif10'] &&
              state.interfaceUp['lsw1']?.['Vlanif20']
          );
        },
      },
      {
        id: 'c3',
        label: 'PC1 与 PC2 跨网段互 ping 成功',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '192.168.20.10').success,
      },
    ],
    hints: [
      {
        title: '在 LSW1 上配置二层 VLAN 与三层 VLANIF 接口',
        huawei: [
          'sys',
          'vlan batch 10 20',
          'int g0/0/1 -> port link-type access -> port default vlan 10',
          'int g0/0/2 -> port link-type access -> port default vlan 20',
          'int Vlanif 10 -> ip address 192.168.10.1 24',
          'int Vlanif 20 -> ip address 192.168.20.1 24',
        ],
        h3c: [
          'sys',
          'vlan 10 -> quit -> vlan 20 -> quit',
          'int g0/1 -> port link-type access -> port access vlan 10',
          'int g0/2 -> port link-type access -> port access vlan 20',
          'int Vlan-interface 10 -> ip address 192.168.10.1 24',
          'int Vlan-interface 20 -> ip address 192.168.20.1 24',
        ],
      },
    ],
  },
  {
    id: 'lab-4',
    number: 4,
    title: '静态路由与“回程路由”排错',
    difficulty: '基础',
    summary: '体验经典的“去程通、回程丢包”故障，学会用路由表与 Ping 诊断定位并修复静态路由。',
    scenario:
      '某同事已经配好了所有接口 IP 和 R1 去往 PC2 的静态路由，但 PC1 仍然 ping 不通 PC2！请用 PC1 测试一次连通性观察诊断提示，并在 R2 上补全缺失的静态路由。',
    createTopology: buildLab4Topology,
    checks: [
      {
        id: 'c1',
        label: 'R2 路由表中包含去往 192.168.1.0/24 的活动静态路由',
        verify: (_topo, state) =>
          (state.routingTables['r2'] || []).some(
            (r) =>
              r.active &&
              r.protocol === 'Static' &&
              r.destination === '192.168.1.0' &&
              r.prefixLen === 24 &&
              r.nextHop === '10.0.12.1'
          ),
      },
      {
        id: 'c2',
        label: 'PC1 与 PC2 双向通信恢复正常',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '192.168.2.10').success,
      },
    ],
    hints: [
      {
        title: '在 R2 上查看路由表并补充回程静态路由',
        huawei: [
          'display ip routing-table',
          'sys',
          'ip route-static 192.168.1.0 255.255.255.0 10.0.12.1',
        ],
        h3c: [
          'display ip routing-table',
          'sys',
          'ip route-static 192.168.1.0 24 10.0.12.1',
        ],
      },
    ],
  },
  {
    id: 'lab-5',
    number: 5,
    title: '双链路浮动静态路由主备备份',
    difficulty: '进阶',
    summary: '利用静态路由 preference 优先级配置主备链路，模拟主链路中断时流量自动切换。',
    scenario:
      'R1 与 R2 之间有两条专线（主链路 10.0.12.0/30，备用链路 10.0.21.0/30）。请配置双端静态路由，主链路用默认优先级 60，备用链路设 preference 80。配好后可尝试在 R1 上对主接口执行 shutdown 观察路由自动切换！',
    createTopology: buildLab5Topology,
    checks: [
      {
        id: 'c1',
        label: 'R1 配有主路由(10.0.12.2, pref 60)与浮动路由(10.0.21.2, pref 80)',
        verify: (topo) => {
          const routes = topo.devices['r1']?.staticRoutes || [];
          const hasMain = routes.some(
            (r) => r.destination === '192.168.2.0' && r.nextHop === '10.0.12.2' && r.preference === 60
          );
          const hasBak = routes.some(
            (r) => r.destination === '192.168.2.0' && r.nextHop === '10.0.21.2' && r.preference === 80
          );
          return hasMain && hasBak;
        },
      },
      {
        id: 'c2',
        label: 'R2 配有回程主路由(10.0.12.1)与浮动路由(10.0.21.1, pref 80)',
        verify: (topo) => {
          const routes = topo.devices['r2']?.staticRoutes || [];
          const hasMain = routes.some(
            (r) => r.destination === '192.168.1.0' && r.nextHop === '10.0.12.1' && r.preference === 60
          );
          const hasBak = routes.some(
            (r) => r.destination === '192.168.1.0' && r.nextHop === '10.0.21.1' && r.preference === 80
          );
          return hasMain && hasBak;
        },
      },
      {
        id: 'c3',
        label: 'PC1 到 PC2 正常互通',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '192.168.2.10').success,
      },
    ],
    hints: [
      {
        title: '分别在 R1 和 R2 配置两条不同优先级的静态路由',
        huawei: [
          '# R1 上：',
          'ip route-static 192.168.2.0 24 10.0.12.2',
          'ip route-static 192.168.2.0 24 10.0.21.2 preference 80',
          '# R2 上：',
          'ip route-static 192.168.1.0 24 10.0.12.1',
          'ip route-static 192.168.1.0 24 10.0.21.1 preference 80',
        ],
        h3c: [
          '# R1 上：',
          'ip route-static 192.168.2.0 24 10.0.12.2',
          'ip route-static 192.168.2.0 24 10.0.21.2 preference 80',
          '# R2 上：',
          'ip route-static 192.168.1.0 24 10.0.12.1',
          'ip route-static 192.168.1.0 24 10.0.21.1 preference 80',
        ],
      },
    ],
  },
  {
    id: 'lab-6',
    number: 6,
    title: 'OSPF 单区域动态路由互联',
    difficulty: '进阶',
    summary: '配置 OSPF 进程、Area 0 与反掩码网段宣告，观察邻居 Full 状态及自动学习路由。',
    scenario:
      '核心三角网络 R1-R2-R3 中，R1 和 R2 已经开启了 OSPF Area 0，R3 尚未配置。请在 R3 上启用 OSPF 1，将它的三个接口网段（10.0.13.0/30、10.0.23.0/30、192.168.3.0/24）宣告进 Area 0，实现全网动态学习路由。',
    createTopology: buildLab6Topology,
    checks: [
      {
        id: 'c1',
        label: 'R3 与 R1、R2 建立 2 个 Full 状态 OSPF 邻居',
        verify: (_topo, state) =>
          (state.ospfNeighbors['r3'] || []).filter((n) => n.state === 'Full').length >= 2,
      },
      {
        id: 'c2',
        label: 'R3 通过 OSPF 学到 192.168.1.0/24 路由',
        verify: (_topo, state) =>
          (state.routingTables['r3'] || []).some(
            (r) => r.active && r.protocol === 'OSPF' && r.destination === '192.168.1.0'
          ),
      },
      {
        id: 'c3',
        label: 'PC1 与 PC2 跨三层动态路由成功互通',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '192.168.3.10').success,
      },
    ],
    hints: [
      {
        title: '在 R3 上启动 OSPF 并使用反掩码宣告网段',
        huawei: [
          'sys',
          'ospf 1 router-id 3.3.3.3',
          'area 0',
          'network 10.0.13.0 0.0.0.3',
          'network 10.0.23.0 0.0.0.3',
          'network 192.168.3.0 0.0.0.255',
          'display ospf peer',
        ],
        h3c: [
          'sys',
          'ospf 1 router-id 3.3.3.3',
          'area 0',
          'network 10.0.13.0 0.0.0.3',
          'network 10.0.23.0 0.0.0.3',
          'network 192.168.3.0 0.0.0.255',
          'display ospf peer',
        ],
      },
    ],
  },
];

export const LAB_PACKS: LabPack[] = [
  {
    id: 'basic',
    title: '基础入门 (6关)',
    subtitle: '从 CLI 入门到 OSPF 单区域',
    labs: BASIC_LABS,
  },
  {
    id: 'rs',
    title: 'H3CNE-RS+ 课程 (13关)',
    subtitle: '邓方鸣-在线云识 路由交换实操',
    labs: RS_PLUS_LABS,
  },
  {
    id: 'sec',
    title: 'H3CNE-Security 课程 (5关)',
    subtitle: '邓方鸣-在线云识 防火墙与安全实操',
    labs: SECURITY_LABS,
  },
];

export const LABS: LabDefinition[] = [...BASIC_LABS, ...RS_PLUS_LABS, ...SECURITY_LABS];
export { RS_PLUS_LABS, SECURITY_LABS };

export interface SandboxPreset {
  id: string;
  name: string;
  description: string;
  createTopology: () => Topology;
}

export const SANDBOX_PRESETS: SandboxPreset[] = [
  {
    id: 'blank',
    name: '空白画布',
    description: '从零自由拖放设备与连线',
    createTopology: () => ({ devices: {}, links: [] }),
  },
  {
    id: 'roas',
    name: '单臂路由模板',
    description: '路由器子接口 + 二层交换机 + 双 VLAN PC（已预配，开箱即通）',
    createTopology: () => {
      const pc1 = createDevice('pc1', 'pc', 'PC1', 120, 120);
      pc1.pcConfig = { ip: '192.168.10.10', mask: '255.255.255.0', gateway: '192.168.10.1' };
      const pc2 = createDevice('pc2', 'pc', 'PC2', 120, 290);
      pc2.pcConfig = { ip: '192.168.20.10', mask: '255.255.255.0', gateway: '192.168.20.1' };
      const sw1 = createDevice('sw1', 'l2-switch', 'SW1', 330, 205);
      const r1 = createDevice('r1', 'router', 'R1', 540, 205);
      let topo: Topology = {
        devices: { pc1, pc2, sw1, r1 },
        links: [
          { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/1' },
          { id: 'l2', fromDeviceId: 'pc2', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/2' },
          { id: 'l3', fromDeviceId: 'sw1', fromIf: 'GE0/0/6', toDeviceId: 'r1', toIf: 'GE0/0/0' },
        ],
      };
      // pre-configured so the default sandbox is ping-ready out of the box
      topo = runCommands(
        topo,
        'sw1',
        ['sys', 'vlan 10', 'quit', 'vlan 20', 'quit', 'int g0/1', 'port link-type access', 'port access vlan 10', 'int g0/2', 'port link-type access', 'port access vlan 20', 'int g0/6', 'port link-type trunk', 'port trunk permit vlan 10 20'],
        'h3c'
      );
      topo = runCommands(
        topo,
        'r1',
        ['sys', 'int g0/0.10', 'vlan-type dot1q vid 10', 'ip add 192.168.10.1 24', 'int g0/0.20', 'vlan-type dot1q vid 20', 'ip add 192.168.20.1 24'],
        'h3c'
      );
      return topo;
    },
  },
  {
    id: 'enterprise',
    name: '小型园区网骨架',
    description: '接入交换 + 核心三层 + 出口路由器',
    createTopology: () => {
      const pc1 = createDevice('pc1', 'pc', 'PC1', 100, 130);
      const pc2 = createDevice('pc2', 'pc', 'PC2', 100, 280);
      const sw1 = createDevice('sw1', 'l2-switch', 'SW1', 270, 205);
      const lsw1 = createDevice('lsw1', 'l3-switch', 'Core-LSW', 440, 205);
      const r1 = createDevice('r1', 'router', 'Edge-R1', 610, 205);
      return {
        devices: { pc1, pc2, sw1, lsw1, r1 },
        links: [
          { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/1' },
          { id: 'l2', fromDeviceId: 'pc2', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/2' },
          { id: 'l3', fromDeviceId: 'sw1', fromIf: 'GE0/0/6', toDeviceId: 'lsw1', toIf: 'GE0/0/1' },
          { id: 'l4', fromDeviceId: 'lsw1', fromIf: 'GE0/0/6', toDeviceId: 'r1', toIf: 'GE0/0/0' },
        ],
      };
    },
  },
];

export function getVendorHintLines(
  step: LabHintStep,
  vendor: VendorMode
): string[] {
  return vendor === 'huawei' ? step.huawei : step.h3c;
}
