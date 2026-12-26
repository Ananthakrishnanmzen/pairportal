import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import {
  extractClientIp,
  hashIpBucket,
  isLocalOrPrivateIp,
  normalizeIpAddress,
} from '../utils/ip.js';

describe('IP Normalization & Privacy Bucketing', () => {
  it('strips ::ffff: IPv4-mapped IPv6 prefixes and zones', () => {
    expect(normalizeIpAddress('::ffff:192.168.1.5')).toBe('192.168.1.5');
    expect(normalizeIpAddress('::ffff:8.8.8.8')).toBe('8.8.8.8');
    expect(normalizeIpAddress('fe80::1%eth0')).toBe('fe80::1');
  });

  it('identifies loopback and RFC1918 addresses as local/private', () => {
    expect(isLocalOrPrivateIp('127.0.0.1')).toBe(true);
    expect(isLocalOrPrivateIp('::1')).toBe(true);
    expect(isLocalOrPrivateIp('::ffff:127.0.0.1')).toBe(true);
    expect(isLocalOrPrivateIp('192.168.1.42')).toBe(true);
    expect(isLocalOrPrivateIp('10.0.4.12')).toBe(true);
    expect(isLocalOrPrivateIp('172.16.0.1')).toBe(true);
    expect(isLocalOrPrivateIp('172.31.255.254')).toBe(true);
    expect(isLocalOrPrivateIp('172.32.0.1')).toBe(false);
    expect(isLocalOrPrivateIp('8.8.8.8')).toBe(false);
  });

  it('maps all local/private IPs into the shared LOCAL_LAN bucket', () => {
    expect(hashIpBucket('127.0.0.1')).toBe('LOCAL_LAN');
    expect(hashIpBucket('::1')).toBe('LOCAL_LAN');
    expect(hashIpBucket('192.168.1.25')).toBe('LOCAL_LAN');
    expect(hashIpBucket('10.20.30.40')).toBe('LOCAL_LAN');
  });

  it('hashes public IPs deterministically with HMAC without exposing raw IP', () => {
    const secret = Buffer.from('test-secret-32-bytes-long-enough!');
    const hashA = hashIpBucket('203.0.113.10', secret);
    const hashB = hashIpBucket('::ffff:203.0.113.10', secret);
    const hashC = hashIpBucket('198.51.100.22', secret);

    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe(hashC);
    expect(hashA).not.toContain('203.0.113.10');
  });

  it('respects X-Forwarded-For when trustProxy is true', () => {
    const req = {
      headers: {
        'x-forwarded-for': '203.0.113.5, 10.0.0.1',
      },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as IncomingMessage;

    expect(extractClientIp(req, true)).toBe('203.0.113.5');
    expect(extractClientIp(req, false)).toBe('127.0.0.1');
  });
});
