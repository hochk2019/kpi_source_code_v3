import { describe, expect, it, vi } from 'vitest';
import { localOnly, localReply } from '../../server-v4/src/modules/ai-assistant/aiLocal.ts';
import { scopedReport } from '../../server-v4/src/modules/ai-assistant/aiPrivacy.ts';
import { createMemoryAiStore, DEFAULT_AI_SETTINGS } from '../../server-v4/src/modules/ai-assistant/aiStore.ts';
import { type AiToolContext, UNASSIGNED_STAFF_KEY } from '../../server-v4/src/modules/ai-assistant/aiTools.ts';

const person = (name: string, kpi: number, decls: number, teamLabel = 'Tổ 1') => ({
  key: name, name, stats: { kpi, decls }, teamLabel,
});
const staff = [
  person('Hòa', 27, 3), person('Bình', 23, 4), person('Hằng', 30, 1),
  person('Hà', 20, 2), person('Thảo', 28, 6), person('Lan', 20, 5),
  { ...person('Quản lý', 80, 16), countOnly: true },
  { ...person('Chưa gán', 99, 98), key: UNASSIGNED_STAFF_KEY },
  person('Không phát sinh', 0, 0),
];
function context(items = staff, teamName = '') {
  const actor = { name: 'An', username: 'an', role: teamName ? 'lead' : 'admin', teamName, permissions: { aiUse: true } };
  const report = { staff: { items }, teams: { items: [] }, summary: {} };
  return {
    actor, store: createMemoryAiStore(), settings: DEFAULT_AI_SETTINGS,
    readReport: vi.fn(async () => scopedReport(report, actor)),
    period: { from: '2026-12-31', to: '2026-12-31' },
    newId: () => 'unused', now: () => '2026-12-31T03:00:00.000Z', conversationId: 'test', canAssignMst: false,
  } satisfies AiToolContext;
}

describe('Xếp hạng nhân viên theo kỳ và phạm vi đã xác định', () => {
  it.each(['ai cao thứ 5 KPI', 'hạng 5 KPI', 'nhân viên đứng thứ năm về điểm KPI'])('%s', async question => {
    const ctx = context();
    expect(localOnly(question)).toBe(true);
    const reply = await localReply(question, ctx, {});
    expect(reply.text).toMatch(/Hạng 5.*Hà.*20 điểm KPI/);
    expect(reply.text).toMatch(/cùng điểm.*Lan/i);
    expect(reply.text).not.toMatch(/Chưa gán|Quản lý|Bình/);
    expect(reply.text).toContain('view=staff&range=custom&from=2026-12-31&to=2026-12-31');
    expect(ctx.readReport).toHaveBeenCalledTimes(1);
    expect(ctx.readReport).toHaveBeenCalledWith('2026-12-31', '2026-12-31');
  });

  it('lấy thứ hai và top theo phạm vi tổ với tổng đã cộng điều chỉnh', async () => {
    const ctx = context([...staff, person('Tổ khác', 100, 8, 'Tổ 2')], 'Tổ 1');
    const second = await localReply('đứng thứ hai KPI', ctx, {});
    expect(second.text).toMatch(/Hạng 2.*Thảo.*28 điểm KPI/);
    expect(second.text).not.toContain('Tổ khác');
    const top = await localReply('top 3 nhân viên KPI', ctx, {});
    expect(top.text).toMatch(/Hạng 1.*Hằng.*\n.*Hạng 2.*Thảo.*\n.*Hạng 3.*Hòa/);
    expect(top.text).not.toMatch(/Bình|Tổ khác/);
  });

  it('sắp thứ tự theo số tờ thay vì điểm và tính cả người chỉ đếm tờ', async () => {
    const ctx = context();
    expect((await localReply('Ai đứng thứ 2 theo số tờ?', ctx, {})).text).toMatch(/Hạng 2.*Thảo.*6 tờ khai/);
    expect((await localReply('top 2 số tờ', ctx, {})).text).toMatch(/Quản lý.*16 tờ khai.*chỉ đếm tờ/);
  });

  it('tìm hạng bên ngoài 40 người đầu và báo rõ khi thiếu hạng', async () => {
    const ctx = context(Array.from({ length: 45 }, (_, i) => person('Tên ' + i, 60 - i, i + 1)));
    expect((await localReply('hạng 43 KPI', ctx, {})).text).toContain('Tên 42 — 18 điểm KPI');
    expect((await localReply('top 2 số tờ', ctx, {})).text).toContain('Tên 44 — 45 tờ khai');
    const result = await localReply('ai cao thứ 7 KPI', context(), {});
    expect(result.text).toMatch(/6 người.*hạng 7/);
    expect(result.text).not.toContain('Không phát sinh');
  });

  it('phân biệt thứ trong tuần và hạng nhân viên, giữ cách trả lời người dẫn đầu', async () => {
    const ctx = context();
    expect(localOnly('KPI thứ 5 tuần này thế nào?')).toBe(false);
    expect((await localReply('KPI thế nào? ai cao nhất', ctx, {})).text).toContain('Hằng — 30 điểm KPI');
  });
});
