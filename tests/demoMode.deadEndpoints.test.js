// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DEAD_ENDPOINTS = [
  '/api/v4/backups/summary',
  '/api/v4/backups/files',
  '/api/v4/backups/schedule',
  '/api/v4/backups/run',
  '/api/v4/backups/restore',
  '/api/v4/data-health/summary',
  '/api/data-health/summary',
  '/api/v4/duplicate-policy',
  '/api/duplicate-policy',
  '/api/v4/alerts/notifications',
  '/api/notifications',
];

const DEAD_SYMBOLS = [
  'buildBackupSummary',
  'buildDataHealthSummary',
  'backupFiles',
  'backupSchedule',
  'duplicatePolicy',
];

describe('demoMode — loại bỏ endpoint đã xóa (cng-onyk)', () => {
  const originalFetch = window.fetch;
  const originalEventSource = window.EventSource;

  afterEach(() => {
    delete window.__kpiDemoMode;
    window.fetch = originalFetch;
    window.EventSource = originalEventSource;
  });

  it('không còn chuỗi endpoint đã xóa trong src/demo/demoMode.js', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/demo/demoMode.js'), 'utf8');
    for (const endpoint of DEAD_ENDPOINTS) {
      expect(src, `vẫn còn endpoint chết ${endpoint}`).not.toContain(endpoint);
    }
  });

  it('không còn hàm phụ và dữ liệu mẫu chỉ phục vụ các endpoint đã xóa', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/demo/demoMode.js'), 'utf8');
    for (const symbol of DEAD_SYMBOLS) {
      expect(src, `vẫn còn symbol chết ${symbol}`).not.toContain(symbol);
    }
  });

  it('enableDemoMode chuyển tiếp các endpoint đã xóa và /api/v4/admin/* tới fetch gốc thay vì giả lập', async () => {
    const fallbackFetch = vi.fn(async (url) => new Response(JSON.stringify({ passthrough: url }), { status: 404 }));
    window.fetch = fallbackFetch;

    const { enableDemoMode } = await import('../src/demo/demoMode.js');
    await enableDemoMode();

    // Endpoint còn tồn tại vẫn được giả lập
    const sessionRes = await window.fetch('/api/v4/auth/session');
    expect(sessionRes.status).toBe(200);
    expect(fallbackFetch).not.toHaveBeenCalled();

    // Endpoint đã xóa và khu quản trị không bị giả lập
    const unmocked = [
      '/api/v4/backups/summary',
      '/api/v4/data-health/summary',
      '/api/v4/duplicate-policy',
      '/api/v4/alerts/notifications',
      '/api/v4/admin/users',
    ];
    for (const url of unmocked) {
      const res = await window.fetch(url);
      expect(res.status, `${url} không được giả lập 200`).toBe(404);
    }
    expect(fallbackFetch).toHaveBeenCalledTimes(unmocked.length);
  });
});
