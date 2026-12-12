import type { Topology } from './types';

const DEVICE_TYPES = new Set(['router', 'l2-switch', 'l3-switch', 'pc', 'firewall', 'ac', 'ap', 'sta']);
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Structural guard for imported / persisted topologies (bad data must not white-screen the app). */
export function isValidTopology(v: unknown): v is Topology {
  if (!isObj(v) || !isObj(v.devices) || !Array.isArray(v.links)) return false;
  for (const [id, d] of Object.entries(v.devices)) {
    if (!isObj(d)) return false;
    if (d.id !== id || typeof d.name !== 'string' || !DEVICE_TYPES.has(d.type as string)) return false;
    if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) return false;
    if (!isObj(d.interfaces) || !isObj(d.vlans) || !Array.isArray(d.staticRoutes)) return false;
    if (!isObj(d.acls)) return false;
    for (const iface of Object.values(d.interfaces)) {
      if (!isObj(iface) || typeof iface.name !== 'string') return false;
      if (!Array.isArray(iface.allowedVlans)) return false;
    }
  }
  for (const l of v.links) {
    if (!isObj(l)) return false;
    if (typeof l.id !== 'string' || typeof l.fromIf !== 'string' || typeof l.toIf !== 'string') return false;
    if (typeof l.fromDeviceId !== 'string' || typeof l.toDeviceId !== 'string') return false;
    if (!(l.fromDeviceId in v.devices) || !(l.toDeviceId in v.devices)) return false;
  }
  if (v.annotations !== undefined && !Array.isArray(v.annotations)) return false;
  return true;
}
