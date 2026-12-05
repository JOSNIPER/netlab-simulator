import { LabDefinition } from './labs';
import { createDevice } from '../engine/vendor';
import { simulatePing } from '../engine/network';
import { Topology } from '../engine/types';

/* ============================================================================
 * 1. H3CNE-RS+ 路由交换课程实验 (对齐 dengfm.com)
 * ============================================================================ */

function buildRs1Topology(): Topology {
  const r1 = createDevice('r1', 'router', 'R1', 200, 200, 'MSR36-20');
  const r2 = createDevice('r2', 'router', 'R2', 450, 200, 'MSR36-20');
  return {
    devices: { r1, r2 },
    links: [{ id: 'l1', fromDeviceId: 'r1', fromIf: 'GE0/0/0', toDeviceId: 'r2', toIf: 'GE0/0/0' }],
  };
}

function buildRs2Topology(): Topology {
  const pc3 = createDevice('pc3', 'pc', 'PC_3', 100, 120);
  pc3.pcConfig = { ip: '192.168.1.1', mask: '255.255.255.0', gateway: '' };
  const pc4 = createDevice('pc4', 'pc', 'PC_4', 100, 280);
  pc4.pcConfig = { ip: '192.168.1.2', mask: '255.255.255.0', gateway: '' };
  const sw1 = createDevice('sw1', 'l2-switch', 'SW1', 270, 200, 'S5820V2');
  const sw2 = createDevice('sw2', 'l2-switch', 'SW2', 460, 200, 'S5820V2');
  const pc5 = createDevice('pc5', 'pc', 'PC_5', 630, 120);
  pc5.pcConfig = { ip: '192.168.1.3', mask: '255.255.255.0', gateway: '' };
  const pc6 = createDevice('pc6', 'pc', 'PC_6', 630, 280);
  pc6.pcConfig = { ip: '192.168.1.4', mask: '255.255.255.0', gateway: '' };
  return {
    devices: { pc3, pc4, sw1, sw2, pc5, pc6 },
    links: [
      { id: 'l1', fromDeviceId: 'pc3', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'pc4', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/2' },
      { id: 'l3', fromDeviceId: 'sw1', fromIf: 'GE0/0/3', toDeviceId: 'sw2', toIf: 'GE0/0/3' },
      { id: 'l4', fromDeviceId: 'sw2', fromIf: 'GE0/0/1', toDeviceId: 'pc5', toIf: 'Eth0' },
      { id: 'l5', fromDeviceId: 'sw2', fromIf: 'GE0/0/2', toDeviceId: 'pc6', toIf: 'Eth0' },
    ],
  };
}

function buildRs3Topology(): Topology {
  const sw1 = createDevice('sw1', 'l2-switch', 'SW1', 230, 120, 'S5820V2');
  const sw2 = createDevice('sw2', 'l2-switch', 'SW2', 450, 120, 'S5820V2');
  const sw3 = createDevice('sw3', 'l2-switch', 'SW3', 230, 290, 'S5820V2');
  const sw4 = createDevice('sw4', 'l2-switch', 'SW4', 450, 290, 'S5820V2');
  const pc5 = createDevice('pc5', 'pc', 'PC_5', 90, 90);
  pc5.pcConfig = { ip: '192.168.1.5', mask: '255.255.255.0', gateway: '' };
  const pc6 = createDevice('pc6', 'pc', 'PC_6', 90, 170);
  pc6.pcConfig = { ip: '192.168.1.6', mask: '255.255.255.0', gateway: '' };
  return {
    devices: { sw1, sw2, sw3, sw4, pc5, pc6 },
    links: [
      { id: 'l1', fromDeviceId: 'sw1', fromIf: 'GE0/0/1', toDeviceId: 'sw2', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'sw1', fromIf: 'GE0/0/2', toDeviceId: 'sw3', toIf: 'GE0/0/1' },
      { id: 'l3', fromDeviceId: 'sw2', fromIf: 'GE0/0/2', toDeviceId: 'sw4', toIf: 'GE0/0/1' },
      { id: 'l4', fromDeviceId: 'sw3', fromIf: 'GE0/0/2', toDeviceId: 'sw4', toIf: 'GE0/0/2' },
      { id: 'l5', fromDeviceId: 'sw1', fromIf: 'GE0/0/3', toDeviceId: 'pc5', toIf: 'Eth0' },
      { id: 'l6', fromDeviceId: 'sw1', fromIf: 'GE0/0/4', toDeviceId: 'pc6', toIf: 'Eth0' },
    ],
  };
}

function buildRs4Topology(): Topology {
  const sw1 = createDevice('sw1', 'l2-switch', 'SW1', 330, 200, 'S5820V2');
  const pc2 = createDevice('pc2', 'pc', 'PC_2', 140, 110);
  pc2.pcConfig = { ip: '192.168.1.1', mask: '255.255.255.0', gateway: '' };
  const pc3 = createDevice('pc3', 'pc', 'PC_3', 140, 200);
  pc3.pcConfig = { ip: '192.168.1.2', mask: '255.255.255.0', gateway: '' };
  const pc4 = createDevice('pc4', 'pc', 'PC_4', 140, 290);
  pc4.pcConfig = { ip: '192.168.1.3', mask: '255.255.255.0', gateway: '' };
  return {
    devices: { sw1, pc2, pc3, pc4 },
    links: [
      { id: 'l1', fromDeviceId: 'pc2', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'pc3', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/2' },
      { id: 'l3', fromDeviceId: 'pc4', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/3' },
    ],
  };
}

function buildRs5Topology(): Topology {
  const pc3 = createDevice('pc3', 'pc', 'PC_3', 100, 200);
  pc3.pcConfig = { ip: '192.168.1.3', mask: '255.255.255.0', gateway: '' };
  const sw1 = createDevice('sw1', 'l2-switch', 'SW1', 260, 200, 'S5820V2');
  const sw2 = createDevice('sw2', 'l2-switch', 'SW2', 450, 200, 'S5820V2');
  const pc4 = createDevice('pc4', 'pc', 'PC_4', 610, 200);
  pc4.pcConfig = { ip: '192.168.1.4', mask: '255.255.255.0', gateway: '' };
  return {
    devices: { pc3, sw1, sw2, pc4 },
    links: [
      { id: 'l1', fromDeviceId: 'pc3', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/3' },
      { id: 'l2', fromDeviceId: 'sw1', fromIf: 'GE0/0/1', toDeviceId: 'sw2', toIf: 'GE0/0/1' },
      { id: 'l3', fromDeviceId: 'sw1', fromIf: 'GE0/0/2', toDeviceId: 'sw2', toIf: 'GE0/0/2' },
      { id: 'l4', fromDeviceId: 'sw2', fromIf: 'GE0/0/3', toDeviceId: 'pc4', toIf: 'Eth0' },
    ],
  };
}

function buildRs6Topology(): Topology {
  const r1 = createDevice('r1', 'router', 'R1', 150, 200, 'MSR36-20');
  r1.interfaces['GE0/0/0'].ip = '192.168.1.254';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  const sw2 = createDevice('sw2', 'l2-switch', 'SW2', 350, 200, 'S5820V2');
  const pc3 = createDevice('pc3', 'pc', 'PC_3', 550, 130);
  const pc4 = createDevice('pc4', 'pc', 'PC_4', 550, 270);
  return {
    devices: { r1, sw2, pc3, pc4 },
    links: [
      { id: 'l1', fromDeviceId: 'r1', fromIf: 'GE0/0/0', toDeviceId: 'sw2', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'sw2', fromIf: 'GE0/0/2', toDeviceId: 'pc3', toIf: 'Eth0' },
      { id: 'l3', fromDeviceId: 'sw2', fromIf: 'GE0/0/3', toDeviceId: 'pc4', toIf: 'Eth0' },
    ],
  };
}

function buildRs7Topology(): Topology {
  const pc3 = createDevice('pc3', 'pc', 'PC_3', 120, 120);
  pc3.pcConfig = { ip: '192.168.1.1', mask: '255.255.255.0', gateway: '192.168.1.254' };
  const pc4 = createDevice('pc4', 'pc', 'PC_4', 120, 280);
  pc4.pcConfig = { ip: '192.168.2.1', mask: '255.255.255.0', gateway: '192.168.2.254' };
  const sw2 = createDevice('sw2', 'l2-switch', 'SW2', 320, 200, 'S5820V2');
  const r1 = createDevice('r1', 'router', 'R1', 530, 200, 'MSR36-20');
  return {
    devices: { pc3, pc4, sw2, r1 },
    links: [
      { id: 'l1', fromDeviceId: 'pc3', fromIf: 'Eth0', toDeviceId: 'sw2', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'pc4', fromIf: 'Eth0', toDeviceId: 'sw2', toIf: 'GE0/0/2' },
      { id: 'l3', fromDeviceId: 'sw2', fromIf: 'GE0/0/3', toDeviceId: 'r1', toIf: 'GE0/0/0' },
    ],
  };
}

function buildRs8Topology(): Topology {
  const pc2 = createDevice('pc2', 'pc', 'PC_2', 140, 120);
  pc2.pcConfig = { ip: '192.168.1.1', mask: '255.255.255.0', gateway: '192.168.1.254' };
  const pc3 = createDevice('pc3', 'pc', 'PC_3', 140, 280);
  pc3.pcConfig = { ip: '192.168.2.1', mask: '255.255.255.0', gateway: '192.168.2.254' };
  const sw1 = createDevice('sw1', 'l3-switch', 'SW1', 390, 200, 'S6850');
  return {
    devices: { pc2, pc3, sw1 },
    links: [
      { id: 'l1', fromDeviceId: 'pc2', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'pc3', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/2' },
    ],
  };
}

function buildRs9Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 80, 140);
  pc1.pcConfig = { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' };
  const r1 = createDevice('r1', 'router', 'R1', 210, 140, 'MSR36-20');
  r1.interfaces['GE0/0/0'].ip = '192.168.1.1';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '10.2.2.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const r2 = createDevice('r2', 'router', 'R2', 370, 140, 'MSR36-20');
  r2.interfaces['GE0/0/0'].ip = '10.2.2.2';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r2.interfaces['GE0/0/1'].ip = '10.3.3.2';
  r2.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const r3 = createDevice('r3', 'router', 'R3', 530, 140, 'MSR36-20');
  r3.interfaces['GE0/0/0'].ip = '10.3.3.3';
  r3.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r3.interfaces['GE0/0/1'].ip = '192.168.3.3';
  r3.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const pc8 = createDevice('pc8', 'pc', 'PC_8', 660, 140);
  pc8.pcConfig = { ip: '192.168.3.8', mask: '255.255.255.0', gateway: '192.168.3.3' };

  return {
    devices: { pc1, r1, r2, r3, pc8 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/0' },
      { id: 'l3', fromDeviceId: 'r2', fromIf: 'GE0/0/1', toDeviceId: 'r3', toIf: 'GE0/0/0' },
      { id: 'l4', fromDeviceId: 'r3', fromIf: 'GE0/0/1', toDeviceId: 'pc8', toIf: 'Eth0' },
    ],
  };
}

function buildRs10Topology(): Topology {
  const pc4 = createDevice('pc4', 'pc', 'PC_4', 90, 200);
  pc4.pcConfig = { ip: '172.16.0.4', mask: '255.255.255.0', gateway: '172.16.0.1' };

  const r1 = createDevice('r1', 'router', 'R1', 230, 200, 'MSR36-20');
  r1.interfaces['GE0/0/0'].ip = '172.16.0.1';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '192.168.1.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.0';
  r1.rip = { processId: 1, version: 2, summary: false, networks: ['172.16.0.0', '192.168.1.0'], silentInterfaces: ['GE0/0/0'] };

  const r2 = createDevice('r2', 'router', 'R2', 390, 200, 'MSR36-20');
  r2.interfaces['GE0/0/0'].ip = '192.168.1.2';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r2.interfaces['GE0/0/1'].ip = '192.168.2.2';
  r2.interfaces['GE0/0/1'].mask = '255.255.255.0';
  r2.rip = { processId: 1, version: 2, summary: false, networks: ['192.168.1.0', '192.168.2.0'], silentInterfaces: [] };

  const r3 = createDevice('r3', 'router', 'R3', 550, 200, 'MSR36-20');
  r3.interfaces['GE0/0/0'].ip = '192.168.2.3';
  r3.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r3.interfaces['GE0/0/1'].ip = '172.16.2.3';
  r3.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const pc6 = createDevice('pc6', 'pc', 'PC_6', 680, 200);
  pc6.pcConfig = { ip: '172.16.2.6', mask: '255.255.255.0', gateway: '172.16.2.3' };

  return {
    devices: { pc4, r1, r2, r3, pc6 },
    links: [
      { id: 'l1', fromDeviceId: 'pc4', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/0' },
      { id: 'l3', fromDeviceId: 'r2', fromIf: 'GE0/0/1', toDeviceId: 'r3', toIf: 'GE0/0/0' },
      { id: 'l4', fromDeviceId: 'r3', fromIf: 'GE0/0/1', toDeviceId: 'pc6', toIf: 'Eth0' },
    ],
  };
}

function buildRs11Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 80, 200);
  pc1.pcConfig = { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' };

  const r4 = createDevice('r4', 'router', 'R4', 200, 200, 'MSR36-20');
  r4.interfaces['GE0/0/0'].ip = '192.168.1.1';
  r4.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r4.interfaces['GE0/0/1'].ip = '100.3.3.4';
  r4.interfaces['GE0/0/1'].mask = '255.255.255.0';
  r4.ospf = {
    processId: 1,
    routerId: '4.4.4.4',
    networks: [
      { network: '192.168.1.0', wildcard: '0.0.0.255', area: '0.0.0.1' },
      { network: '100.3.3.0', wildcard: '0.0.0.255', area: '0.0.0.1' },
    ],
  };

  const r1 = createDevice('r1', 'router', 'R1', 330, 200, 'MSR36-20');
  r1.interfaces['GE0/0/0'].ip = '100.3.3.1';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '100.1.1.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.0';
  r1.ospf = {
    processId: 1,
    routerId: '1.1.1.1',
    networks: [
      { network: '100.3.3.0', wildcard: '0.0.0.255', area: '0.0.0.1' },
      { network: '100.1.1.0', wildcard: '0.0.0.255', area: '0.0.0.0' },
    ],
  };

  const r2 = createDevice('r2', 'router', 'R2', 460, 200, 'MSR36-20');
  r2.interfaces['GE0/0/0'].ip = '100.1.1.2';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r2.interfaces['GE0/0/1'].ip = '100.2.2.2';
  r2.interfaces['GE0/0/1'].mask = '255.255.255.0';
  r2.ospf = {
    processId: 1,
    routerId: '2.2.2.2',
    networks: [
      { network: '100.1.1.0', wildcard: '0.0.0.255', area: '0.0.0.0' },
      { network: '100.2.2.0', wildcard: '0.0.0.255', area: '0.0.0.0' },
    ],
  };

  const r3 = createDevice('r3', 'router', 'R3', 590, 200, 'MSR36-20');
  r3.interfaces['GE0/0/0'].ip = '100.2.2.3';
  r3.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r3.interfaces['GE0/0/1'].ip = '192.168.3.3';
  r3.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const pc2 = createDevice('pc2', 'pc', 'PC2', 710, 200);
  pc2.pcConfig = { ip: '192.168.3.10', mask: '255.255.255.0', gateway: '192.168.3.3' };

  return {
    devices: { pc1, r4, r1, r2, r3, pc2 },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r4', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r4', fromIf: 'GE0/0/1', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l3', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/0' },
      { id: 'l4', fromDeviceId: 'r2', fromIf: 'GE0/0/1', toDeviceId: 'r3', toIf: 'GE0/0/0' },
      { id: 'l5', fromDeviceId: 'r3', fromIf: 'GE0/0/1', toDeviceId: 'pc2', toIf: 'Eth0' },
    ],
  };
}

function buildRs12Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'PC1', 90, 130);
  pc1.pcConfig = { ip: '192.168.1.1', mask: '255.255.255.0', gateway: '192.168.1.254' };
  const pc2 = createDevice('pc2', 'pc', 'PC2', 90, 270);
  pc2.pcConfig = { ip: '192.168.1.2', mask: '255.255.255.0', gateway: '192.168.1.254' };

  const sw1 = createDevice('sw1', 'l2-switch', 'SW1', 230, 200, 'S5820V2');
  const r1 = createDevice('r1', 'router', 'R1', 380, 200, 'MSR36-20');
  r1.interfaces['GE0/0/0'].ip = '192.168.1.254';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '100.1.1.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.0';
  r1.staticRoutes.push({ destination: '192.168.3.0', mask: '255.255.255.0', nextHop: '100.1.1.2', preference: 60 });

  const r2 = createDevice('r2', 'router', 'R2', 530, 200, 'MSR36-20');
  r2.interfaces['GE0/0/0'].ip = '100.1.1.2';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r2.interfaces['GE0/0/1'].ip = '192.168.3.254';
  r2.interfaces['GE0/0/1'].mask = '255.255.255.0';
  r2.staticRoutes.push({ destination: '192.168.1.0', mask: '255.255.255.0', nextHop: '100.1.1.1', preference: 60 });

  const srv = createDevice('srv', 'pc', 'SERVER1', 670, 200);
  srv.pcConfig = { ip: '192.168.3.1', mask: '255.255.255.0', gateway: '192.168.3.254' };

  return {
    devices: { pc1, pc2, sw1, r1, r2, srv },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/1' },
      { id: 'l2', fromDeviceId: 'pc2', fromIf: 'Eth0', toDeviceId: 'sw1', toIf: 'GE0/0/2' },
      { id: 'l3', fromDeviceId: 'sw1', fromIf: 'GE0/0/3', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l4', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/0' },
      { id: 'l5', fromDeviceId: 'r2', fromIf: 'GE0/0/1', toDeviceId: 'srv', toIf: 'Eth0' },
    ],
  };
}

function buildRs13Topology(): Topology {
  const pca = createDevice('pca', 'pc', 'PCA', 120, 200);
  pca.pcConfig = { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.254' };

  const r1 = createDevice('r1', 'router', 'R1', 330, 200, 'MSR36-20');
  r1.interfaces['GE0/0/0'].ip = '192.168.1.254';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '100.1.1.1';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.0';

  const r2 = createDevice('r2', 'router', 'R2', 550, 200, 'MSR36-20');
  r2.interfaces['GE0/0/0'].ip = '100.1.1.2';
  r2.interfaces['GE0/0/0'].mask = '255.255.255.0';

  return {
    devices: { pca, r1, r2 },
    links: [
      { id: 'l1', fromDeviceId: 'pca', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'r2', toIf: 'GE0/0/0' },
    ],
  };
}

export const RS_PLUS_LABS: LabDefinition[] = [
  {
    id: 'rs-1',
    packId: 'rs',
    number: 1,
    title: 'IP/Telnet/FTP 基础',
    difficulty: '入门',
    summary: '对应 H3CNE-RS+ 第1-3篇：R1/R2 互联配置、开启 Telnet/FTP 服务与本地管理用户验证。',
    scenario:
      '为 R1 和 R2 配置 GE0/0 接口 IP（1.1.1.1/24 与 1.1.1.2/24），在 R2 上开启 Telnet 与 FTP 服务并创建管理级本地用户（wangdaye / 123456），验证两台设备互通。',
    createTopology: buildRs1Topology,
    checks: [
      {
        id: 'c1',
        label: 'R1 与 R2 的 GE0/0 配置 1.1.1.1/24 与 1.1.1.2/24 且物理 UP',
        verify: (topo, state) =>
          Boolean(
            topo.devices['r1']?.interfaces['GE0/0/0']?.ip === '1.1.1.1' &&
              topo.devices['r2']?.interfaces['GE0/0/0']?.ip === '1.1.1.2' &&
              state.interfaceUp['r1']?.['GE0/0/0'] &&
              state.interfaceUp['r2']?.['GE0/0/0']
          ),
      },
      {
        id: 'c2',
        label: 'R2 开启 telnet server / ftp server 并配置本地用户',
        verify: (topo) => {
          const r2 = topo.devices['r2'];
          return Boolean(
            r2?.telnetEnabled &&
              r2?.ftpEnabled &&
              Object.keys(r2?.localUsers ?? {}).length > 0
          );
        },
      },
      {
        id: 'c3',
        label: 'R1 成功 ping 通 R2 (1.1.1.2)',
        verify: (topo, state) => simulatePing(topo, state, 'r1', '1.1.1.2').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 R1，配置主机名与接口 IP',
        huawei: [],
        h3c: [
          'system-view               # 进入系统视图（可简写 sys）',
          'sysname R1                # 修改设备名称为 R1',
          'interface g0/0            # 进入千兆接口 G0/0',
          'ip address 1.1.1.1 24     # 配置 IP 地址，掩码 24 位（255.255.255.0）',
          'quit                      # 退出接口视图',
        ],
      },
      {
        title: '第 2 步：双击 R2，配置接口 IP 并开启 Telnet / FTP 服务',
        huawei: [],
        h3c: [
          'system-view',
          'sysname R2',
          'interface g0/0',
          'ip address 1.1.1.2 24',
          'quit',
          'telnet server enable      # 全局开启 Telnet 远程登录服务',
          'ftp server enable         # 全局开启 FTP 文件传输服务',
        ],
      },
      {
        title: '第 3 步：在 R2 创建管理级本地账号（用于 Telnet/FTP 登录）',
        huawei: [],
        h3c: [
          'local-user wangdaye class manage   # 创建管理类本地用户',
          'password simple 123456             # 设置明文密码 123456',
          'service-type telnet ftp            # 允许该用户使用 Telnet 和 FTP',
          'authorization-attribute user-role level-15  # 赋予最高管理权限',
          'quit',
        ],
      },
      {
        title: '第 4 步：在 R1 验证连通性与查看配置',
        huawei: [],
        h3c: [
          'return                    # 返回用户视图',
          'ping 1.1.1.2              # 测试能否通达 R2',
          'display ip interface brief  # 查看接口 IP 与物理/协议状态',
        ],
      },
    ],
  },
  {
    id: 'rs-2',
    packId: 'rs',
    number: 2,
    title: 'VLAN 与 Trunk 实验',
    difficulty: '基础',
    summary: '对应 H3CNE-RS+ 第4篇：2 台 S5820V2 划分 VLAN 10/20，配置 GE0/3 为 Trunk 实现跨机互通。',
    scenario:
      '还原课程第 4 篇拓扑：SW1 与 SW2 通过 GE0/3 互联。将 SW1/SW2 的 g1/0/1（PC_3、PC_5）划入 VLAN 10，g1/0/2（PC_4、PC_6）划入 VLAN 20，并将互联口 g1/0/3 配置为 Trunk 放行 VLAN 10 20。',
    createTopology: buildRs2Topology,
    checks: [
      {
        id: 'c1',
        label: 'SW1 与 SW2 均创建 VLAN 10 和 VLAN 20，端口划分正确',
        verify: (topo) => {
          const s1 = topo.devices['sw1'];
          const s2 = topo.devices['sw2'];
          return Boolean(
            s1?.vlans[10] && s1?.vlans[20] && s2?.vlans[10] && s2?.vlans[20] &&
            s1.interfaces['GE0/0/1']?.pvid === 10 && s1.interfaces['GE0/0/2']?.pvid === 20 &&
            s2.interfaces['GE0/0/1']?.pvid === 10 && s2.interfaces['GE0/0/2']?.pvid === 20
          );
        },
      },
      {
        id: 'c2',
        label: 'SW1 与 SW2 的 GE0/3 配置 Trunk 且放行 VLAN 10 20',
        verify: (topo) => {
          const p1 = topo.devices['sw1']?.interfaces['GE0/0/3'];
          const p2 = topo.devices['sw2']?.interfaces['GE0/0/3'];
          return Boolean(
            p1?.linkMode === 'trunk' && p1.allowedVlans.includes(10) && p1.allowedVlans.includes(20) &&
            p2?.linkMode === 'trunk' && p2.allowedVlans.includes(10) && p2.allowedVlans.includes(20)
          );
        },
      },
      {
        id: 'c3',
        label: 'PC_3 通 PC_5、PC_4 通 PC_6，且 PC_3 与 PC_4 隔离',
        verify: (topo, state) =>
          simulatePing(topo, state, 'pc3', '192.168.1.3').success &&
          simulatePing(topo, state, 'pc4', '192.168.1.4').success &&
          !simulatePing(topo, state, 'pc3', '192.168.1.2').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 SW1，创建 VLAN 10/20 并划入接入端口',
        huawei: [],
        h3c: [
          'system-view               # 进入系统视图',
          'vlan 10                   # 创建并进入 VLAN 10',
          'port g1/0/1               # 把接 PC_3 的 g1/0/1 划入 VLAN 10',
          'quit',
          'vlan 20                   # 创建并进入 VLAN 20',
          'port g1/0/2               # 把接 PC_4 的 g1/0/2 划入 VLAN 20',
          'quit',
        ],
      },
      {
        title: '第 2 步：在 SW1 上配置互联口 g1/0/3 为 Trunk',
        huawei: [],
        h3c: [
          'interface g1/0/3          # 进入连接 SW2 的互联端口',
          'port link-type trunk      # 将端口模式改为 Trunk 干道',
          'port trunk permit vlan 10 20  # 放行 VLAN 10 和 VLAN 20 通过',
          'quit',
        ],
      },
      {
        title: '第 3 步：双击 SW2，做完全相同的 VLAN 与 Trunk 配置',
        huawei: [],
        h3c: [
          'system-view',
          'vlan 10',
          'port g1/0/1               # 把接 PC_5 的端口划入 VLAN 10',
          'quit',
          'vlan 20',
          'port g1/0/2               # 把接 PC_6 的端口划入 VLAN 20',
          'quit',
          'interface g1/0/3',
          'port link-type trunk',
          'port trunk permit vlan 10 20',
          'quit',
        ],
      },
      {
        title: '第 4 步：在 PC_3 上验证同 VLAN 互通与跨 VLAN 隔离',
        huawei: [],
        h3c: [
          'ping 192.168.1.3          # 同在 VLAN 10 的 PC_5 应该能通',
          'ping 192.168.1.2          # 在 VLAN 20 的 PC_4 应该不通（已隔离）',
        ],
      },
    ],
  },
  {
    id: 'rs-3',
    packId: 'rs',
    number: 3,
    title: 'STP 生成树实验',
    difficulty: '基础',
    summary: '对应 H3CNE-RS+ 第5篇：4 台 S5820V2 环形拓扑，调优根桥优先级、端口开销与边缘端口。',
    scenario:
      '4 台交换机 SW1–SW4 组成环形拓扑。请把 SW1 设为根桥（stp priority 4096），调整 SW1 的 g1/0/2 开销为 1000，并将接终端的 SW1 g1/0/3、g1/0/4 配为边缘端口（stp edged-port）。',
    createTopology: buildRs3Topology,
    checks: [
      {
        id: 'c1',
        label: 'SW1 配置根桥优先级 stp priority 4096',
        verify: (topo) => topo.devices['sw1']?.stp?.priority === 4096,
      },
      {
        id: 'c2',
        label: 'SW1 的 g1/0/2 配置 stp cost 1000',
        verify: (topo) => topo.devices['sw1']?.interfaces['GE0/0/2']?.stpCost === 1000,
      },
      {
        id: 'c3',
        label: 'SW1 接 PC 的 g1/0/3 与 g1/0/4 启用 stp edged-port',
        verify: (topo) =>
          Boolean(
            topo.devices['sw1']?.interfaces['GE0/0/3']?.stpEdgedPort &&
              topo.devices['sw1']?.interfaces['GE0/0/4']?.stpEdgedPort
          ),
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 SW1，将 SW1 设为全局生成树根桥',
        huawei: [],
        h3c: [
          'system-view',
          'stp priority 4096         # 优先级越小越优先成为根桥（默认 32768）',
        ],
      },
      {
        title: '第 2 步：调整互联端口 g1/0/2 的 STP 路径开销',
        huawei: [],
        h3c: [
          'interface g1/0/2          # 进入连接 SW3 的端口',
          'stp cost 1000             # 手工修改端口 STP 开销值',
          'quit',
        ],
      },
      {
        title: '第 3 步：把连接 PC 的端口配置为边缘端口（跳过 30 秒等待）',
        huawei: [],
        h3c: [
          'interface g1/0/3          # 进入连接 PC_5 的端口',
          'stp edged-port            # 设为边缘端口，接终端立即转发',
          'quit',
          'interface g1/0/4          # 进入连接 PC_6 的端口',
          'stp edged-port',
          'quit',
        ],
      },
      {
        title: '第 4 步：查看 STP 状态摘要验证配置',
        huawei: [],
        h3c: [
          'display stp brief         # 查看各端口角色、状态与边缘端口标记',
          'display stp               # 查看根桥 ID 与本桥优先级',
        ],
      },
    ],
  },
  {
    id: 'rs-4',
    packId: 'rs',
    number: 4,
    title: '交换机端口隔离实验',
    difficulty: '基础',
    summary: '对应 H3CNE-RS+ 第6篇：同一交换机同网段主机通过 port-isolate group 实现二层隔离。',
    scenario:
      'PC_2 (192.168.1.1)、PC_3 (192.168.1.2)、PC_4 (192.168.1.3) 同接在 SW1 的 VLAN 1 中。请创建 port-isolate group 1 并将 g1/0/1 与 g1/0/2 加入隔离组，使 PC_2 与 PC_3 互相隔离，同时都能访问未隔离的 PC_4。',
    createTopology: buildRs4Topology,
    checks: [
      {
        id: 'c1',
        label: 'SW1 创建隔离组 1 并将 g1/0/1、g1/0/2 加入 port-isolate enable group 1',
        verify: (topo) => {
          const sw = topo.devices['sw1'];
          return Boolean(
            sw?.interfaces['GE0/0/1']?.isolateGroup === 1 &&
              sw?.interfaces['GE0/0/2']?.isolateGroup === 1
          );
        },
      },
      {
        id: 'c2',
        label: 'PC_2 与 PC_3 二层隔离（互 ping 不通），且都能 ping 通 PC_4',
        verify: (topo, state) =>
          !simulatePing(topo, state, 'pc2', '192.168.1.2').success &&
          simulatePing(topo, state, 'pc2', '192.168.1.3').success &&
          simulatePing(topo, state, 'pc3', '192.168.1.3').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 SW1，全局创建端口隔离组 1',
        huawei: [],
        h3c: [
          'system-view',
          'port-isolate group 1      # 创建端口隔离组 1',
        ],
      },
      {
        title: '第 2 步：将需要互相隔离的端口加入隔离组 1',
        huawei: [],
        h3c: [
          'interface g1/0/1          # 进入连接 PC_2 的端口',
          'port-isolate enable group 1  # 开启端口隔离',
          'quit',
          'interface g1/0/2          # 进入连接 PC_3 的端口',
          'port-isolate enable group 1',
          'quit',
        ],
      },
      {
        title: '第 3 步：在 PC_2 终端验证同网段隔离效果',
        huawei: [],
        h3c: [
          'ping 192.168.1.2          # PC_2 与 PC_3 同在隔离组，应该不通',
          'ping 192.168.1.3          # PC_4 未加入隔离组，应该能通',
        ],
      },
    ],
  },
  {
    id: 'rs-5',
    packId: 'rs',
    number: 5,
    title: '链路聚合实验',
    difficulty: '基础',
    summary: '对应 H3CNE-RS+ 第7篇：SW1 与 SW2 双链路配置 Bridge-Aggregation 1，实现带宽叠加与链路冗余。',
    scenario:
      'SW1 与 SW2 之间通过 g1/0/1 与 g1/0/2 双链路直连。请在两端创建 Bridge-Aggregation 1 并将 g1/0/1、g1/0/2 加入聚合组 1，使 PC_3 与 PC_4 互通且可用 display link-aggregation verbose 查看聚合状态。',
    createTopology: buildRs5Topology,
    checks: [
      {
        id: 'c1',
        label: 'SW1 与 SW2 均创建 Bridge-Aggregation 1',
        verify: (topo) =>
          Boolean(topo.devices['sw1']?.interfaces['BAGG1'] && topo.devices['sw2']?.interfaces['BAGG1']),
      },
      {
        id: 'c2',
        label: '两端 g1/0/1 与 g1/0/2 均加入 port link-aggregation group 1',
        verify: (topo) => {
          const s1 = topo.devices['sw1'];
          const s2 = topo.devices['sw2'];
          return Boolean(
            s1?.interfaces['GE0/0/1']?.aggGroup === 1 &&
              s1?.interfaces['GE0/0/2']?.aggGroup === 1 &&
              s2?.interfaces['GE0/0/1']?.aggGroup === 1 &&
              s2?.interfaces['GE0/0/2']?.aggGroup === 1
          );
        },
      },
      {
        id: 'c3',
        label: 'PC_3 成功 ping 通 PC_4',
        verify: (topo, state) => simulatePing(topo, state, 'pc3', '192.168.1.4').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 SW1，创建二层聚合接口并放行 VLAN',
        huawei: [],
        h3c: [
          'system-view',
          'interface Bridge-Aggregation 1  # 创建二层聚合接口 1',
          'port link-type trunk            # 聚合口设为 Trunk',
          'port trunk permit vlan all      # 放行所有 VLAN',
          'quit',
        ],
      },
      {
        title: '第 2 步：在 SW1 上将两条物理链路加入聚合组 1',
        huawei: [],
        h3c: [
          'interface g1/0/1                # 进入第一条物理链路',
          'port link-aggregation group 1   # 加入聚合组 1',
          'quit',
          'interface g1/0/2                # 进入第二条物理链路',
          'port link-aggregation group 1',
          'quit',
        ],
      },
      {
        title: '第 3 步：双击 SW2，做完全相同的聚合配置',
        huawei: [],
        h3c: [
          'system-view',
          'interface Bridge-Aggregation 1',
          'port link-type trunk',
          'port trunk permit vlan all',
          'quit',
          'interface g1/0/1',
          'port link-aggregation group 1',
          'quit',
          'interface g1/0/2',
          'port link-aggregation group 1',
          'quit',
        ],
      },
      {
        title: '第 4 步：查看聚合状态并测试端到端连通性',
        huawei: [],
        h3c: [
          'display link-aggregation verbose  # 查看成员口是否为 S (Selected)',
          '# 切换到 PC_3 终端验证：',
          'ping 192.168.1.4',
        ],
      },
    ],
  },
  {
    id: 'rs-6',
    packId: 'rs',
    number: 6,
    title: 'DHCP 地址池实验',
    difficulty: '基础',
    summary: '对应 H3CNE-RS+ 第9篇：路由器开启 DHCP 服务、配置地址池与保留地址段，PC 自动获取 IP。',
    scenario:
      'R1 的 GE0/0 已配置 192.168.1.254/24，通过 SW2 连接 PC_3 与 PC_4。请在 R1 上开启 dhcp enable、创建 192.168.1.0/24 地址池、排除 192.168.1.10~20 保留地址，并让 PC_3、PC_4 执行 ipconfig dhcp 获取地址后 ping 通网关。',
    createTopology: buildRs6Topology,
    checks: [
      {
        id: 'c1',
        label: 'R1 开启 DHCP 并配置 192.168.1.0/24 地址池（网关 192.168.1.254）',
        verify: (topo) => {
          const r1 = topo.devices['r1'];
          const pools = Object.values(r1?.dhcpPools || {});
          return Boolean(
            r1?.dhcpEnabled &&
              pools.some((p) => p.network === '192.168.1.0' && p.gateway === '192.168.1.254')
          );
        },
      },
      {
        id: 'c2',
        label: 'R1 配置 dhcp server forbidden-ip 排除保留地址',
        verify: (topo) => (topo.devices['r1']?.dhcpForbidden?.length ?? 0) > 0,
      },
      {
        id: 'c3',
        label: 'PC_3 与 PC_4 通过 DHCP 获取 IP 并成功 ping 通 192.168.1.254',
        verify: (topo, state) =>
          Boolean(
            state.dhcpLeases['pc3']?.ip &&
              state.dhcpLeases['pc4']?.ip &&
              simulatePing(topo, state, 'pc3', '192.168.1.254').success
          ),
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 R1，全局开启 DHCP 并创建地址池 1',
        huawei: [],
        h3c: [
          'system-view',
          'dhcp enable                           # 全局开启 DHCP 服务',
          'dhcp server ip-pool 1                 # 创建名为 1 的地址池',
          'network 192.168.1.0 mask 255.255.255.0  # 指定分配的网段与掩码',
          'gateway-list 192.168.1.254            # 指定下发给客户端的网关',
          'dns-list 202.103.24.68 202.103.0.117  # 指定下发给客户端的 DNS',
          'quit',
        ],
      },
      {
        title: '第 2 步：配置不参与自动分配的保留地址段',
        huawei: [],
        h3c: [
          'dhcp server forbidden-ip 192.168.1.10 192.168.1.20  # 保留 10~20 不分配',
          'display dhcp server pool              # 查看地址池配置是否生效',
        ],
      },
      {
        title: '第 3 步：分别双击 PC_3 和 PC_4，启用 DHCP 并测试连通性',
        huawei: [],
        h3c: [
          'ipconfig dhcp             # 切换为 DHCP 自动获取 IP',
          'ipconfig                  # 查看分到的 IP（应避开 10~20）',
          'ping 192.168.1.254        # 测试能否 ping 通网关 R1',
        ],
      },
    ],
  },
  {
    id: 'rs-7',
    packId: 'rs',
    number: 7,
    title: '单臂路由实验',
    difficulty: '基础',
    summary: '对应 H3CNE-RS+ 第12篇：SW2 划分 VLAN 10/20 与 Trunk，R1 创建子接口终结 802.1Q。',
    scenario:
      'PC_3 (192.168.1.1/24, VLAN 10) 与 PC_4 (192.168.2.1/24, VLAN 20) 接在 SW2 上，上联 R1 GE0/0。请在 SW2 配 VLAN 与 Trunk，在 R1 创建子接口 g0/0.1 (192.168.1.254) 与 g0/0.2 (192.168.2.254) 实现互通。',
    createTopology: buildRs7Topology,
    checks: [
      {
        id: 'c1',
        label: 'SW2 创建 VLAN 10/20 并配 g1/0/3 为 Trunk 放行 10 20',
        verify: (topo) => {
          const sw = topo.devices['sw2'];
          const p3 = sw?.interfaces['GE0/0/3'];
          return Boolean(
            sw?.vlans[10] && sw?.vlans[20] &&
            sw.interfaces['GE0/0/1']?.pvid === 10 &&
            sw.interfaces['GE0/0/2']?.pvid === 20 &&
            p3?.linkMode === 'trunk' && p3.allowedVlans.includes(10) && p3.allowedVlans.includes(20)
          );
        },
      },
      {
        id: 'c2',
        label: 'R1 配好子接口 g0/0.1 (192.168.1.254) 与 g0/0.2 (192.168.2.254)',
        verify: (topo, state) => {
          const r1 = topo.devices['r1'];
          return Boolean(
            r1?.interfaces['GE0/0/0.1']?.vlanTag === 10 &&
              r1?.interfaces['GE0/0/0.1']?.ip === '192.168.1.254' &&
              state.interfaceUp['r1']?.['GE0/0/0.1'] &&
              r1?.interfaces['GE0/0/0.2']?.vlanTag === 20 &&
              r1?.interfaces['GE0/0/0.2']?.ip === '192.168.2.254' &&
              state.interfaceUp['r1']?.['GE0/0/0.2']
          );
        },
      },
      {
        id: 'c3',
        label: 'PC_3 与 PC_4 跨 VLAN 互 ping 成功',
        verify: (topo, state) => simulatePing(topo, state, 'pc3', '192.168.2.1').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 SW2，创建 VLAN 10/20 并划分端口',
        huawei: [],
        h3c: [
          'system-view',
          'vlan 10',
          'port g1/0/1               # 接 PC_3',
          'quit',
          'vlan 20',
          'port g1/0/2               # 接 PC_4',
          'quit',
        ],
      },
      {
        title: '第 2 步：将 SW2 连接路由器的 g1/0/3 设为 Trunk',
        huawei: [],
        h3c: [
          'interface g1/0/3',
          'port link-type trunk',
          'port trunk permit vlan 10 20',
          'quit',
        ],
      },
      {
        title: '第 3 步：双击 R1，创建子接口并配置 802.1Q 终结与网关 IP',
        huawei: [],
        h3c: [
          'system-view',
          'interface g0/0.1          # 创建子接口 1（对应 VLAN 10）',
          'vlan-type dot1q vid 10    # 终结 VLAN 10 标签',
          'ip address 192.168.1.254 24',
          'quit',
          'interface g0/0.2          # 创建子接口 2（对应 VLAN 20）',
          'vlan-type dot1q vid 20    # 终结 VLAN 20 标签',
          'ip address 192.168.2.254 24',
          'quit',
        ],
      },
      {
        title: '第 4 步：验证跨 VLAN 路由通信',
        huawei: [],
        h3c: [
          '# 切换到 PC_3 终端执行：',
          'ping 192.168.2.1          # 跨 VLAN 访问 PC_4，首次丢 1 个 ARP 包后通',
        ],
      },
    ],
  },
  {
    id: 'rs-8',
    packId: 'rs',
    number: 8,
    title: '三层交换实验',
    difficulty: '基础',
    summary: '对应 H3CNE-RS+ 第13篇：在三层交换机上配置 Vlan-interface 10/20 实现跨网段互通。',
    scenario:
      'PC_2 (192.168.1.1) 与 PC_3 (192.168.2.1) 接在三层交换机 SW1 上。请划入 VLAN 10/20 并配置 Vlan-interface 10 (192.168.1.254/24) 和 Vlan-interface 20 (192.168.2.254/24) 打通路由。',
    createTopology: buildRs8Topology,
    checks: [
      {
        id: 'c1',
        label: 'SW1 创建 VLAN 10/20 并将 g1/0/1、g1/0/2 分别划入',
        verify: (topo) => {
          const sw = topo.devices['sw1'];
          return Boolean(
            sw?.vlans[10] && sw?.vlans[20] &&
            sw.interfaces['GE0/0/1']?.pvid === 10 &&
            sw.interfaces['GE0/0/2']?.pvid === 20
          );
        },
      },
      {
        id: 'c2',
        label: '配置 Vlan-interface 10 (192.168.1.254) 和 20 (192.168.2.254)',
        verify: (topo, state) =>
          Boolean(
            topo.devices['sw1']?.interfaces['Vlanif10']?.ip === '192.168.1.254' &&
              topo.devices['sw1']?.interfaces['Vlanif20']?.ip === '192.168.2.254' &&
              state.interfaceUp['sw1']?.['Vlanif10'] &&
              state.interfaceUp['sw1']?.['Vlanif20']
          ),
      },
      {
        id: 'c3',
        label: 'PC_2 与 PC_3 跨网段互通成功',
        verify: (topo, state) => simulatePing(topo, state, 'pc2', '192.168.2.1').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 SW1，创建 VLAN 10/20 并划分接入端口',
        huawei: [],
        h3c: [
          'system-view',
          'vlan 10',
          'port g1/0/1               # 接 PC_2',
          'quit',
          'vlan 20',
          'port g1/0/2               # 接 PC_3',
          'quit',
        ],
      },
      {
        title: '第 2 步：创建三层虚接口 Vlan-interface 作为网关',
        huawei: [],
        h3c: [
          'interface Vlan-interface 10  # 进入 VLAN 10 三层虚接口',
          'ip address 192.168.1.254 24  # 作为 VLAN 10 网关',
          'quit',
          'interface Vlan-interface 20  # 进入 VLAN 20 三层虚接口',
          'ip address 192.168.2.254 24  # 作为 VLAN 20 网关',
          'quit',
        ],
      },
      {
        title: '第 3 步：查看三层路由表并验证跨网段互通',
        huawei: [],
        h3c: [
          'display ip routing-table     # 应看到 192.168.1.0/24 和 192.168.2.0/24 直连路由',
          '# 切换到 PC_2 终端测试：',
          'ping 192.168.2.1',
        ],
      },
    ],
  },
  {
    id: 'rs-9',
    packId: 'rs',
    number: 9,
    title: '静态路由实验',
    difficulty: '基础',
    summary: '对应 H3CNE-RS+ 第14篇：多路由器串联环境下逐台规划正反向静态路由。',
    scenario:
      'PC1 (192.168.1.10) 经 R1 — R2 — R3 连接到 PC_8 (192.168.3.8)。各接口 IP 已就绪（10.2.2.0/24、10.3.3.0/24），请在 R1、R2、R3 上逐台配置静态路由打通全网。',
    createTopology: buildRs9Topology,
    checks: [
      {
        id: 'c1',
        label: 'R1 配有去往 192.168.3.0/24 的静态路由 (10.2.2.2)',
        verify: (_t, s) =>
          (s.routingTables['r1'] || []).some(
            (r) => r.active && r.protocol === 'Static' && r.destination === '192.168.3.0' && r.nextHop === '10.2.2.2'
          ),
      },
      {
        id: 'c2',
        label: 'R2 配有去往 192.168.1.0/24 与 192.168.3.0/24 的静态路由',
        verify: (_t, s) =>
          (s.routingTables['r2'] || []).some((r) => r.active && r.destination === '192.168.1.0') &&
          (s.routingTables['r2'] || []).some((r) => r.active && r.destination === '192.168.3.0'),
      },
      {
        id: 'c3',
        label: 'R3 配好回程路由且 PC1 成功 ping 通 PC_8 (192.168.3.8)',
        verify: (topo, state) => simulatePing(topo, state, 'pc1', '192.168.3.8').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 R1，配置去往 PC_8 网段的静态路由',
        huawei: [],
        h3c: [
          'system-view',
          'ip route-static 192.168.3.0 24 10.2.2.2  # 下一跳指向 R2',
        ],
      },
      {
        title: '第 2 步：双击 R2，配置去往左右两侧网段的静态路由',
        huawei: [],
        h3c: [
          'system-view',
          'ip route-static 192.168.1.0 24 10.2.2.1  # 回程指向 R1',
          'ip route-static 192.168.3.0 24 10.3.3.3  # 去程指向 R3',
        ],
      },
      {
        title: '第 3 步：双击 R3，配置回程静态路由（新手最常漏配！）',
        huawei: [],
        h3c: [
          'system-view',
          'ip route-static 192.168.1.0 24 10.3.3.2  # 回程指向 R2',
        ],
      },
      {
        title: '第 4 步：在 PC1 上测试端到端连通性',
        huawei: [],
        h3c: [
          'ping 192.168.3.8          # 应能顺利收到回复',
          'tracert 192.168.3.8       # 观察经过 R1 -> R2 -> R3 的逐跳路径',
        ],
      },
    ],
  },
  {
    id: 'rs-10',
    packId: 'rs',
    number: 10,
    title: 'RIP v2 动态路由实验',
    difficulty: '基础',
    summary: '对应 H3CNE-RS+ 第15篇：启用 RIP version 2、关闭自动聚合、配置静默接口学习路由。',
    scenario:
      'R1 和 R2 已配置 RIP v2。请在 R3 上开启 rip 1、指定 version 2、执行 undo summary，宣告 192.168.2.0 与 172.16.0.0（并将接 PC_6 的 g0/1 设为 silent-interface），打通 PC_4 与 PC_6。',
    createTopology: buildRs10Topology,
    checks: [
      {
        id: 'c1',
        label: 'R3 开启 RIP v2 并宣告 192.168.2.0 与 172.16.0.0 网段',
        verify: (topo) => {
          const rip = topo.devices['r3']?.rip;
          return Boolean(
            rip && rip.version === 2 && rip.networks.length >= 2
          );
        },
      },
      {
        id: 'c2',
        label: 'R3 通过 RIP 学到 172.16.0.0/24 路由',
        verify: (_t, s) =>
          (s.routingTables['r3'] || []).some(
            (r) => r.active && r.protocol === 'RIP' && r.destination === '172.16.0.0'
          ),
      },
      {
        id: 'c3',
        label: 'PC_4 (172.16.0.4) 成功 ping 通 PC_6 (172.16.2.6)',
        verify: (topo, state) => simulatePing(topo, state, 'pc4', '172.16.2.6').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 R3，启动 RIP 进程并切换为 RIP v2',
        huawei: [],
        h3c: [
          'system-view',
          'rip 1                    # 创建并进入 RIP 进程 1',
          'version 2                # 指定 RIP v2（支持无类掩码）',
          'undo summary             # 关闭自动路由聚合（必敲习惯）',
        ],
      },
      {
        title: '第 2 步：在 R3 上宣告直连主类网段并设置静默接口',
        huawei: [],
        h3c: [
          'network 192.168.2.0      # 宣告与 R2 互联的网段',
          'network 172.16.0.0       # 宣告业务网段（RIP 按主类宣告）',
          'silent-interface g0/1    # 接 PC_6 的接口只收不发 RIP 报文',
          'quit',
        ],
      },
      {
        title: '第 3 步：查看路由表并验证跨网段通信',
        huawei: [],
        h3c: [
          'display ip routing-table  # 确认通过 RIP 学到 172.16.0.0/24',
          '# 切换到 PC_4 终端验证：',
          'ping 172.16.2.6',
        ],
      },
    ],
  },
  {
    id: 'rs-11',
    packId: 'rs',
    number: 11,
    title: 'OSPF 多区域实验',
    difficulty: '进阶',
    summary: '对应 H3CNE-RS+ 第16篇：R4–R1(ABR)–R2–R3 跨 Area 1 与 Area 0 的多区域 OSPF 互联。',
    scenario:
      'R4、R1（Area 1/Area 0 ABR）、R2（Area 0）已配置好 OSPF。请在 R3 上开启 ospf 1 router-id 3.3.3.3，将 100.2.2.0/24 与 192.168.3.0/24 宣告进 Area 0，实现全网互通。',
    createTopology: buildRs11Topology,
    checks: [
      {
        id: 'c1',
        label: 'R3 与 R2 建立 Full 状态 OSPF 邻居 (Area 0.0.0.0)',
        verify: (_t, s) =>
          (s.ospfNeighbors['r3'] || []).some((n) => n.state === 'Full' && n.area === '0.0.0.0'),
      },
      {
        id: 'c2',
        label: 'R3 通过 OSPF 学到 Area 1 的 192.168.1.0/24 路由',
        verify: (_t, s) =>
          (s.routingTables['r3'] || []).some(
            (r) => r.active && r.protocol === 'OSPF' && r.destination === '192.168.1.0'
          ),
      },
      {
        id: 'c3',
        label: 'PC1 与 PC2 跨 OSPF 区域互通成功',
        verify: (topo, state) => simulatePing(topo, state, 'pc1', '192.168.3.10').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 R3，启动 OSPF 进程并指定 Router-ID',
        huawei: [],
        h3c: [
          'system-view',
          'ospf 1 router-id 3.3.3.3  # 建议手工指定稳定的 Router-ID',
        ],
      },
      {
        title: '第 2 步：进入骨干区域 Area 0 并用反掩码宣告网段',
        huawei: [],
        h3c: [
          'area 0                    # 进入骨干区域 0.0.0.0',
          'network 100.2.2.0 0.0.0.255   # 宣告与 R2 互联的网段',
          'network 192.168.3.0 0.0.0.255 # 宣告业务网段',
          'quit',
          'quit',
        ],
      },
      {
        title: '第 3 步：检查 OSPF 邻居与路由表，验证跨区互通',
        huawei: [],
        h3c: [
          'display ospf peer         # 确认与 2.2.2.2 的状态为 Full',
          'display ip routing-table  # 确认学到 Area 1 的 192.168.1.0/24',
          '# 切换到 PC1 终端验证：',
          'ping 192.168.3.10',
        ],
      },
    ],
  },
  {
    id: 'rs-12',
    packId: 'rs',
    number: 12,
    title: 'ACL 包过滤实验',
    difficulty: '进阶',
    summary: '对应 H3CNE-RS+ 第17篇：在 R1 配置基本/高级 ACL 并在接口应用 packet-filter 精准控制访问。',
    scenario:
      'PC1 (192.168.1.1) 与 PC2 (192.168.1.2) 目前都能访问 SERVER1 (192.168.3.1)。请在 R1 创建基本 ACL 2000：禁止 PC1 (192.168.1.1 0) 访问，放行其余（rule permit source any），并应用到 R1 的 g0/0 inbound。',
    createTopology: buildRs12Topology,
    checks: [
      {
        id: 'c1',
        label: 'R1 创建 ACL 2000（deny 192.168.1.1 + permit any）',
        verify: (topo) => {
          const rules = topo.devices['r1']?.acls[2000] || [];
          return (
            rules.some((r) => r.action === 'deny' && r.source === '192.168.1.1') &&
            rules.some((r) => r.action === 'permit')
          );
        },
      },
      {
        id: 'c2',
        label: 'R1 的 g0/0 接口应用 packet-filter 2000 inbound',
        verify: (topo) =>
          (topo.devices['r1']?.interfaces['GE0/0/0']?.packetFilters || []).some(
            (f) => f.acl === 2000 && f.direction === 'inbound'
          ),
      },
      {
        id: 'c3',
        label: 'PC1 被拦截无法 ping 通 SERVER1，PC2 仍可正常访问 SERVER1',
        verify: (topo, state) =>
          !simulatePing(topo, state, 'pc1', '192.168.3.1').success &&
          simulatePing(topo, state, 'pc2', '192.168.3.1').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 R1，创建基本 ACL 2000 规则',
        huawei: [],
        h3c: [
          'system-view',
          'acl basic 2000                  # 创建基本 ACL 2000（编号 2000~2999）',
          'rule deny source 192.168.1.1 0  # 拒绝 PC1（通配符 0 表示精确匹配）',
          'rule permit source any          # 显式放行其他主机（防误伤 PC2）',
          'quit',
        ],
      },
      {
        title: '第 2 步：将 ACL 2000 应用到 R1 入接口 g0/0',
        huawei: [],
        h3c: [
          'interface g0/0                  # 进入连接内网交换机的接口',
          'packet-filter 2000 inbound      # 在入方向调用包过滤规则',
          'quit',
        ],
      },
      {
        title: '第 3 步：分别在 PC1 和 PC2 上验证过滤效果',
        huawei: [],
        h3c: [
          '# 在 PC1 终端执行：',
          'ping 192.168.3.1                # 应被 ACL 拦截失败',
          '# 在 PC2 终端执行：',
          'ping 192.168.3.1                # 应正常通信',
        ],
      },
    ],
  },
  {
    id: 'rs-13',
    packId: 'rs',
    number: 13,
    title: 'NAT 地址转换实验',
    difficulty: '进阶',
    summary: '对应 H3CNE-RS+ 第18篇：在出口路由器 R1 配置 ACL 2000 与地址池/Easy IP NAT 访问公网。',
    scenario:
      '私网 PCA (192.168.1.10) 想访问公网 R2 (100.1.1.2)，但 R2 无私网回程路由。请在 R1 配置基本 ACL 2000 允许 192.168.1.0/24，并在公网口 g0/1 启用 nat outbound 2000（或配合 address-group 1）打通访问。',
    createTopology: buildRs13Topology,
    checks: [
      {
        id: 'c1',
        label: 'R1 创建 ACL 2000 允许内网网段',
        verify: (topo) => (topo.devices['r1']?.acls[2000] || []).some((r) => r.action === 'permit'),
      },
      {
        id: 'c2',
        label: 'R1 的 g0/1 配置 nat outbound 2000',
        verify: (topo) => topo.devices['r1']?.interfaces['GE0/0/1']?.natOutboundAcl === 2000,
      },
      {
        id: 'c3',
        label: 'PCA 经 NAT 转换成功 ping 通公网 R2 (100.1.1.2)',
        verify: (topo, state) => simulatePing(topo, state, 'pca', '100.1.1.2').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 R1，创建 ACL 2000 匹配允许转换的私网网段',
        huawei: [],
        h3c: [
          'system-view',
          'acl basic 2000',
          'rule permit source 192.168.1.0 0.0.0.255  # 匹配私网 PCA 网段',
          'quit',
        ],
      },
      {
        title: '第 2 步：在 R1 公网出接口 g0/1 启用 Easy IP NAT',
        huawei: [],
        h3c: [
          'interface g0/1            # 进入连接公网 R2 的接口',
          'nat outbound 2000         # 将源 IP 转换为公网接口地址',
          'quit',
        ],
      },
      {
        title: '第 3 步：查看 NAT 配置并在 PCA 验证访问公网',
        huawei: [],
        h3c: [
          'display nat               # 确认 g0/1 已绑定 nat outbound 2000',
          '# 切换到 PCA 终端测试：',
          'ping 100.1.1.2            # 可在左侧观察到 NAT 转换过程',
        ],
      },
    ],
  },
];

/* ============================================================================
 * 2. H3CNE-Security 安全方向课程实验 (对齐 dengfm.com)
 * ============================================================================ */

function buildSec1Topology(): Topology {
  const pc1 = createDevice('pc1', 'pc', 'Win7-1', 110, 200);
  pc1.pcConfig = { ip: '192.168.101.10', mask: '255.255.255.0', gateway: '192.168.101.254' };
  const r1 = createDevice('r1', 'router', 'R1', 330, 200, 'MSR36-20');
  r1.interfaces['GE0/0/0'].ip = '192.168.101.254';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '100.1.1.2';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.0';
  const isp = createDevice('isp', 'router', 'Internet', 550, 200, 'MSR36-20');
  isp.interfaces['GE0/0/0'].ip = '100.1.1.1';
  isp.interfaces['GE0/0/0'].mask = '255.255.255.0';
  return {
    devices: { pc1, r1, isp },
    links: [
      { id: 'l1', fromDeviceId: 'pc1', fromIf: 'Eth0', toDeviceId: 'r1', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'r1', fromIf: 'GE0/0/1', toDeviceId: 'isp', toIf: 'GE0/0/0' },
    ],
  };
}

function buildSec2Topology(): Topology {
  const win7 = createDevice('win7', 'pc', 'Win7-1', 90, 200);
  win7.pcConfig = { ip: '192.168.101.10', mask: '255.255.255.0', gateway: '192.168.101.254' };
  const sw = createDevice('sw', 'l3-switch', 'SW', 230, 200, 'S6850');
  sw.vlans[10] = { id: 10 };
  sw.vlans[30] = { id: 30 };
  sw.interfaces['GE0/0/2'].linkMode = 'access';
  sw.interfaces['GE0/0/2'].pvid = 10;
  sw.interfaces['GE0/0/1'].linkMode = 'access';
  sw.interfaces['GE0/0/1'].pvid = 30;
  sw.interfaces['Vlanif10'] = { name: 'Vlanif10', kind: 'vlanif', adminUp: true, linkMode: 'route', pvid: 10, allowedVlans: [], vlanTag: 10, ip: '192.168.101.254', mask: '255.255.255.0' };
  sw.interfaces['Vlanif30'] = { name: 'Vlanif30', kind: 'vlanif', adminUp: true, linkMode: 'route', pvid: 30, allowedVlans: [], vlanTag: 30, ip: '10.1.1.2', mask: '255.255.255.0' };
  sw.staticRoutes.push({ destination: '0.0.0.0', mask: '0.0.0.0', nextHop: '10.1.1.1', preference: 60 });

  const fw = createDevice('fw', 'firewall', 'FW', 400, 200, 'F1060');
  fw.interfaces['GE0/0/0'].ip = '10.1.1.1';
  fw.interfaces['GE0/0/0'].mask = '255.255.255.0';
  fw.interfaces['GE0/0/2'].ip = '100.1.1.2';
  fw.interfaces['GE0/0/2'].mask = '255.255.255.0';

  const isp = createDevice('isp', 'router', 'Internet', 580, 200, 'MSR36-20');
  isp.interfaces['GE0/0/0'].ip = '100.1.1.1';
  isp.interfaces['GE0/0/0'].mask = '255.255.255.0';
  isp.staticRoutes.push({ destination: '192.168.101.0', mask: '255.255.255.0', nextHop: '100.1.1.2', preference: 60 });

  return {
    devices: { win7, sw, fw, isp },
    links: [
      { id: 'l1', fromDeviceId: 'win7', fromIf: 'Eth0', toDeviceId: 'sw', toIf: 'GE0/0/2' },
      { id: 'l2', fromDeviceId: 'sw', fromIf: 'GE0/0/1', toDeviceId: 'fw', toIf: 'GE0/0/0' },
      { id: 'l3', fromDeviceId: 'fw', fromIf: 'GE0/0/2', toDeviceId: 'isp', toIf: 'GE0/0/0' },
    ],
  };
}

function buildSec3Topology(): Topology {
  const win7 = createDevice('win7', 'pc', 'Win7-1', 90, 200);
  win7.pcConfig = { ip: '192.168.101.10', mask: '255.255.255.0', gateway: '192.168.101.254' };
  const sw = createDevice('sw', 'l3-switch', 'SW', 230, 200, 'S6850');
  sw.vlans[10] = { id: 10 };
  sw.vlans[30] = { id: 30 };
  sw.interfaces['GE0/0/2'].linkMode = 'access';
  sw.interfaces['GE0/0/2'].pvid = 10;
  sw.interfaces['GE0/0/1'].linkMode = 'access';
  sw.interfaces['GE0/0/1'].pvid = 30;
  sw.interfaces['Vlanif10'] = { name: 'Vlanif10', kind: 'vlanif', adminUp: true, linkMode: 'route', pvid: 10, allowedVlans: [], vlanTag: 10, ip: '192.168.101.254', mask: '255.255.255.0' };
  sw.interfaces['Vlanif30'] = { name: 'Vlanif30', kind: 'vlanif', adminUp: true, linkMode: 'route', pvid: 30, allowedVlans: [], vlanTag: 30, ip: '10.1.1.2', mask: '255.255.255.0' };
  sw.staticRoutes.push({ destination: '0.0.0.0', mask: '0.0.0.0', nextHop: '10.1.1.1', preference: 60 });

  const fw = createDevice('fw', 'firewall', 'FW', 390, 200, 'F1060');
  const r1 = createDevice('r1', 'router', 'R1', 550, 200, 'MSR36-20');
  r1.interfaces['GE0/0/0'].ip = '10.1.1.1';
  r1.interfaces['GE0/0/0'].mask = '255.255.255.0';
  r1.interfaces['GE0/0/1'].ip = '100.1.1.2';
  r1.interfaces['GE0/0/1'].mask = '255.255.255.0';
  r1.staticRoutes.push({ destination: '192.168.101.0', mask: '255.255.255.0', nextHop: '10.1.1.2', preference: 60 });

  return {
    devices: { win7, sw, fw, r1 },
    links: [
      { id: 'l1', fromDeviceId: 'win7', fromIf: 'Eth0', toDeviceId: 'sw', toIf: 'GE0/0/2' },
      { id: 'l2', fromDeviceId: 'sw', fromIf: 'GE0/0/1', toDeviceId: 'fw', toIf: 'GE0/0/0' },
      { id: 'l3', fromDeviceId: 'fw', fromIf: 'GE0/0/2', toDeviceId: 'r1', toIf: 'GE0/0/0' },
    ],
  };
}

function buildSec4Topology(): Topology {
  const win7 = createDevice('win7', 'pc', 'Win7-1', 100, 120);
  win7.pcConfig = { ip: '192.168.101.10', mask: '255.255.255.0', gateway: '192.168.101.254' };
  const dmzSrv = createDevice('dmzSrv', 'pc', 'Win2008', 350, 320);
  dmzSrv.pcConfig = { ip: '192.168.102.1', mask: '255.255.255.0', gateway: '192.168.102.254' };

  const fw = createDevice('fw', 'firewall', 'FW', 350, 160, 'F1060');
  fw.interfaces['GE0/0/0'].ip = '192.168.101.254';
  fw.interfaces['GE0/0/0'].mask = '255.255.255.0';
  fw.interfaces['GE0/0/3'].ip = '192.168.102.254';
  fw.interfaces['GE0/0/3'].mask = '255.255.255.0';
  fw.interfaces['GE0/0/2'].ip = '100.1.1.2';
  fw.interfaces['GE0/0/2'].mask = '255.255.255.0';

  const isp = createDevice('isp', 'router', 'Internet', 580, 160, 'MSR36-20');
  isp.interfaces['GE0/0/0'].ip = '100.1.1.1';
  isp.interfaces['GE0/0/0'].mask = '255.255.255.0';
  isp.staticRoutes.push({ destination: '192.168.101.0', mask: '255.255.255.0', nextHop: '100.1.1.2', preference: 60 });

  return {
    devices: { win7, dmzSrv, fw, isp },
    links: [
      { id: 'l1', fromDeviceId: 'win7', fromIf: 'Eth0', toDeviceId: 'fw', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'dmzSrv', fromIf: 'Eth0', toDeviceId: 'fw', toIf: 'GE0/0/3' },
      { id: 'l3', fromDeviceId: 'fw', fromIf: 'GE0/0/2', toDeviceId: 'isp', toIf: 'GE0/0/0' },
    ],
  };
}

function buildSec5Topology(): Topology {
  const win7 = createDevice('win7', 'pc', 'Win7-1', 120, 200);
  win7.pcConfig = { ip: '192.168.101.10', mask: '255.255.255.0', gateway: '192.168.101.254' };
  const fw = createDevice('fw', 'firewall', 'FW', 340, 200, 'F1060');
  fw.interfaces['GE0/0/0'].ip = '192.168.101.254';
  fw.interfaces['GE0/0/0'].mask = '255.255.255.0';
  fw.interfaces['GE0/0/2'].ip = '100.1.1.2';
  fw.interfaces['GE0/0/2'].mask = '255.255.255.0';
  fw.zones = { Trust: ['GE0/0/0'], Untrust: ['GE0/0/2'] };

  const isp = createDevice('isp', 'router', 'Internet', 560, 200, 'MSR36-20');
  isp.interfaces['GE0/0/0'].ip = '100.1.1.1';
  isp.interfaces['GE0/0/0'].mask = '255.255.255.0';

  return {
    devices: { win7, fw, isp },
    links: [
      { id: 'l1', fromDeviceId: 'win7', fromIf: 'Eth0', toDeviceId: 'fw', toIf: 'GE0/0/0' },
      { id: 'l2', fromDeviceId: 'fw', fromIf: 'GE0/0/2', toDeviceId: 'isp', toIf: 'GE0/0/0' },
    ],
  };
}

export const SECURITY_LABS: LabDefinition[] = [
  {
    id: 'sec-1',
    packId: 'sec',
    number: 1,
    title: '前置基础组网与出口 NAT',
    difficulty: '基础',
    summary: '对应 H3CNE-Security 第1篇：为出口路由器 R1 配置缺省路由与 Easy IP NAT 访问模拟公网。',
    scenario:
      '安全实验环境前置组网：Win7-1 (192.168.101.10) 连接出口路由器 R1，R1 外网口 GE0/1 连接模拟公网 Internet (100.1.1.1)。请在 R1 配置缺省路由、ACL 2000 并在 GE0/1 启用 nat outbound 2000。',
    createTopology: buildSec1Topology,
    checks: [
      {
        id: 'c1',
        label: 'R1 配好去往 100.1.1.1 的缺省静态路由',
        verify: (_t, s) =>
          (s.routingTables['r1'] || []).some(
            (r) => r.active && r.destination === '0.0.0.0' && r.nextHop === '100.1.1.1'
          ),
      },
      {
        id: 'c2',
        label: 'R1 配置 ACL 2000 并在 GE0/1 绑定 nat outbound 2000',
        verify: (topo) =>
          Boolean(
            (topo.devices['r1']?.acls[2000] || []).some((r) => r.action === 'permit') &&
              topo.devices['r1']?.interfaces['GE0/0/1']?.natOutboundAcl === 2000
          ),
      },
      {
        id: 'c3',
        label: 'Win7-1 成功 ping 通模拟公网 100.1.1.1',
        verify: (topo, state) => simulatePing(topo, state, 'pc1', '100.1.1.1').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 R1，配置去往模拟公网的缺省路由',
        huawei: [],
        h3c: [
          'system-view',
          'ip route-static 0.0.0.0 0 100.1.1.1  # 默认路由指向模拟公网 Internet',
        ],
      },
      {
        title: '第 2 步：在 R1 创建基本 ACL 2000 并在外网口开启 Easy IP NAT',
        huawei: [],
        h3c: [
          'acl basic 2000                        # 创建基本 ACL 2000',
          'rule permit source 192.168.101.0 0.0.0.255  # 允许 Win7-1 网段地址转换',
          'quit',
          'interface g0/1                        # 进入连接 Internet 的外网口',
          'nat outbound 2000                     # 启用 Easy IP 源地址转换',
          'quit',
        ],
      },
      {
        title: '第 3 步：在 Win7-1 上验证能否访问模拟公网',
        huawei: [],
        h3c: [
          'ping 100.1.1.1                        # 测试能否通达模拟公网 Internet',
        ],
      },
    ],
  },
  {
    id: 'sec-2',
    packId: 'sec',
    number: 2,
    title: '防火墙三层模式部署',
    difficulty: '基础',
    summary: '对应 H3CNE-Security 第2篇：防火墙三层路由接口划分 Trust/Untrust 域、静态回程路由与安全策略放行。',
    scenario:
      '核心交换机 SW 已将内网流量指往 FW (10.1.1.1)。请在防火墙 FW 上：① 将 GE0/0 划入 Trust 域、GE0/2 划入 Untrust 域；② 添加去往 192.168.101.0/24 的回程静态路由（下一跳 10.1.1.2）；③ 配置 Trust → Untrust 放行策略。',
    createTopology: buildSec2Topology,
    checks: [
      {
        id: 'c1',
        label: 'FW 将 GE0/0 划入 Trust 域、GE0/2 划入 Untrust 域',
        verify: (topo) => {
          const fw = topo.devices['fw'];
          return Boolean(
            fw?.zones?.['Trust']?.includes('GE0/0/0') &&
              fw?.zones?.['Untrust']?.includes('GE0/0/2')
          );
        },
      },
      {
        id: 'c2',
        label: 'FW 配有去往 192.168.101.0/24 的静态路由 (10.1.1.2) 与放行安全策略',
        verify: (topo, state) =>
          (state.routingTables['fw'] || []).some(
            (r) => r.active && r.destination === '192.168.101.0' && r.nextHop === '10.1.1.2'
          ) &&
          (topo.devices['fw']?.securityPolicy || []).some(
            (r) => r.sourceZone === 'Trust' && r.destinationZone === 'Untrust' && r.action === 'pass'
          ),
      },
      {
        id: 'c3',
        label: 'Win7-1 经 SW 与三层防火墙成功访问 Internet (100.1.1.1)',
        verify: (topo, state) => simulatePing(topo, state, 'win7', '100.1.1.1').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 FW，将三层接口分别划入 Trust 和 Untrust 安全域',
        huawei: [],
        h3c: [
          'system-view',
          'security-zone name Trust              # 进入 Trust 安全域',
          'import interface GE0/0/0              # 将内网口加入 Trust',
          'quit',
          'security-zone name Untrust            # 进入 Untrust 安全域',
          'import interface GE0/0/2              # 将外网口加入 Untrust',
          'quit',
        ],
      },
      {
        title: '第 2 步：在 FW 添加去往内网网段的回程静态路由',
        huawei: [],
        h3c: [
          'ip route-static 192.168.101.0 24 10.1.1.2  # 下一跳指向核心交换机 SW',
        ],
      },
      {
        title: '第 3 步：配置安全策略放行 Trust → Untrust 域间流量',
        huawei: [],
        h3c: [
          'security-policy ip                    # 进入 IP 安全策略视图',
          'rule name Permit_Trust_Untrust        # 创建放行规则',
          'source-zone Trust                     # 源安全域为 Trust',
          'destination-zone Untrust              # 目的安全域为 Untrust',
          'action pass                           # 动作设为放行（默认拒绝）',
          'quit',
          'quit',
        ],
      },
      {
        title: '第 4 步：在 Win7-1 终端验证三层防火墙穿透效果',
        huawei: [],
        h3c: [
          'ping 100.1.1.1                        # 应穿过 SW 和 FW 成功通达 Internet',
        ],
      },
    ],
  },
  {
    id: 'sec-3',
    packId: 'sec',
    number: 3,
    title: '防火墙二层透明模式部署',
    difficulty: '进阶',
    summary: '对应 H3CNE-Security 第3篇：防火墙接口切为二层桥接模式，透传 VLAN 30 并执行安全域策略过滤。',
    scenario:
      '防火墙 FW 串接在 SW (10.1.1.2) 与出口 R1 (10.1.1.1) 之间，不改动原网段 IP。请在 FW 上创建 VLAN 30，将 GE0/0 与 GE0/2 改为二层 Access VLAN 30 透明桥接，划入 Trust/Untrust 安全域并配置放行策略。',
    createTopology: buildSec3Topology,
    checks: [
      {
        id: 'c1',
        label: 'FW 创建 VLAN 30 并将 GE0/0、GE0/2 切为二层桥接口 (Access VLAN 30)',
        verify: (topo) => {
          const fw = topo.devices['fw'];
          return Boolean(
            fw?.vlans[30] &&
              fw.interfaces['GE0/0/0']?.linkMode === 'access' &&
              fw.interfaces['GE0/0/0']?.pvid === 30 &&
              fw.interfaces['GE0/0/2']?.linkMode === 'access' &&
              fw.interfaces['GE0/0/2']?.pvid === 30
          );
        },
      },
      {
        id: 'c2',
        label: 'FW 划分 Trust/Untrust 安全域并配置放行策略',
        verify: (topo) => {
          const fw = topo.devices['fw'];
          return Boolean(
            fw?.zones?.['Trust']?.includes('GE0/0/0') &&
              fw?.zones?.['Untrust']?.includes('GE0/0/2') &&
              (fw?.securityPolicy || []).some(
                (r) => r.sourceZone === 'Trust' && r.destinationZone === 'Untrust' && r.action === 'pass'
              )
          );
        },
      },
      {
        id: 'c3',
        label: 'Win7-1 透明穿过二层防火墙成功 ping 通 R1 (10.1.1.1)',
        verify: (topo, state) => simulatePing(topo, state, 'win7', '10.1.1.1').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 FW，创建 VLAN 30 并将两个接口改为二层透明桥接',
        huawei: [],
        h3c: [
          'system-view',
          'vlan 30                               # 创建用于透明桥接的 VLAN 30',
          'quit',
          'interface g0/0                        # 进入接 SW 的接口',
          'port link-type access                 # 切为二层模式',
          'port access vlan 30                   # 划入 VLAN 30',
          'quit',
          'interface g0/2                        # 进入接 R1 的接口',
          'port link-type access',
          'port access vlan 30',
          'quit',
        ],
      },
      {
        title: '第 2 步：划分 Trust / Untrust 安全域并配置域间放行策略',
        huawei: [],
        h3c: [
          'security-zone name Trust',
          'import interface GE0/0/0',
          'quit',
          'security-zone name Untrust',
          'import interface GE0/0/2',
          'quit',
          'security-policy ip',
          'rule name allow',
          'source-zone Trust',
          'destination-zone Untrust',
          'action pass',
          'quit',
          'quit',
        ],
      },
      {
        title: '第 3 步：在 Win7-1 验证二层透明墙透传连通性',
        huawei: [],
        h3c: [
          'ping 10.1.1.1                         # 跨过透明墙到达 R1（无需改原有 IP）',
        ],
      },
    ],
  },
  {
    id: 'sec-4',
    packId: 'sec',
    number: 4,
    title: '防火墙多安全域精细策略',
    difficulty: '进阶',
    summary: '对应 H3CNE-Security 第7篇：配置 Trust、DMZ、Untrust 三安全域，实现内网可访 DMZ 而隔离外网。',
    scenario:
      'FW 连接内网 Win7-1 (GE0/0)、服务器区 Win2008 (GE0/3) 与外网 Internet (GE0/2)。请划分 Trust、DMZ、Untrust 三个安全域，仅放行 Trust → DMZ（允许内网访问服务器），保持 Trust → Untrust 阻断。',
    createTopology: buildSec4Topology,
    checks: [
      {
        id: 'c1',
        label: 'FW 正确划分 Trust (GE0/0)、DMZ (GE0/3)、Untrust (GE0/2)',
        verify: (topo) => {
          const fw = topo.devices['fw'];
          return Boolean(
            fw?.zones?.['Trust']?.includes('GE0/0/0') &&
              fw?.zones?.['DMZ']?.includes('GE0/0/3') &&
              fw?.zones?.['Untrust']?.includes('GE0/0/2')
          );
        },
      },
      {
        id: 'c2',
        label: 'Win7-1 成功访问 DMZ 服务器 (192.168.102.1)',
        verify: (topo, state) => simulatePing(topo, state, 'win7', '192.168.102.1').success,
      },
      {
        id: 'c3',
        label: 'Win7-1 访问外网 100.1.1.1 保持受策略阻断',
        verify: (topo, state) => !simulatePing(topo, state, 'win7', '100.1.1.1').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 FW，分别划分 Trust、DMZ、Untrust 三个安全域',
        huawei: [],
        h3c: [
          'system-view',
          'security-zone name Trust              # 内网办公区',
          'import interface GE0/0/0',
          'quit',
          'security-zone name DMZ                # 服务器隔离区',
          'import interface GE0/0/3',
          'quit',
          'security-zone name Untrust            # 外部互联网',
          'import interface GE0/0/2',
          'quit',
        ],
      },
      {
        title: '第 2 步：仅配置 Trust → DMZ 放行策略（保持外网阻断）',
        huawei: [],
        h3c: [
          'security-policy ip',
          'rule name Trust_DMZ',
          'source-zone Trust',
          'destination-zone DMZ',
          'action pass                           # 只放通内网访问 DMZ 服务器',
          'quit',
          'quit',
        ],
      },
      {
        title: '第 3 步：在 Win7-1 验证访问 DMZ 成功且访问外网被阻断',
        huawei: [],
        h3c: [
          'ping 192.168.102.1                    # DMZ 服务器 Win2008 应能通',
          'ping 100.1.1.1                        # 外网 Internet 应被防火墙默认拒绝',
        ],
      },
    ],
  },
  {
    id: 'sec-5',
    packId: 'sec',
    number: 5,
    title: '防火墙 NAT 出网实验',
    difficulty: '进阶',
    summary: '对应 H3CNE-Security 第8篇：防火墙上同时配置安全策略放行与公网口 Easy IP NAT 转换。',
    scenario:
      'FW 已划分好 Trust (GE0/0) 与 Untrust (GE0/2)，但 Internet (100.1.1.1) 无私网回程路由，且默认安全策略拒绝域间访问。请在 FW 上同时配置 Trust → Untrust 安全策略与 GE0/2 的 nat outbound 2000。',
    createTopology: buildSec5Topology,
    checks: [
      {
        id: 'c1',
        label: 'FW 配置允许 Trust → Untrust 的安全策略',
        verify: (topo) =>
          (topo.devices['fw']?.securityPolicy || []).some(
            (r) => r.sourceZone === 'Trust' && r.destinationZone === 'Untrust' && r.action === 'pass'
          ),
      },
      {
        id: 'c2',
        label: 'FW 公网口 GE0/2 启用 ACL 2000 与 nat outbound 2000',
        verify: (topo) =>
          Boolean(
            (topo.devices['fw']?.acls[2000] || []).some((r) => r.action === 'permit') &&
              topo.devices['fw']?.interfaces['GE0/0/2']?.natOutboundAcl === 2000
          ),
      },
      {
        id: 'c3',
        label: 'Win7-1 经过防火墙安全策略与 NAT 转换后成功 ping 通 100.1.1.1',
        verify: (topo, state) => simulatePing(topo, state, 'win7', '100.1.1.1').success,
      },
    ],
    hints: [
      {
        title: '第 1 步：双击 FW，配置安全策略放行 Trust → Untrust',
        huawei: [],
        h3c: [
          'system-view',
          'security-policy ip',
          'rule name Trust_Untrust',
          'source-zone Trust',
          'destination-zone Untrust',
          'action pass                           # 先放通防火墙安全策略',
          'quit',
          'quit',
        ],
      },
      {
        title: '第 2 步：创建 ACL 2000 并在外网口 GE0/2 开启 Easy IP NAT',
        huawei: [],
        h3c: [
          'acl basic 2000',
          'rule permit source 192.168.101.0 0.0.0.255',
          'quit',
          'interface g0/2                        # 进入 Untrust 公网出接口',
          'nat outbound 2000                     # 做源地址转换（解决外网无回程路由）',
          'quit',
        ],
      },
      {
        title: '第 3 步：在 Win7-1 验证访问模拟公网',
        huawei: [],
        h3c: [
          'ping 100.1.1.1                        # 安全策略与 NAT 同时生效后即可互通',
        ],
      },
    ],
  },
];
