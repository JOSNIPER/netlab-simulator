export interface CheatSheetRow {
  category: string;
  task: string;
  huawei: string;
  h3c: string;
  same?: boolean;
}

export const VENDOR_CHEATSHEET: CheatSheetRow[] = [
  {
    category: '基础视图',
    task: '进入系统配置视图',
    huawei: 'system-view (简写 sys)',
    h3c: 'system-view (简写 sys)',
    same: true,
  },
  {
    category: '基础视图',
    task: '查看当前生效配置',
    huawei: 'display current-configuration (dis cur)',
    h3c: 'display current-configuration (dis cur)',
    same: true,
  },
  {
    category: '基础视图',
    task: '查看接口 IP 与状态简表',
    huawei: 'display ip interface brief',
    h3c: 'display ip interface brief',
    same: true,
  },
  {
    category: '接口命名',
    task: '千兆电口名称格式',
    huawei: 'GigabitEthernet0/0/0 (GE0/0/0)',
    h3c: 'GigabitEthernet0/0 (GE0/0)',
  },
  {
    category: '接口命名',
    task: '三层 VLAN 虚接口',
    huawei: 'interface Vlanif 10',
    h3c: 'interface Vlan-interface 10',
  },
  {
    category: 'VLAN 交换',
    task: '批量创建多个 VLAN',
    huawei: 'vlan batch 10 20',
    h3c: 'vlan 10 20 (或 vlan 10 to 20)',
  },
  {
    category: 'VLAN 交换',
    task: 'Access 口划分 VLAN',
    huawei: 'port default vlan 10',
    h3c: 'port access vlan 10',
  },
  {
    category: 'VLAN 交换',
    task: 'Trunk 口放行 VLAN',
    huawei: 'port trunk allow-pass vlan 10 20',
    h3c: 'port trunk permit vlan 10 20',
  },
  {
    category: '三层路由',
    task: '单臂路由子接口封装',
    huawei: 'dot1q termination vid 10',
    h3c: 'vlan-type dot1q vid 10',
  },
  {
    category: '三层路由',
    task: '静态路由 / 浮动路由',
    huawei: 'ip route-static <网段> <掩码> <下一跳> [preference 80]',
    h3c: 'ip route-static <网段> <掩码> <下一跳> [preference 80]',
    same: true,
  },
  {
    category: '动态路由',
    task: 'OSPF 进程与网段宣告',
    huawei: 'ospf 1 -> area 0 -> network <网段> <反掩码>',
    h3c: 'ospf 1 -> area 0 -> network <网段> <反掩码>',
    same: true,
  },
  {
    category: '动态路由',
    task: '查看路由表 / OSPF 邻居',
    huawei: 'dis ip routing-table / dis ospf peer',
    h3c: 'dis ip routing-table / dis ospf peer',
    same: true,
  },
];
