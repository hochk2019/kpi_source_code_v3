/* @vitest-environment node */
import { afterEach, describe, expect, it } from 'vitest';

import {
  describeUserAgent,
  isLoopback,
  normalizeIp,
  readClientNetwork,
} from '../../server-v4/src/http/clientNetwork.ts';

function makeReq({ peer, headers = {} }) {
  return {
    socket: { remoteAddress: peer },
    headers,
  };
}

describe('normalizeIp', () => {
  it('bo tien to ::ffff: cua dia chi IPv4 an xa', () => {
    expect(normalizeIp('::ffff:192.168.1.15')).toBe('192.168.1.15');
  });

  it('::1 la loopback IPv6, quy ve 127.0.0.1', () => {
    expect(normalizeIp('::1')).toBe('127.0.0.1');
  });

  it('dia chi IPv4 thuong giu nguyen', () => {
    expect(normalizeIp('192.168.1.15')).toBe('192.168.1.15');
  });
});

describe('isLoopback', () => {
  it('nhan 127.0.0.1 va ::1', () => {
    expect(isLoopback('127.0.0.1')).toBe(true);
    expect(isLoopback('::1')).toBe(true);
  });

  it('khong nhan dia chi mang noi bo', () => {
    expect(isLoopback('192.168.1.99')).toBe(false);
  });
});

describe('readClientNetwork', () => {
  afterEach(() => {
    delete process.env.KPI_TRUSTED_PROXIES;
  });

  it('peer loopback thi tin X-Forwarded-For, lay dia chi dau tien', () => {
    const req = makeReq({
      peer: '127.0.0.1',
      headers: { 'x-forwarded-for': '192.168.1.15, 10.0.0.1' },
    });
    expect(readClientNetwork(req).ip).toBe('192.168.1.15');
  });

  it('peer khong phai loopback hay proxy tin cay thi bo qua X-Forwarded-For', () => {
    const req = makeReq({
      peer: '192.168.1.99',
      headers: { 'x-forwarded-for': '1.2.3.4' },
    });
    expect(readClientNetwork(req).ip).toBe('192.168.1.99');
  });

  it('peer nam trong KPI_TRUSTED_PROXIES thi tin X-Forwarded-For', () => {
    process.env.KPI_TRUSTED_PROXIES = '192.168.1.2';
    const req = makeReq({
      peer: '192.168.1.2',
      headers: { 'x-forwarded-for': '192.168.1.40' },
    });
    expect(readClientNetwork(req).ip).toBe('192.168.1.40');
  });

  it('peer loopback ma khong co X-Forwarded-For thi dung X-Real-IP', () => {
    const req = makeReq({
      peer: '::1',
      headers: { 'x-real-ip': '192.168.1.21' },
    });
    expect(readClientNetwork(req).ip).toBe('192.168.1.21');
  });

  it('peer loopback ma khong co header nao thi tra ve peer', () => {
    const req = makeReq({ peer: '127.0.0.1', headers: {} });
    expect(readClientNetwork(req).ip).toBe('127.0.0.1');
  });

  it('doc user-agent tu header', () => {
    const req = makeReq({
      peer: '127.0.0.1',
      headers: { 'user-agent': 'Mozilla/5.0' },
    });
    expect(readClientNetwork(req).userAgent).toBe('Mozilla/5.0');
  });
});

describe('describeUserAgent', () => {
  it('Chrome tren Windows', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(describeUserAgent(ua)).toBe('Chrome trên Windows');
  });

  it('Edge tren Windows (Edg/ dung truoc Chrome/)', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
    expect(describeUserAgent(ua)).toBe('Edge trên Windows');
  });

  it('Chrome tren Android', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    expect(describeUserAgent(ua)).toBe('Chrome trên Android');
  });

  it('Safari tren macOS', () => {
    const ua =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
    expect(describeUserAgent(ua)).toBe('Safari trên macOS');
  });

  it('chuo trong la Khong ro', () => {
    expect(describeUserAgent('')).toBe('Không rõ');
  });
});
