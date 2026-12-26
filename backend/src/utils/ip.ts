import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';

const LOCAL_LAN_BUCKET = 'LOCAL_LAN';
const EPHEMERAL_HMAC_SECRET = crypto.randomBytes(32);

export function normalizeIpAddress(rawIp: string | undefined | null): string {
  if (!rawIp) {
    return '127.0.0.1';
  }
  let ip = rawIp.trim();
  // Strip IPv4-mapped IPv6 prefix
  if (ip.toLowerCase().startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  // Strip IPv6 zone ID if present (e.g., fe80::1%eth0)
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx !== -1) {
    ip = ip.slice(0, zoneIdx);
  }
  // Strip port on IPv4:port if present
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) {
    ip = ip.split(':')[0];
  }
  return ip;
}

export function isLocalOrPrivateIp(ip: string): boolean {
  const normalized = normalizeIpAddress(ip).toLowerCase();

  if (
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === 'localhost' ||
    normalized.startsWith('127.')
  ) {
    return true;
  }

  // IPv6 Unique Local Addresses (fc00::/7) and Link-Local (fe80::/10)
  if (
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80:')
  ) {
    return true;
  }

  const parts = normalized.split('.').map((part) => Number.parseInt(part, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }

  const [a, b] = parts;
  // 10.0.0.0/8
  if (a === 10) return true;
  // 172.16.0.0/12
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16
  if (a === 192 && b === 168) return true;
  // 169.254.0.0/16 (link-local)
  if (a === 169 && b === 254) return true;

  return false;
}

export function extractClientIp(
  req: IncomingMessage,
  trustProxy: boolean
): string {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    const headerVal = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    if (headerVal) {
      const firstIp = headerVal.split(',')[0]?.trim();
      if (firstIp) {
        return normalizeIpAddress(firstIp);
      }
    }
    const realIp = req.headers['x-real-ip'];
    const realIpVal = Array.isArray(realIp) ? realIp[0] : realIp;
    if (realIpVal) {
      return normalizeIpAddress(realIpVal);
    }
  }

  return normalizeIpAddress(req.socket?.remoteAddress);
}

export function hashIpBucket(
  rawIp: string,
  secret: Buffer = EPHEMERAL_HMAC_SECRET
): string {
  const normalized = normalizeIpAddress(rawIp);
  if (isLocalOrPrivateIp(normalized)) {
    return LOCAL_LAN_BUCKET;
  }
  return crypto
    .createHmac('sha256', secret)
    .update(normalized)
    .digest('hex');
}
