import { describe, expect, it, vi } from 'vitest';
import { createOperationsReader } from '../../server-v4/src/modules/ai-assistant/aiOperations.ts';

const admin = {
  username: 'a',
  name: 'A',
  role: 'admin',
  permissions: { aiUse: true, accountManage: true, syncManage: true },
};

function fixture(sync: Record<string, unknown> = {}, fail = '') {
  const readStatus = vi.fn(async () => ({ enabled: true, smtpConfigured: true }));
  const listSchedules = vi.fn(async () => [
    { id: 'a', name: 'Tổng hợp tuần', active: true },
    { id: 'b', active: true },
    { id: 'disabled', active: false },
  ]);
  const query = vi.fn(async (sql: string, args?: unknown[]) => {
    if (fail && sql.includes(fail)) throw Error('private details');
    if (sql.includes('partner_link_reviews')) return { rows: [{ role: 'direct', codes: [], legacyCodes: ['1'] }] };
    if (sql.includes('import_jobs')) {
      expect(sql).toContain("reason NOT LIKE 'auto:%'");
      expect(sql).toContain("actor <> 'auto-sync'");
      return { rows: [{ manual_at: '2026-12-20T02:00:00Z' }] };
    }
    if (sql.includes('declaration_operator_view')) return { rows: [{ total: '1234' }] };
    if (sql.includes('payer_decision')) return { rows: [{ total: 3 }] };
    if (sql.includes('config_documents'))
      return {
        rows: [
          {
            last_success: new Date(Date.now() - 60 * 3600_000),
            last_failure: new Date(),
            last_failure_summary: 'private details',
          },
        ],
      };
    if (sql.includes('report_delivery_runs')) {
      expect(args).toEqual([['a', 'b']]);
      return {
        rows: [
          { schedule_id: 'a', is_test: false, status: 'failed', created_at: '2026-12-19T02:00:00Z' },
          { is_test: false, status: 'sent', created_at: '2026-12-20T02:00:00Z' },
          { is_test: true, status: 'sent', created_at: '2026-12-21T02:00:00Z' },
        ],
      };
    }
    throw Error('unexpected source');
  });
  const readSync = vi.fn(async () => ({
    health: 'ok',
    enabled: true,
    lastSuccessAt: '2026-12-18T01:00:00Z',
    lastError: 'private details',
    ...sync,
  }));
  const read = createOperationsReader({ query } as never, readSync, {
    readStatus,
    tickDeps: { listSchedules },
  } as never);
  return { read, query, readSync, readStatus, listSchedules };
}

describe('Bản tin vận hành nội bộ', () => {
  it('chặn từ trước khi đọc khi thiếu quyền, chỉ đọc nguồn đã được cấp', async () => {
    const t = fixture();
    for (const actor of [
      { ...admin, role: 'lead' },
      { ...admin, permissions: { aiUse: false } },
    ]) {
      expect((await t.read(actor)).items).toEqual([]);
    }
    expect(t.query).not.toHaveBeenCalled();
    const { items } = await t.read({ ...admin, permissions: { aiUse: true, importEdit: true } });
    expect(items.map((x) => x.id)).toEqual(['mismatch', 'payers']);
    expect(t.readSync).not.toHaveBeenCalled();
    expect(t.readStatus).not.toHaveBeenCalled();
  });

  it('giữ mốc thành công tự động riêng khi đang chạy, nhóm lỗi theo lịch và ẩn chi tiết nhạy cảm', async () => {
    const t = fixture({ running: true, consecutiveFailures: 3 });
    const { items, checkedAt } = await t.read(admin);
    expect(Date.parse(checkedAt)).toBeGreaterThan(0);
    expect(items).toHaveLength(6);
    const byId = Object.fromEntries(items.map((x) => [x.id, x]));
    expect(byId['sync-failing'].detail).toMatch(/đang chạy/i);
    expect(byId['sync-failing'].detail).toContain('08:00 18/12/2026');
    expect(byId['sync-failing'].detail).toContain('09:00 20/12/2026');
    expect(byId.mismatch.detail).toContain('1.234');
    expect(byId.mismatch.href).toContain('range=all&flags=mismatch');
    expect(byId['partner-links']).toMatchObject({ level: 'warning', href: expect.stringContaining('partnerReview=1') });
    expect(byId.payers.detail).toContain('3 tờ');
    expect(byId.payers.href).toContain('payers=1');
    expect(byId['backup-stale'].level).toBe('error');
    expect(byId['sync-failing'].href).toContain('importTab=settings&importSection=filters');
    expect(byId.reports.level).toBe('error');
    expect(byId.reports.detail).toContain('1/2');
    expect(byId.reports.detail).toContain('Tổng hợp tuần');
    expect(byId.reports.detail).toContain('09:00 19/12/2026');
    expect(byId.reports.detail).toMatch(/gửi thử/i);
    expect(t.readStatus).toHaveBeenCalledWith(false);
    expect(JSON.stringify(items)).not.toContain('private details');
  });

  it('một nguồn lỗi không hiện số 0 hoặc làm mất các nguồn khác', async () => {
    const { items } = await fixture({ health: 'off', enabled: false }, 'payer_decision').read(admin);
    expect(items.find((x) => x.id === 'payers')?.level).toBe('unknown');
    expect(items.find((x) => x.id === 'sync')?.detail).toContain('tắt');
    expect(items.find((x) => x.id === 'mismatch')?.level).toBe('warning');
    expect(JSON.stringify(items)).not.toContain('private details');
  });

  it('nêu rõ khi máy chủ tắt lịch ECUS dù cấu hình lưu đang bật', async () => {
    const t = fixture({ enabled: true, tickerActive: false, health: 'ok' });
    const { items } = await t.read(admin);
    expect(items.find((i) => i.id === 'sync')?.detail).toContain('máy chủ');
  });

  it('không lấy lượt thử làm kết quả gửi tự động', async () => {
    const t = fixture();
    t.query.mockResolvedValueOnce({ rows: [{ is_test: true, status: 'failed', created_at: '2026-12-21T02:00:00Z' }] });
    const { items } = await t.read({ ...admin, permissions: { aiUse: true, reportsSchedule: true } });
    expect(items[0].detail).toMatch(/chưa có lượt gửi theo lịch/i);
    expect(items[0].detail).toMatch(/gửi thử.*lỗi/i);
    expect(items[0].level).not.toBe('error');
  });
});
