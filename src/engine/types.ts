export type VendorMode = 'huawei' | 'h3c';

export type DeviceType =
  | 'router'
  | 'l2-switch'
  | 'l3-switch'
  | 'pc'
  | 'firewall'
  | 'ac'
  | 'ap'
  | 'sta';

export type LinkMode = 'route' | 'access' | 'trunk' | 'hybrid';

export interface InterfaceConfig {
  name: string;
  kind: 'physical' | 'vlanif' | 'subif' | 'agg';
  adminUp: boolean;
  linkMode: LinkMode;
  pvid: number;
  allowedVlans: number[];
  ip?: string;
  mask?: string;
  vlanTag?: number;
  parentIf?: string;
  description?: string;
  natOutboundAcl?: number;
  /** H3C `nat outbound <acl> address-group <n>`: pool-based NAT. */
  natOutboundGroup?: number;
  /** H3C `dhcp select relay` + `dhcp relay server-address`: relay target servers. */
  dhcpRelayServers?: string[];
  /** H3C `stp cost <n>` / `stp edged-port`. */
  stpCost?: number;
  stpEdgedPort?: boolean;
  /** H3C `port link-aggregation group <n>`: member of Bridge-Aggregation n. */
  aggGroup?: number;
  /** H3C `port-isolate enable group <n>`. */
  isolateGroup?: number;
  /** H3C interface-level `dot1x` enable. */
  dot1xEnabled?: boolean;
  /** H3C `packet-filter <acl> inbound|outbound`. */
  packetFilters?: { acl: number; direction: 'inbound' | 'outbound' }[];
  /** H3C `nat server` port mappings. */
  natServers?: NatServerRule[];
  /** H3C interface `rip summary-address` / `rip authentication-mode`. */
  ripSummary?: { network: string; mask: string };
  ripAuth?: string;
}

/** H3C `nat server protocol tcp global ... inside ...` static port mapping. */
export interface NatServerRule {
  protocol: 'tcp' | 'udp';
  globalPort: number;
  globalPortEnd?: number;
  insideIp: string;
  insidePort: number;
  insidePortEnd?: number;
}

/** H3C `nat address-group <n>` pool. */
export interface NatAddressGroup {
  id: number;
  start: string;
  end: string;
}

/** H3C RIP process (`rip 1` / version 2 / network ...). */
export interface RipConfig {
  processId: number;
  version: 1 | 2;
  summary: boolean;
  networks: string[];
  silentInterfaces: string[];
}

/** H3C STP global config. */
export interface StpConfig {
  priority: number;
}

/** H3C local user (`local-user x class manage|network`). */
export interface LocalUser {
  name: string;
  class: 'manage' | 'network';
  password?: string;
  serviceTypes: string[];
  userRole?: string;
}

/** H3C VTY line block (`user-interface vty 0 4`). */
export interface VtyConfig {
  first: number;
  last: number;
  authenticationMode?: 'scheme' | 'password' | 'none';
  userRole?: string;
}

export interface StaticRoute {
  destination: string;
  mask: string;
  nextHop: string;
  preference: number;
}

export interface OspfNetwork {
  network: string;
  wildcard: string;
  area: string;
}

export interface OspfConfig {
  processId: number;
  routerId?: string;
  networks: OspfNetwork[];
}

export interface AclRule {
  id: number;
  action: 'permit' | 'deny';
  source: string; // 'any' or IP
  wildcard?: string;
  /** Advanced ACL (3000-3999) fields. */
  protocol?: 'ip' | 'tcp' | 'udp' | 'icmp';
  destination?: string; // 'any' or IP
  destWildcard?: string;
  destPortOp?: 'eq' | 'range';
  destPort?: number;
  destPortEnd?: number;
}

export interface PcConfig {
  ip: string;
  mask: string;
  gateway: string;
}

/** Firewall inter-zone policy rule (Comware V7 security-policy ip). */
export interface SecurityRule {
  name: string;
  sourceZone?: string;
  destinationZone?: string;
  sourceIp?: string; // 'any' or network/IP
  sourceMask?: string;
  destinationIp?: string;
  destinationMask?: string;
  action: 'pass' | 'deny';
}

export interface WlanServiceTemplate {
  id: number;
  ssid?: string;
  enabled: boolean;
}

export interface WlanApRadio {
  enabled: boolean;
  serviceTemplate?: number;
}

export interface WlanApEntry {
  name: string;
  model?: string;
  serialId?: string;
  radios: Record<number, WlanApRadio>;
}

export interface WlanConfig {
  autoAp: boolean;
  serviceTemplates: Record<number, WlanServiceTemplate>;
  aps: Record<string, WlanApEntry>;
}

export interface DhcpPool {
  name: string;
  network?: string;
  mask?: string;
  gateway?: string;
  dns?: string[];
}

export interface Device {
  id: string;
  name: string;
  type: DeviceType;
  /** Palette model, e.g. MSR36-20 / S5130 / Server. Undefined = default model of the type. */
  model?: string;
  x: number;
  y: number;
  /** HCL-style power state. undefined = running (backward compat with labs). false = stopped. */
  running?: boolean;
  /** Epoch ms when the device finished booting; drives simulated uptime. */
  bootedAt?: number;
  interfaces: Record<string, InterfaceConfig>;
  vlans: Record<number, { id: number; name?: string }>;
  staticRoutes: StaticRoute[];
  ospf: OspfConfig | null;
  acls: Record<number, AclRule[]>;
  pcConfig?: PcConfig;
  /** Firewall: zone name -> member interface names. */
  zones?: Record<string, string[]>;
  securityPolicy?: SecurityRule[];
  /** AC: WLAN service templates / AP registry / auto-ap. */
  wlan?: WlanConfig;
  /** AP factory serial (matches AC `wlan ap ... serial-id`). */
  serialId?: string;
  /** STA: SSID to associate with. */
  staSsid?: string;
  /** STA: obtain address via DHCP instead of static ipconfig. */
  dhcpClient?: boolean;
  dhcpEnabled?: boolean;
  dhcpPools?: Record<string, DhcpPool>;
  /** H3C `dhcp server forbidden-ip <low> [high]` ranges. */
  dhcpForbidden?: { low: string; high: string }[];
  /** H3C global `dot1x`. */
  dot1xEnabled?: boolean;
  /** H3C `port-isolate group <n>` declared groups. */
  isolateGroups?: number[];
  /** H3C RIP process. */
  rip?: RipConfig | null;
  /** H3C STP. */
  stp?: StpConfig;
  /** H3C AAA local users. */
  localUsers?: Record<string, LocalUser>;
  /** H3C VTY lines. */
  vty?: VtyConfig;
  telnetEnabled?: boolean;
  ftpEnabled?: boolean;
  /** H3C NAT address groups. */
  natAddressGroups?: Record<number, NatAddressGroup>;
}

export interface Link {
  id: string;
  fromDeviceId: string;
  fromIf: string;
  toDeviceId: string;
  toIf: string;
  /** Fault injection: link administratively broken (cable pulled) for troubleshooting drills. */
  down?: boolean;
}

/** Canvas annotation (HCL habit: add text / rectangle / ellipse on the workbench). */
export interface Annotation {
  id: string;
  kind: 'text' | 'rect' | 'ellipse';
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
}

export interface Topology {
  devices: Record<string, Device>;
  links: Link[];
  annotations?: Annotation[];
}

export interface RouteEntry {
  destination: string;
  mask: string;
  prefixLen: number;
  protocol: 'Direct' | 'Static' | 'OSPF' | 'RIP';
  preference: number;
  cost: number;
  nextHop: string;
  outIf: string;
  active: boolean;
}

export interface OspfNeighbor {
  routerId: string;
  neighborIp: string;
  localIf: string;
  area: string;
  state: 'Full' | 'Init' | '2-Way' | 'Down';
  reason?: string;
}

export interface MacEntry {
  mac: string;
  vlanId: number;
  port: string;
  type: 'Dynamic';
}

export interface ArpEntry {
  ip: string;
  mac: string;
  interfaceName: string;
  vlanId?: number;
}

export interface ComputedNetworkState {
  interfaceUp: Record<string, Record<string, boolean>>;
  routingTables: Record<string, RouteEntry[]>;
  ospfNeighbors: Record<string, OspfNeighbor[]>;
  ospfRouterIds: Record<string, string>;
  macTables: Record<string, MacEntry[]>;
  arpTables: Record<string, ArpEntry[]>;
  /** AP CAPWAP online state against its managing AC. */
  apOnline: Record<string, { online: boolean; acId?: string; reason?: string }>;
  /** AP radio state (radio 1): up + broadcast SSID. */
  radioUp: Record<string, Record<number, { up: boolean; ssid?: string }>>;
  /** STA -> AP wireless association. */
  wireless: Record<string, { apId: string; ssid: string }>;
  /** DHCP leases handed to STA clients. */
  dhcpLeases: Record<string, { ip: string; mask: string; gateway?: string }>;
}

export interface HopTrace {
  step: number;
  deviceId: string;
  deviceName: string;
  inIf?: string;
  outIf?: string;
  linkId?: string;
  vlanId?: number;
  action: 'originate' | 'l2-forward' | 'l3-route' | 'nat' | 'deliver' | 'drop';
  detail: string;
  direction: 'forward' | 'reply';
}

export interface PingResult {
  success: boolean;
  sourceDeviceId: string;
  sourceIp: string;
  targetIp: string;
  rttMs: number;
  hops: HopTrace[];
  /** TTL of the echo reply as printed in CLI (platform base minus hops). */
  ttl?: number;
  /** TTL of the echo request leaving the source. */
  reqTtl?: number;
  summaryReason: string;
  beginnerTip: string;
  cliLines: string[];
}

export type CliView =
  | 'user'
  | 'system'
  | 'interface'
  | 'ospf'
  | 'ospf-area'
  | 'vlan'
  | 'acl'
  | 'security-zone'
  | 'security-policy'
  | 'policy-rule'
  | 'wlan-st'
  | 'wlan-ap'
  | 'wlan-radio'
  | 'dhcp-pool'
  | 'rip'
  | 'luser'
  | 'vty'
  | 'nat-group';

export interface CliSessionState {
  view: CliView;
  currentIf?: string;
  currentOspfId?: number;
  currentAreaId?: string;
  currentVlanId?: number;
  currentAclId?: number;
  currentZone?: string;
  currentRule?: string;
  currentSt?: number;
  currentAp?: string;
  currentRadio?: number;
  currentPool?: string;
  currentRipId?: number;
  currentUser?: string;
  currentNatGroup?: number;
  history: string[];
}
