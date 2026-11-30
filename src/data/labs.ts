import { ComputedNetworkState, Topology, VendorMode } from '../engine/types';
import { createDevice } from '../engine/vendor';
import { simulatePing } from '../engine/network';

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

export interface LabDefinition {
  id: string;
  packId?: 'basic' | 'dengfm';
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
  id: 'basic' | 'dengfm';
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

function buildLab7Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 120, 120);
  pc1.pcConfig = { ip: '192.168.10.10', mask: '255.255.255.0', gateway: '192.168.10.1' };
  const pc2 = createDevice('pc2', 'pc', 'PC2', 120, 290);
  pc2.pcConfig = { ip: '192.168.20.10', mask: '255.255.255.0', gateway: '192.168.20.1' };
  const sw1 = createDevice('sw1', 'l2-switch', 'SW1', 330, 205);
  const r1 = createDevice('r1', 'router', 'R1', 540, 205);
  return {
    devices: { pc1, pc2, sw1, r1 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'pc2', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/2' },
      { id: 'l3', fromDeviceId: 'sw1', fromIf: 'GE0/0/6', toDeviceId: 'r1', toIf: 'GE0/0/0' },
    ],
  };
}

function buildLab8Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 90, 200);
  pc1.pcConfig = { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' };

  const r1 = createDevice('r1', 'router', 'R1', 230, 200);
  r1.interfaces['GE0/0/0'].ip = '192.168.1.1';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '100.1.1.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.0';
  r1.ospf = {
    processId: 1,
    routerId: '1.1.1.1',
    networks: [
      { network: '192.168.1.0', wildcard: '0.0.0.255', area: '0.0.0.1' },
      { network: '100.1.1.0', wildcard: '0.0.0.255', area: '0.0.0.1' },
    ],
  };

  const r2 = createDevice('r2', 'router', 'R2', 390, 200);
  r2.interfaces['GE0/0/0'].ip = '100.1.1.2';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r2.interfaces['GE0/0/1'].ip = '100.2.2.1';
  r2.interfaces['GE0/0/1'].mask = '255.255.255.0';
  r2.ospf = {
    processId: 1,
    routerId: '2.2.2.2',
    networks: [
      { network: '100.1.1.0', wildcard: '0.0.0.255', area: '0.0.0.1' },
      { network: '100.2.2.0', wildcard: '0.0.0.255', area: '0.0.0.0' },
    ],
  };

  const r3 = createDevice('r3', 'router', 'R3', 550, 200);
  r3.interfaces['GE0/0/0'].ip = '100.2.2.2';
  r3.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r3.interfaces['GE0/0/1'].ip = '192.168.3.1';
  r3.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const pc2 = createDevice('pc2', 'pc', 'PC2', 690, 200);
  pc2.pcConfig = { ip: '192.168.3.10', mask: '255.255.255.0', gateway: '192.168.3.1' };

  return {
    devices: { pc1, r1, r2, r3, pc2 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/0' },
      { id: 'l3', fromDeviceId: 'r2', fromIf: 'GE0/0/1', toDeviceId: 'r3', toIf: 'GE0/0/0' },
      { id: 'l4', fromDeviceId: 'r3', fromIf: 'GE0/0/1', toDeviceId: 'pc2', toIf: 'Eth0' },
    ],
  };
}

function buildLab9Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 120, 200);
  pc1.pcConfig = { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' };

  const r1 = createDevice('r1', 'router', 'R1', 330, 200);
  r1.interfaces['GE0/0/0'].ip = '192.168.1.1';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '202.100.1.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const r2 = createDevice('r2', 'router', 'ISP', 550, 200);
  r2.interfaces['GE0/0/0'].ip = '202.100.1.2';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.0';

  return {
    devices: { pc1, r1, r2 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/0' },
    ],
  };
}

function buildLab10Topology(): Topology {
  const ac1 = createDevice('ac1', 'ac', 'AC1', 180, 180, 'WX3024H');
  ac1.interfaces['Vlanif1'].ip = '192.168.10.1';
  ac1.interfaces['Vlanif1'].mask = '255.255.255.0';

  const ap1 = createDevice('ap1', 'ap', 'AP1', 390, 180, 'WA4320');
  ap1.serialId = '210235A1B2C30001';

  const sta1 = createDevice('sta1', 'sta', 'STA1', 390, 340, 'Phone');

  return {
    devices: { ac1, ap1, sta1 },
    links: [
      { id: 'l1', fromDeviceId: 'ac1', fromIf: 'GE0/0/1', toDeviceId: 'ap1', toIf: 'GE0/0/0' },
    ],
  };
}

function buildDfmMultiStaticTopology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC_8', 80, 200);
  pc1.pcConfig = { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' };

  const r1 = createDevice('r1', 'router', 'R1', 210, 200);
  r1.interfaces['GE0/0/0'].ip = '192.168.1.1';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '10.1.1.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const r2 = createDevice('r2', 'router', 'R2', 370, 200);
  r2.interfaces['GE0/0/0'].ip = '10.1.1.2';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r2.interfaces['GE0/0/1'].ip = '10.4.4.1';
  r2.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const r3 = createDevice('r3', 'router', 'R3', 530, 200);
  r3.interfaces['GE0/0/0'].ip = '10.4.4.2';
  r3.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r3.interfaces['GE0/0/1'].ip = '192.168.3.1';
  r3.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const pc2 = createDevice('pc2', 'pc', 'PC_9', 660, 200);
  pc2.pcConfig = { ip: '192.168.3.10', mask: '255.255.255.0', gateway: '192.168.3.1' };

  return {
    devices: { pc1, r1, r2, r3, pc2 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/0' },
      { id: 'l3', fromDeviceId: 'r2', fromIf: 'GE0/0/1', toDeviceId: 'r3', toIf: 'GE0/0/0' },
      { id: 'l4', fromDeviceId: 'r3', fromIf: 'GE0/0/1', toDeviceId: 'pc2', toIf: 'Eth0' },
    ],
  };
}

function buildDfmFirewallTopology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 120, 200);
  pc1.pcConfig = { ip: '192.168.20.10', mask: '255.255.255.0', gateway: '192.168.20.1' };

  const fw1 = createDevice('fw1', 'firewall', 'F1060_1', 330, 200, 'F1060');
  fw1.interfaces['GE0/0/0'].ip = '192.168.20.1';
  fw1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  fw1.interfaces['GE0/0/1'].ip = '10.0.0.1';
  fw1.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const r1 = createDevice('r1', 'router', 'Server_GW', 550, 200);
  r1.interfaces['GE0/0/0'].ip = '10.0.0.2';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.staticRoutes.push({
    destination: '192.168.20.0',
    mask: '255.255.255.0',
    nextHop: '10.0.0.1',
    preference: 60,
  });

  return {
    devices: { pc1, fw1, r1 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'fw1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'fw1', fromIf: 'GE0/0/1', toDeviceId: 'r1', toIf: 'GE0/0/0' },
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

export const DENGFM_LABS: LabDefinition[] = [
  {
    id: 'dfm-1',
    packId: 'dengfm',
    number: 1,
    title: 'VLAN 划分与 Trunk 互通',
    difficulty: '基础',
    summary: '对应课程 P24《24_配置VLAN_2》：两台 S5820V2 交换机划分 VLAN 10/20 并通过 Trunk 跨机互通。',
    scenario:
      '还原课程 P24 拓扑：2 台 S5820V2 交换机（SW1、SW2）各自连接 2 台 PC（VLAN 10 与 VLAN 20）。请在两台交换机上创建 VLAN 10/20、配置 Access 接入端口与互联 Trunk 口，实现同 VLAN 跨交换机互通、不同 VLAN 隔离。',
    createTopology: buildLab2Topology,
    checks: [
      {
        id: 'c1',
        label: 'SW1 与 SW2 均已创建 VLAN 10 和 VLAN 20',
        verify: (topo) =>
          Boolean(
            topo.devices['sw1']?.vlans[10] &&
              topo.devices['sw1']?.vlans[20] &&
              topo.devices['sw2']?.vlans[10] &&
              topo.devices['sw2']?.vlans[20]
          ),
      },
      {
        id: 'c2',
        label: 'SW1 与 SW2 互联口 GE0/6 配为 Trunk 且放行 VLAN 10 20',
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
        label: '同 VLAN 跨交换机互通（PC1 通 PC3，PC2 通 PC4），不同 VLAN 隔离',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '192.168.10.2').success &&
          simulatePing(topo, state, 'pc2', '192.168.20.2').success &&
          !simulatePing(topo, state, 'pc1', '192.168.20.1').success,
      },
    ],
    hints: [
      {
        title: '在 SW1 和 SW2 上配置 VLAN 与端口',
        huawei: [],
        h3c: [
          'sys',
          'vlan 10',
          'quit',
          'vlan 20',
          'quit',
          'int g0/1 -> port link-type access -> port access vlan 10',
          'int g0/2 -> port link-type access -> port access vlan 20',
          'int g0/6 -> port link-type trunk -> port trunk permit vlan 10 20',
        ],
      },
    ],
  },
  {
    id: 'dfm-2',
    packId: 'dengfm',
    number: 2,
    title: '多路由器静态路由互联',
    difficulty: '基础',
    summary: '对应课程 P41《41_直连路由和静态路由_2》：规划 R1–R3 三台路由器之间的静态路由，实现全网端到端互通。',
    scenario:
      '还原课程 P41 静态路由实验：PC_8 (192.168.1.10) 经 R1 — R2 — R3 连接到 PC_9 (192.168.3.10)。各接口 IP 已预配完成（10.1.1.0/24、10.4.4.0/24），请在 R1、R2、R3 上逐台补全静态路由实现双向互通。',
    createTopology: buildDfmMultiStaticTopology,
    checks: [
      {
        id: 'c1',
        label: 'R1 配有去往 192.168.3.0/24 的静态路由（下一跳 10.1.1.2）',
        verify: (_topo, state) =>
          (state.routingTables['r1'] || []).some(
            (r) => r.active && r.protocol === 'Static' && r.destination === '192.168.3.0' && r.nextHop === '10.1.1.2'
          ),
      },
      {
        id: 'c2',
        label: 'R2 配有去往 192.168.1.0/24 与 192.168.3.0/24 的静态路由',
        verify: (_topo, state) => {
          const rt = state.routingTables['r2'] || [];
          return (
            rt.some((r) => r.active && r.destination === '192.168.1.0' && r.nextHop === '10.1.1.1') &&
            rt.some((r) => r.active && r.destination === '192.168.3.0' && r.nextHop === '10.4.4.2')
          );
        },
      },
      {
        id: 'c3',
        label: 'R3 配有去往 192.168.1.0/24 的回程静态路由，且 PC_8 与 PC_9 互通',
        verify: (topo, state) =>
          (state.routingTables['r3'] || []).some(
            (r) => r.active && r.destination === '192.168.1.0' && r.nextHop === '10.4.4.1'
          ) && simulatePing(topo, state, 'pc1', '192.168.3.10').success,
      },
    ],
    hints: [
      {
        title: '分别在 R1、R2、R3 上配置静态路由',
        huawei: [],
        h3c: [
          '# R1: ip route-static 192.168.3.0 24 10.1.1.2',
          '# R2: ip route-static 192.168.1.0 24 10.1.1.1',
          '# R2: ip route-static 192.168.3.0 24 10.4.4.2',
          '# R3: ip route-static 192.168.1.0 24 10.4.4.1',
        ],
      },
    ],
  },
  {
    id: 'lab-7',
    packId: 'dengfm',
    number: 3,
    title: '单臂路由跨 VLAN 通信',
    difficulty: '基础',
    summary: '对应《构建中小企业网络》VLAN 与三层路由实战：用路由器子接口终结 802.1Q 实现跨 VLAN 互通。',
    scenario:
      'PC1（VLAN 10，192.168.10.10）和 PC2（VLAN 20，192.168.20.10）接在二层交换机 SW1 上，SW1 上联路由器 R1。请在 SW1 配置 VLAN 与 Trunk，并在 R1 上创建子接口 GE0/0.10 和 GE0/0.20 终结 VLAN 标签。',
    createTopology: buildLab7Topology,
    checks: [
      {
        id: 'c1',
        label: 'SW1 创建 VLAN 10/20，划入 GE0/1、GE0/2，并设置 GE0/6 为 Trunk 放行 10 20',
        verify: (topo) => {
          const sw = topo.devices['sw1'];
          const p6 = sw?.interfaces['GE0/0/6'];
          return Boolean(
            sw?.vlans[10] &&
              sw?.vlans[20] &&
              sw.interfaces['GE0/0/1']?.pvid === 10 &&
              sw.interfaces['GE0/0/2']?.pvid === 20 &&
              p6?.linkMode === 'trunk' &&
              p6.allowedVlans.includes(10) &&
              p6.allowedVlans.includes(20)
          );
        },
      },
      {
        id: 'c2',
        label: 'R1 创建子接口 GE0/0.10 (192.168.10.1/24) 和 GE0/0.20 (192.168.20.1/24)',
        verify: (topo, state) => {
          const r1 = topo.devices['r1'];
          const s10 = r1?.interfaces['GE0/0/0.10'];
          const s20 = r1?.interfaces['GE0/0/0.20'];
          return Boolean(
            s10?.vlanTag === 10 &&
              s10?.ip === '192.168.10.1' &&
              state.interfaceUp['r1']?.['GE0/0/0.10'] &&
              s20?.vlanTag === 20 &&
              s20?.ip === '192.168.20.1' &&
              state.interfaceUp['r1']?.['GE0/0/0.20']
          );
        },
      },
      {
        id: 'c3',
        label: 'PC1 与 PC2 跨 VLAN 互 ping 成功',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '192.168.20.10').success,
      },
    ],
    hints: [
      {
        title: '1. 在 SW1 配置 VLAN、Access 与 Trunk 端口',
        huawei: [],
        h3c: [
          'sys',
          'vlan 10',
          'quit',
          'vlan 20',
          'quit',
          'int g0/1 -> port link-type access -> port access vlan 10',
          'int g0/2 -> port link-type access -> port access vlan 20',
          'int g0/6 -> port link-type trunk -> port trunk permit vlan 10 20',
        ],
      },
      {
        title: '2. 在 R1 创建子接口并封装 802.1Q',
        huawei: [],
        h3c: [
          'sys',
          'int g0/0.10',
          'vlan-type dot1q vid 10',
          'ip address 192.168.10.1 24',
          'int g0/0.20',
          'vlan-type dot1q vid 20',
          'ip address 192.168.20.1 24',
        ],
      },
    ],
  },
  {
    id: 'lab-8',
    packId: 'dengfm',
    number: 4,
    title: 'OSPF 多区域互联',
    difficulty: '进阶',
    summary: '对应课程 P47《47_OSPF_3》多区域实验：理解骨干区域 Area 0 与非骨干区域 Area 1 通过 ABR 传递路由。',
    scenario:
      'R1（Area 1）和 ABR 路由器 R2（连接 Area 1 与 Area 0）已配置完成。请在 R3 上启用 OSPF 1，将互联接口网段 100.2.2.0/24 与业务网段 192.168.3.0/24 宣告进 Area 0，实现跨区域全网互通。',
    createTopology: buildLab8Topology,
    checks: [
      {
        id: 'c1',
        label: 'R3 与 R2 建立 Full 状态 OSPF 邻居 (Area 0.0.0.0)',
        verify: (_topo, state) =>
          (state.ospfNeighbors['r3'] || []).some(
            (n) => n.state === 'Full' && n.area === '0.0.0.0'
          ),
      },
      {
        id: 'c2',
        label: 'R3 通过 OSPF 学到 Area 1 的 192.168.1.0/24 路由',
        verify: (_topo, state) =>
          (state.routingTables['r3'] || []).some(
            (r) => r.active && r.protocol === 'OSPF' && r.destination === '192.168.1.0'
          ),
      },
      {
        id: 'c3',
        label: 'PC1 与 PC2 跨 OSPF 区域互通成功',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '192.168.3.10').success,
      },
    ],
    hints: [
      {
        title: '在 R3 上启动 OSPF 1 并宣告进 Area 0',
        huawei: [],
        h3c: [
          'sys',
          'ospf 1 router-id 3.3.3.3',
          'area 0',
          'network 100.2.2.0 0.0.0.255',
          'network 192.168.3.0 0.0.0.255',
          'display ospf peer',
        ],
      },
    ],
  },
  {
    id: 'lab-9',
    packId: 'dengfm',
    number: 5,
    title: 'ACL 与 Easy IP NAT 出网',
    difficulty: '进阶',
    summary: '对应课程 P49-P51 ACL 与网络地址转换：用基本 ACL 匹配私网网段并在公网口启用 Easy IP NAT。',
    scenario:
      '内网 PC1（192.168.1.10）想访问外网 ISP（202.100.1.2），但外网路由器没有私网回程路由，直接 ping 会超时。请在 R1 上创建基本 ACL 2000 允许 192.168.1.0/24，并在公网出接口 GE0/1 配置 nat outbound 2000，打通公网访问。',
    createTopology: buildLab9Topology,
    checks: [
      {
        id: 'c1',
        label: 'R1 创建 ACL 2000 并包含允许 192.168.1.0 网段（或 any）规则',
        verify: (topo) => {
          const rules = topo.devices['r1']?.acls[2000] || [];
          return rules.some((r) => r.action === 'permit');
        },
      },
      {
        id: 'c2',
        label: 'R1 公网口 GE0/1 配置 nat outbound 2000',
        verify: (topo) => topo.devices['r1']?.interfaces['GE0/0/1']?.natOutboundAcl === 2000,
      },
      {
        id: 'c3',
        label: 'PC1 经 Easy IP NAT 转换后成功 ping 通 ISP (202.100.1.2)',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '202.100.1.2').success,
      },
    ],
    hints: [
      {
        title: '在 R1 配置基本 ACL 2000 并在外网口应用 Easy IP',
        huawei: [],
        h3c: [
          'sys',
          'acl basic 2000',
          'rule permit source 192.168.1.0 0.0.0.255',
          'quit',
          'int g0/1',
          'nat outbound 2000',
        ],
      },
    ],
  },
  {
    id: 'lab-10',
    packId: 'dengfm',
    number: 6,
    title: 'DHCP 与 WLAN 无线接入',
    difficulty: '进阶',
    summary: '对应课程 P34 DHCP 与 P54 WLAN：在 AC 上配置 DHCP 地址池、无线服务模板并上线 Fit AP，让终端自动取址上网。',
    scenario:
      'AC1 的 Vlan-interface1 已配好 192.168.10.1/24，AP1（序列号 210235A1B2C30001）已接入。请在 AC1 开启 DHCP 并创建 192.168.10.0/24 地址池、配置 SSID 为 H3CNE-WLAN 的服务模板并绑定 AP1 射频，最后在 STA1 终端关联 Wi-Fi 并用 ipconfig dhcp 获取地址。',
    createTopology: buildLab10Topology,
    checks: [
      {
        id: 'c1',
        label: 'AC1 开启 DHCP 服务并配置 192.168.10.0/24 地址池',
        verify: (topo) => {
          const ac = topo.devices['ac1'];
          const pools = Object.values(ac?.dhcpPools || {});
          return Boolean(
            ac?.dhcpEnabled &&
              pools.some((p) => p.network === '192.168.10.0' && p.gateway === '192.168.10.1')
          );
        },
      },
      {
        id: 'c2',
        label: 'AP1 在 AC1 上线且射频 1 广播 H3CNE-WLAN',
        verify: (_topo, state) =>
          Boolean(
            state.apOnline['ap1']?.online &&
              state.radioUp['ap1']?.[1]?.ssid === 'H3CNE-WLAN'
          ),
      },
      {
        id: 'c3',
        label: 'STA1 关联 H3CNE-WLAN、获取 DHCP 地址并 ping 通 AC1 (192.168.10.1)',
        verify: (topo, state) =>
          Boolean(
            state.wireless['sta1']?.apId === 'ap1' &&
              state.dhcpLeases['sta1']?.ip &&
              simulatePing(topo, state, 'sta1', '192.168.10.1').success
          ),
      },
    ],
    hints: [
      {
        title: '1. 在 AC1 配置 DHCP 地址池、无线服务模板与 AP 上线',
        huawei: [],
        h3c: [
          'sys',
          'dhcp enable',
          'dhcp server ip-pool p1',
          'network 192.168.10.0 mask 24',
          'gateway-list 192.168.10.1',
          'quit',
          'wlan service-template 1',
          'ssid H3CNE-WLAN',
          'service-template enable',
          'quit',
          'wlan ap ap1 model WA4320',
          'serial-id 210235A1B2C30001',
          'radio 1',
          'radio enable',
          'service-template 1',
        ],
      },
      {
        title: '2. 在 STA1 终端关联 Wi-Fi 并自动获取 IP',
        huawei: [],
        h3c: ['ssid H3CNE-WLAN', 'ipconfig dhcp', 'ping 192.168.10.1'],
      },
    ],
  },
  {
    id: 'dfm-7',
    packId: 'dengfm',
    number: 7,
    title: '防火墙安全域间策略',
    difficulty: '进阶',
    summary: 'H3C F1060 防火墙安全域实战：体验域间默认拒绝，配置 Trust 到 Untrust 的安全策略放行。',
    scenario:
      '内网 PC1 (192.168.20.10) 经过防火墙 F1060_1 访问外网网关 10.0.0.2。接口 IP 已配置好，但防火墙默认禁止跨安全域流量。请将 GE0/0 加入 Trust 域、GE0/1 加入 Untrust 域，并配置允许 Trust → Untrust 的 IP 安全策略。',
    createTopology: buildDfmFirewallTopology,
    checks: [
      {
        id: 'c1',
        label: 'F1060_1 将 GE0/0 划入 Trust 域、GE0/1 划入 Untrust 域',
        verify: (topo) => {
          const fw = topo.devices['fw1'];
          return Boolean(
            fw?.zones?.['Trust']?.includes('GE0/0/0') &&
              fw?.zones?.['Untrust']?.includes('GE0/0/1')
          );
        },
      },
      {
        id: 'c2',
        label: 'F1060_1 配置允许 Trust 到 Untrust 的安全策略 (action pass)',
        verify: (topo) =>
          (topo.devices['fw1']?.securityPolicy || []).some(
            (r) => r.sourceZone === 'Trust' && r.destinationZone === 'Untrust' && r.action === 'pass'
          ),
      },
      {
        id: 'c3',
        label: 'PC1 穿过防火墙成功 ping 通 10.0.0.2',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc1', '10.0.0.2').success,
      },
    ],
    hints: [
      {
        title: '在 F1060_1 上划分安全域并配置域间放行策略',
        huawei: [],
        h3c: [
          'sys',
          'security-zone name Trust',
          'import interface GE0/0/0',
          'quit',
          'security-zone name Untrust',
          'import interface GE0/0/1',
          'quit',
          'security-policy ip',
          'rule name allow_out',
          'source-zone Trust',
          'destination-zone Untrust',
          'action pass',
        ],
      },
    ],
  },
];

export const LAB_PACKS: LabPack[] = [
  {
    id: 'basic',
    title: '基础入门 6 关',
    subtitle: '从 CLI 入门到 OSPF 单区域',
    labs: BASIC_LABS,
  },
  {
    id: 'dengfm',
    title: '邓方鸣 H3CNE 课程 (7关)',
    subtitle: '《构建中小企业网络》配套实操',
    labs: DENGFM_LABS,
  },
];

export const LABS: LabDefinition[] = [...BASIC_LABS, ...DENGFM_LABS];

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
    description: '路由器子接口 + 二层交换机 + 双 VLAN PC',
    createTopology: () => {
      const pc1 = createDevice('pc1', 'pc', 'PC1', 120, 120);
      pc1.pcConfig = { ip: '192.168.10.10', mask: '255.255.255.0', gateway: '192.168.10.1' };
      const pc2 = createDevice('pc2', 'pc', 'PC2', 120, 290);
      pc2.pcConfig = { ip: '192.168.20.10', mask: '255.255.255.0', gateway: '192.168.20.1' };
      const sw1 = createDevice('sw1', 'l2-switch', 'SW1', 330, 205);
      const r1 = createDevice('r1', 'router', 'R1', 540, 205);
      return {
        devices: { pc1, pc2, sw1, r1 },
        links: [
          { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/1' },
          { id: 'l2', fromDeviceId: 'pc2', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/2' },
          { id: 'l3', fromDeviceId: 'sw1', fromIf: 'GE0/0/6', toDeviceId: 'r1', toIf: 'GE0/0/0' },
        ],
      };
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
