// Hồi quy cho vé cng-khhb: khi VITE_API_BASE baked là cross-site so với origin
// của trang (vd. trang ở localhost:4180 nhưng API baked http://127.0.0.1:5000),
// cookie SameSite=Lax không bao giờ được trình duyệt lưu/gửi → mọi endpoint
// xác thực trả 401 dù đã đăng nhập. Client phải ưu tiên same-origin (proxy)
// trong tình huống đó.
import { describe, it, expect } from 'vitest';
import { isCrossSiteHost, shouldPreferSameOriginApi, shouldIgnoreLoopbackBase } from '../src/auth/localAuth.js';

describe('isCrossSiteHost', () => {
  it('cùng hostname là same-site (khác cổng không ảnh hưởng cookie)', () => {
    expect(isCrossSiteHost('localhost', 'localhost')).toBe(false);
    expect(isCrossSiteHost('127.0.0.1', '127.0.0.1')).toBe(false);
  });

  it('localhost và 127.0.0.1 là cross-site (đây là bẫy của vé cng-khhb)', () => {
    expect(isCrossSiteHost('127.0.0.1', 'localhost')).toBe(true);
    expect(isCrossSiteHost('localhost', '127.0.0.1')).toBe(true);
  });

  it('IP literal khác nhau là cross-site', () => {
    expect(isCrossSiteHost('192.168.1.5', '127.0.0.1')).toBe(true);
  });

  it('IP literal so với hostname là cross-site', () => {
    expect(isCrossSiteHost('192.168.1.5', 'kpi.local')).toBe(true);
  });

  it('cùng registrable domain (eTLD+1) là same-site', () => {
    expect(isCrossSiteHost('api.example.com', 'app.example.com')).toBe(false);
    expect(isCrossSiteHost('example.com', 'api.example.com')).toBe(false);
  });

  it('khác registrable domain là cross-site', () => {
    expect(isCrossSiteHost('api.other.com', 'app.example.com')).toBe(true);
  });

  it('hostname intranet không dấu chấm khác nhau là cross-site', () => {
    expect(isCrossSiteHost('kpi-server', 'localhost')).toBe(true);
  });

  it('xử lý input rỗng/không hợp lệ an toàn (bảo thủ: coi là cross-site)', () => {
    expect(isCrossSiteHost('', 'localhost')).toBe(true);
    expect(isCrossSiteHost('localhost', '')).toBe(true);
  });
});

describe('shouldPreferSameOriginApi', () => {
  it('base rỗng thì không cần ưu tiên (đã same-origin sẵn)', () => {
    expect(shouldPreferSameOriginApi('', 'http://localhost:4180')).toBe(false);
  });

  it('base cùng origin với trang thì không cần ưu tiên', () => {
    expect(shouldPreferSameOriginApi('http://localhost:4180', 'http://localhost:4180')).toBe(false);
  });

  it('base same-site (cùng hostname, khác cổng) thì giữ nguyên base — cookie Lax vẫn gửi được', () => {
    expect(shouldPreferSameOriginApi('http://127.0.0.1:5000', 'http://127.0.0.1:4180')).toBe(false);
    expect(shouldPreferSameOriginApi('http://localhost:5000', 'http://localhost:4180')).toBe(false);
  });

  it('base same-site qua subdomain thì giữ nguyên base', () => {
    expect(shouldPreferSameOriginApi('https://api.example.com', 'https://app.example.com')).toBe(false);
  });

  it('base cross-site thì ưu tiên same-origin — đây là fix cho vé cng-khhb', () => {
    expect(shouldPreferSameOriginApi('http://127.0.0.1:5000', 'http://localhost:4180')).toBe(true);
    expect(shouldPreferSameOriginApi('https://api.other.com', 'https://app.example.com')).toBe(true);
  });

  it('thiếu page origin thì không đoán — giữ nguyên base (môi trường non-browser)', () => {
    expect(shouldPreferSameOriginApi('http://127.0.0.1:5000', undefined)).toBe(false);
    expect(shouldPreferSameOriginApi('http://127.0.0.1:5000', '')).toBe(false);
  });

  it('base không parse được thì giữ nguyên (bảo thủ, không đổi hành vi cũ)', () => {
    expect(shouldPreferSameOriginApi('not-a-url', 'http://localhost:4180')).toBe(false);
  });
});

describe('shouldIgnoreLoopbackBase', () => {
  it('base loopback ma trang mo tu may khac (IP LAN) thi bo base — localhost trong trinh duyet la may nguoi dung, khong phai server', () => {
    expect(shouldIgnoreLoopbackBase('http://127.0.0.1:5000', 'http://192.168.1.20:4180')).toBe(true);
    expect(shouldIgnoreLoopbackBase('http://localhost:5000', 'http://192.168.1.20:4180')).toBe(true);
    expect(shouldIgnoreLoopbackBase('http://127.0.0.1:5000', 'http://kpi-server:4180')).toBe(true);
  });

  it('trang cung o loopback thi giu base — nguoi dung dang ngoi tren chinh may server', () => {
    expect(shouldIgnoreLoopbackBase('http://127.0.0.1:5000', 'http://127.0.0.1:4180')).toBe(false);
    expect(shouldIgnoreLoopbackBase('http://localhost:5000', 'http://localhost:4180')).toBe(false);
    expect(shouldIgnoreLoopbackBase('http://127.0.0.1:5000', 'http://localhost:4180')).toBe(false);
  });

  it('base khong phai loopback thi khong can thiep — de cho luat cross-site quyet', () => {
    expect(shouldIgnoreLoopbackBase('https://api.example.com', 'http://192.168.1.20:4180')).toBe(false);
    expect(shouldIgnoreLoopbackBase('http://192.168.1.20:5000', 'http://192.168.1.20:4180')).toBe(false);
  });

  it('thieu input hoac input khong parse duoc thi bao thu giu nguyen', () => {
    expect(shouldIgnoreLoopbackBase('', 'http://192.168.1.20:4180')).toBe(false);
    expect(shouldIgnoreLoopbackBase('http://127.0.0.1:5000', undefined)).toBe(false);
    expect(shouldIgnoreLoopbackBase('not-a-url', 'http://192.168.1.20:4180')).toBe(false);
  });
});
