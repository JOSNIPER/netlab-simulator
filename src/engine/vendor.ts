import { Device, DeviceType, InterfaceConfig, VendorMode } from './types';

/**
 * Format canonical interface name (e.g. GE0/0/0, Vlanif10) into vendor-specific display name.
 * Huawei VRP: GigabitEthernet0/0/0 (short: GE0/0/0), Vlanif10, Eth0/0/0
 * H3C Comware: GigabitEthernet0/0 (short: GE0/0), Vlan-interface10, Ethernet0/0
 */
export function formatIfShort(canonical: string, vendor: VendorMode): string {
  if (vendor === 'huawei') return canonical;
  if (canonical.startsWith('GE0/0/')) {
    return 'GE0/' + canonical.slice('GE0/0/'.length);
  }
  if (canonical.startsWith('Vlanif')) {
    return 'Vlan-int' + canonical.slice('Vlanif'.length);
  }
  if (canonical.startsWith('Eth')) {
    return 'Eth0/' + canonical.slice('Eth'.length);
  }
  return canonical;
}

export function formatIfFull(canonical: string, vendor: VendorMode): string {
  if (vendor === 'huawei') {
    if (canonical.startsWith('GE')) return 'GigabitEthernet' + canonical.slice(2);
    if (canonical.startsWith('Eth')) return 'Ethernet' + canonical.slice(3);
    return canonical;
  }
  // H3C Comware
  if (canonical.startsWith('GE0/0/')) {
    return 'GigabitEthernet0/' + canonical.slice('GE0/0/'.length);
  }
  if (canonical.startsWith('GE')) return 'GigabitEthernet' + canonical.slice(2);
  if (canonical.startsWith('Vlanif')) {
    return 'Vlan-interface' + canonical.slice('Vlanif'.length);
  }
  if (canonical.startsWith('BAGG')) {
    return 'Bridge-Aggregation' + canonical.slice('BAGG'.length);
  }
  if (canonical.startsWith('Eth')) {
    return 'Ethernet0/' + canonical.slice('Eth'.length);
  }
  return canonical;
}

export function getDeviceModelLabel(type: DeviceType, vendor: VendorMode): string {
  if (vendor === 'huawei') {
    switch (type) {
      case 'router':
        return 'AR2220 路由器';
      case 'l2-switch':
        return 'S3700 二层交换机';
      case 'l3-switch':
        return 'S5700 三层交换机';
      case 'pc':
        return 'PC 终端';
      case 'firewall':
        return 'USG6000V 防火墙';
      case 'ac':
        return 'AC6005 无线控制器';
      case 'ap':
        return 'AP4050DN Fit AP';
      case 'sta':
        return 'STA 无线终端';
    }
  }
  switch (type) {
    case 'router':
      return 'MSR36-20 路由器';
    case 'l2-switch':
      return 'S5820 二层交换机';
    case 'l3-switch':
      return 'S6850 三层交换机';
    case 'pc':
      return 'PC 终端';
    case 'firewall':
      return 'F1060 防火墙';
    case 'ac':
      return 'WX3024H 无线控制器';
    case 'ap':
      return 'WA4320i-ACN Fit AP';
    case 'sta':
      return 'Phone 无线终端';
  }
}

export function getDefaultSysname(type: DeviceType, index: number): string {
  switch (type) {
    case 'router':
      return `R${index}`;
    case 'l2-switch':
      return `SW${index}`;
    case 'l3-switch':
      return `LSW${index}`;
    case 'pc':
      return `PC${index}`;
    case 'firewall':
      return `FW${index}`;
    case 'ac':
      return `AC${index}`;
    case 'ap':
      return `AP${index}`;
    case 'sta':
      return `STA${index}`;
  }
}

/** HCL-style default device names, e.g. MSR36-20_1 / S5820_1 / S6850_1 / PC_1 */
export function getHclDeviceName(type: DeviceType, index: number, model?: string): string {
  return `${getModelSpec(type, model).namePrefix}_${index}`;
}

/** Palette catalogue: several models per category, eNSP-style variety. */
export interface DeviceModelSpec {
  type: DeviceType;
  model: string;
  desc: string;
  gePorts: number;
  namePrefix: string;
}

export const DEVICE_MODELS: DeviceModelSpec[] = [
  { type: 'router', model: 'MSR36-20', desc: '路由器 · 4 GE', gePorts: 4, namePrefix: 'MSR36-20' },
  { type: 'router', model: 'MSR26-00', desc: '路由器 · 2 GE', gePorts: 2, namePrefix: 'MSR26-00' },
  { type: 'l2-switch', model: 'S5820', desc: '二层交换机 · 6 GE', gePorts: 6, namePrefix: 'S5820' },
  { type: 'l2-switch', model: 'S5130', desc: '二层交换机 · 8 GE', gePorts: 8, namePrefix: 'S5130' },
  { type: 'l3-switch', model: 'S6850', desc: '三层交换机 · 6 GE', gePorts: 6, namePrefix: 'S6850' },
  { type: 'pc', model: 'PC', desc: '终端', gePorts: 1, namePrefix: 'PC' },
  { type: 'pc', model: 'Client', desc: '客户机', gePorts: 1, namePrefix: 'Client' },
  { type: 'pc', model: 'Server', desc: '服务器', gePorts: 1, namePrefix: 'Server' },
  { type: 'firewall', model: 'F1060', desc: '防火墙 · 8 GE', gePorts: 8, namePrefix: 'F1060' },
  { type: 'firewall', model: 'F1090', desc: '防火墙 · 12 GE', gePorts: 12, namePrefix: 'F1090' },
  { type: 'ac', model: 'WX3024H', desc: '无线控制器 · 24 GE', gePorts: 24, namePrefix: 'WX3024H' },
  { type: 'ac', model: 'WX3520H', desc: '无线控制器 · 8 GE', gePorts: 8, namePrefix: 'WX3520H' },
  { type: 'ap', model: 'WA4320i-ACN', desc: 'Fit AP · 1 GE 上行', gePorts: 1, namePrefix: 'WA4320i-ACN' },
  { type: 'ap', model: 'WA5320', desc: 'Fit AP · 1 GE 上行', gePorts: 1, namePrefix: 'WA5320' },
  { type: 'sta', model: 'Phone', desc: '无线终端 · 射频', gePorts: 1, namePrefix: 'Phone' },
];

export function getModelSpec(type: DeviceType, model?: string): DeviceModelSpec {
  return (
    DEVICE_MODELS.find((m) => m.type === type && m.model === model) ||
    DEVICE_MODELS.find((m) => m.type === type)!
  );
}

/** Session load time: uptime reference for devices already running when the project loaded. */
export const SESSION_START = Date.now();

/** HCL-style interface label on canvas, e.g. GE0/0/1 -> GE_0/1 */
export function formatHclIfLabel(canonical: string): string {
  if (canonical.startsWith('GE0/0/')) {
    return 'GE_0/' + canonical.slice('GE0/0/'.length);
  }
  if (canonical.startsWith('Eth')) {
    return 'Eth_0/' + canonical.slice('Eth'.length);
  }
  return canonical;
}

export function createDevice(
  id: string,
  type: DeviceType,
  name: string,
  x: number,
  y: number,
  model?: string
): Device {
  const spec = getModelSpec(type, model);
  const interfaces: Record<string, InterfaceConfig> = {};

  if (type === 'pc' || type === 'sta') {
    const ifName = type === 'pc' ? 'Eth0' : 'Wlan0';
    interfaces[ifName] = {
      name: ifName,
      kind: 'physical',
      adminUp: true,
      linkMode: 'route',
      pvid: 1,
      allowedVlans: [1],
    };
    return {
      id,
      name,
      type,
      model: spec.model,
      x,
      y,
      interfaces,
      vlans: { 1: { id: 1, name: 'default' } },
      staticRoutes: [],
      ospf: null,
      acls: {},
      pcConfig: { ip: '', mask: '255.255.255.0', gateway: '' },
      ...(type === 'sta' ? { dhcpClient: true } : {}),
    };
  }

  if (type === 'ap') {
    interfaces['GE0/0/0'] = {
      name: 'GE0/0/0',
      kind: 'physical',
      adminUp: true,
      linkMode: 'access',
      pvid: 1,
      allowedVlans: [1],
    };
    // Internal radio port: bridges wireless clients into the wired uplink VLAN.
    interfaces['Radio1'] = {
      name: 'Radio1',
      kind: 'physical',
      adminUp: true,
      linkMode: 'access',
      pvid: 1,
      allowedVlans: [1],
    };
    const hash = Math.abs([...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % 1000000;
    return {
      id,
      name,
      type,
      model: spec.model,
      x,
      y,
      interfaces,
      vlans: { 1: { id: 1, name: 'default' } },
      staticRoutes: [],
      ospf: null,
      acls: {},
      serialId: `210235A1BSC${String(hash).padStart(6, '0')}`,
    };
  }

  if (type === 'router' || type === 'firewall') {
    for (let i = 0; i < spec.gePorts; i++) {
      const ifName = `GE0/0/${i}`;
      interfaces[ifName] = {
        name: ifName,
        kind: 'physical',
        adminUp: true,
        linkMode: 'route',
        pvid: 1,
        allowedVlans: [],
      };
    }
  } else {
    // l2-switch / l3-switch / ac: gigabit switchports per model
    for (let i = 1; i <= spec.gePorts; i++) {
      const ifName = `GE0/0/${i}`;
      interfaces[ifName] = {
        name: ifName,
        kind: 'physical',
        adminUp: true,
        linkMode: 'access',
        pvid: 1,
        allowedVlans: [1],
      };
    }
    if (type === 'l3-switch' || type === 'ac') {
      interfaces['Vlanif1'] = {
        name: 'Vlanif1',
        kind: 'vlanif',
        adminUp: true,
        linkMode: 'route',
        pvid: 1,
        allowedVlans: [],
        vlanTag: 1,
      };
    }
  }

  return {
    id,
    name,
    type,
    model: spec.model,
    x,
    y,
    interfaces,
    vlans: { 1: { id: 1, name: 'default' } },
    staticRoutes: [],
    ospf: null,
    acls: {},
    ...(type === 'firewall'
      ? { zones: { Trust: [], Untrust: [], DMZ: [] }, securityPolicy: [] }
      : {}),
    ...(type === 'ac'
      ? { wlan: { autoAp: false, serviceTemplates: {}, aps: {} }, dhcpEnabled: false, dhcpPools: {} }
      : {}),
    ...(type === 'router' || type === 'l3-switch' ? { dhcpEnabled: false, dhcpPools: {} } : {}),
  };
}

/**
 * Resolve flexible CLI interface tokens like:
 * "g0/0/0", "ge0/0/1", "gigabitethernet0/0/0", "g0/0", "g0/1",
 * "vlan10", "vlanif10", "vlan-interface10", "vlan-int10", "g0/0/0.10", "g0/0.10"
 */
export function resolveInterfaceName(
  device: Device,
  rawToken: string
): { canonical: string; isNewSubifOrVlanif?: 'vlanif' | 'subif' | 'agg'; vlanId?: number; parentIf?: string } | null {
  const token = rawToken.trim().toLowerCase().replace(/\s+/g, '');

  // H3C Bridge-Aggregation logical interface (bagg1 / bridge-aggregation1)
  const aggMatch = token.match(/^(?:bridge-aggregation|bagg|bagg)(\d+)$/);
  if (aggMatch) {
    const n = Number(aggMatch[1]);
    if (n < 1 || n > 1024) return null;
    const canonical = `BAGG${n}`;
    return {
      canonical,
      isNewSubifOrVlanif: device.interfaces[canonical] ? undefined : 'agg',
    };
  }

  // Wireless radio interface on STA (Wlan0)
  const wlanMatch = token.match(/^(?:wlan-radio|wlan|w)(\d+)$/);
  if (wlanMatch && device.interfaces[`Wlan${wlanMatch[1]}`]) {
    return { canonical: `Wlan${wlanMatch[1]}` };
  }

  // Check Vlanif / Vlan-interface
  const vlanMatch = token.match(/^(?:vlanif|vlan-interface|vlan-int|vlan)(\d+)$/);
  if (vlanMatch) {
    const vid = Number(vlanMatch[1]);
    if (vid < 1 || vid > 4094) return null;
    const canonical = `Vlanif${vid}`;
    return {
      canonical,
      isNewSubifOrVlanif: device.interfaces[canonical] ? undefined : 'vlanif',
      vlanId: vid,
    };
  }

  // Normalize g / ge / gi / gigabitethernet -> digits
  const geSubMatch = token.match(/^(?:gigabitethernet|gi|ge|g)(.+)$/);
  if (geSubMatch) {
    const suffix = geSubMatch[1];
    // Handle subinterface like 0/0/0.10 or 0/0.10
    const subParts = suffix.split('.');
    const basePart = subParts[0];
    const subId = subParts.length === 2 ? subParts[1] : undefined;

    let canonicalBase: string | null = null;
    if (/^\d+\/\d+\/\d+$/.test(basePart)) {
      canonicalBase = `GE${basePart}`;
      // HCL 真机槽位从 1 起（g1/0/1）；NetLab 统一 GE0/0/x。
      // 找不到时把槽位/子卡归零再试，兼容 g1/0/1、g2/0/3 等写法。
      if (!device.interfaces[canonicalBase]) {
        const seg = basePart.split('/');
        const remapped = `GE0/0/${seg[2]}`;
        if (device.interfaces[remapped]) canonicalBase = remapped;
      }
    } else if (/^0\/(\d+)$/.test(basePart)) {
      // H3C shorthand like GE0/0 -> GE0/0/0, GE0/1 -> GE0/0/1
      const portNum = basePart.split('/')[1];
      canonicalBase = `GE0/0/${portNum}`;
    } else if (/^\d+$/.test(basePart)) {
      canonicalBase = `GE0/0/${basePart}`;
    }

    if (!canonicalBase || !device.interfaces[canonicalBase]) {
      return null;
    }

    if (subId !== undefined) {
      if (!/^\d+$/.test(subId)) return null;
      const canonical = `${canonicalBase}.${subId}`;
      return {
        canonical,
        isNewSubifOrVlanif: device.interfaces[canonical] ? undefined : 'subif',
        parentIf: canonicalBase,
      };
    }

    return { canonical: canonicalBase };
  }

  // Exact case-insensitive match against existing interfaces
  for (const existing of Object.keys(device.interfaces)) {
    if (existing.toLowerCase() === token) {
      return { canonical: existing };
    }
  }

  return null;
}
