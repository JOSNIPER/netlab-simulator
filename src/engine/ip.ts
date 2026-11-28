/**
 * IPv4 / Subnet / Wildcard math helpers for the network simulation engine.
 */

export function isValidIpv4(ip: string): boolean {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => {
    if (!/^\d+$/.test(p)) return false;
    const n = Number(p);
    return n >= 0 && n <= 255;
  });
}

export function ipToInt(ip: string): number {
  const parts = ip.trim().split('.').map(Number);
  return (
    ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
  );
}

export function intToIp(num: number): string {
  return [
    (num >>> 24) & 255,
    (num >>> 16) & 255,
    (num >>> 8) & 255,
    num & 255,
  ].join('.');
}

export function prefixToMask(prefix: number): string | null {
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return null;
  if (prefix === 0) return '0.0.0.0';
  const maskInt = (0xffffffff << (32 - prefix)) >>> 0;
  return intToIp(maskInt);
}

export function maskToPrefix(mask: string): number | null {
  if (!isValidIpv4(mask)) return null;
  const n = ipToInt(mask);
  // Check contiguous leading 1s
  if (n === 0) return 0;
  const inv = (~n) >>> 0;
  if (((inv + 1) & inv) !== 0) return null;
  let count = 0;
  let cur = n;
  while (cur !== 0) {
    count += cur & 1;
    cur >>>= 1;
  }
  return count;
}

/**
 * Parse mask or prefix length (e.g., "24" or "255.255.255.0").
 */
export function parseMaskInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{1,2}$/.test(trimmed)) {
    return prefixToMask(Number(trimmed));
  }
  const prefix = maskToPrefix(trimmed);
  if (prefix === null) return null;
  return trimmed;
}

export function networkAddress(ip: string, mask: string): string {
  return intToIp((ipToInt(ip) & ipToInt(mask)) >>> 0);
}

export function isSameSubnet(ipA: string, maskA: string, ipB: string, maskB: string): boolean {
  if (!isValidIpv4(ipA) || !isValidIpv4(maskA) || !isValidIpv4(ipB) || !isValidIpv4(maskB)) {
    return false;
  }
  const intMaskA = ipToInt(maskA);
  const intMaskB = ipToInt(maskB);
  if (intMaskA !== intMaskB) return false;
  return ((ipToInt(ipA) & intMaskA) >>> 0) === ((ipToInt(ipB) & intMaskB) >>> 0);
}

export function ipInNetwork(ip: string, netIp: string, mask: string): boolean {
  if (!isValidIpv4(ip) || !isValidIpv4(netIp) || !isValidIpv4(mask)) return false;
  const m = ipToInt(mask);
  return ((ipToInt(ip) & m) >>> 0) === ((ipToInt(netIp) & m) >>> 0);
}

/**
 * Check if IP matches an OSPF / ACL wildcard mask (0 = must match, 1 = don't care).
 */
export function matchesWildcard(ip: string, netIp: string, wildcard: string): boolean {
  if (!isValidIpv4(ip) || !isValidIpv4(netIp) || !isValidIpv4(wildcard)) return false;
  const w = ipToInt(wildcard);
  const careMask = (~w) >>> 0;
  return ((ipToInt(ip) & careMask) >>> 0) === ((ipToInt(netIp) & careMask) >>> 0);
}

export function maskToWildcard(mask: string): string {
  return intToIp((~ipToInt(mask)) >>> 0);
}

export function normalizeAreaId(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    if (n < 0 || n > 0xffffffff) return null;
    return intToIp(n >>> 0);
  }
  if (isValidIpv4(trimmed)) return trimmed;
  return null;
}
