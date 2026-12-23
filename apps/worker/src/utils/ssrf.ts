export interface SsrfValidationResult {
  valid: boolean;
  reason?: string;
  normalizedUrl?: string;
}

const BLOCKED_HOSTNAME_SUFFIXES = ['.localhost', '.local', '.internal', '.arpa'];

function isPrivateIpv4Octets(a: number, b: number, c: number, d: number): boolean {
  if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 (IETF protocol)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a >= 224) return true; // Multicast & reserved (224.0.0.0+)
  return false;
}

function parseDottedIpv4(host: string): [number, number, number, number] | null {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  if (!parts.every((p) => /^\d{1,3}$/.test(p))) return null;
  const nums = parts.map((p) => Number.parseInt(p, 10));
  if (nums.some((n) => n < 0 || n > 255)) return null;
  return [nums[0], nums[1], nums[2], nums[3]];
}

function isObfuscatedIpv4(host: string): boolean {
  // Single integer IP (e.g. 2130706433) or hex IP (0x7f000001)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }
  // Multi-part numeric host with hex or octal segments (e.g. 0177.0.0.1 or 127.1)
  const parts = host.split('.');
  if (parts.length >= 2 && parts.length <= 4 && parts.every((p) => /^(0x[0-9a-f]+|\d+)$/i.test(p))) {
    if (parts.length < 4) return true;
    if (parts.some((p) => /^0x/i.test(p) || (p.length > 1 && p.startsWith('0')))) return true;
  }
  return false;
}

function isBlockedIpv6(rawHost: string): boolean {
  const host = rawHost.toLowerCase();
  if (!host.includes(':')) return false;

  // Strip IPv6 zone ID if present (e.g., fe80::1%eth0)
  const clean = host.split('%')[0];

  if (clean === '::' || clean === '::1') return true;
  if (clean === '0:0:0:0:0:0:0:0' || clean === '0:0:0:0:0:0:0:1') return true;

  // IPv4-mapped IPv6 addresses (e.g., ::ffff:127.0.0.1 or ::ffff:7f00:1)
  const mappedPrefix = '::ffff:';
  if (clean.startsWith(mappedPrefix)) {
    const tail = clean.slice(mappedPrefix.length);
    const dotted = parseDottedIpv4(tail);
    if (dotted) {
      return isPrivateIpv4Octets(dotted[0], dotted[1], dotted[2], dotted[3]);
    }
    const hexParts = tail.split(':');
    if (hexParts.length === 2 && hexParts.every((h) => /^[0-9a-f]{1,4}$/.test(h))) {
      const hi = Number.parseInt(hexParts[0], 16);
      const lo = Number.parseInt(hexParts[1], 16);
      return isPrivateIpv4Octets((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff);
    }
    return true;
  }

  // Unique local addresses (fc00::/7) and link-local (fe80::/10)
  const firstHextet = clean.split(':')[0];
  if (/^[0-9a-f]{1,4}$/.test(firstHextet)) {
    const val = Number.parseInt(firstHextet, 16);
    if ((val & 0xfe00) === 0xfc00) return true; // fc00::/7
    if ((val & 0xffc0) === 0xfe80) return true; // fe80::/10
    if ((val & 0xff00) === 0xff00) return true; // multicast ff00::/8
  }

  return false;
}

/**
 * Validates a monitor target URL against SSRF attacks by blocking non-HTTP(S)
 * schemes, localhost hostnames, loopback, link-local, metadata, and private IP ranges.
 */
export function validateMonitorUrl(rawUrl: string): SsrfValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only http:// and https:// URLs are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'URLs with embedded credentials are not allowed.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!hostname) {
    return { valid: false, reason: 'URL must include a valid hostname.' };
  }

  if (hostname === 'localhost' || BLOCKED_HOSTNAME_SUFFIXES.some((s) => hostname.endsWith(s))) {
    return { valid: false, reason: 'Local and internal hostnames are not allowed.' };
  }

  if (isBlockedIpv6(hostname)) {
    return { valid: false, reason: 'Loopback, link-local, and private IPv6 addresses are not allowed.' };
  }

  if (isObfuscatedIpv4(hostname)) {
    return { valid: false, reason: 'Non-standard numeric IP hostnames are not allowed.' };
  }

  const ipv4 = parseDottedIpv4(hostname);
  if (ipv4 && isPrivateIpv4Octets(ipv4[0], ipv4[1], ipv4[2], ipv4[3])) {
    return { valid: false, reason: 'Loopback, link-local, and private IPv4 addresses are not allowed.' };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}
