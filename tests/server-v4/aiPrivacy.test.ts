import { expect, it, vi } from 'vitest';
import { AiService } from '../../server-v4/src/modules/ai-assistant/aiService.ts';
import { createMemoryAiStore } from '../../server-v4/src/modules/ai-assistant/aiStore.ts';
import { scopedReport, privateQuestion } from '../../server-v4/src/modules/ai-assistant/aiPrivacy.ts';

const actor = {
  username: 'u',
  role: 'staff',
  permissions: { aiUse: true },
  name: 'An',
  memberName: 'An',
  teamName: 'A',
};
const items = ['An', 'Bình', 'Chi'].map((name, i) => ({
  name,
  key: name,
  teamLabel: i === 2 ? 'B' : 'A',
  stats: { decls: i + 1, kpi: i + 2 },
  companies: [{ mst: String(i + 1), cong_ty: name, decls: i + 1 }],
}));
const view = {
  summary: {
    summary: { decls: 6 },
    previous: { secret: 'hidden' },
    adjustments: { list: [{ staffName: 'Chi', status: 'approved', totalPoints: 3 }] },
  },
  staff: { items },
  teams: { items: [] },
};
it('tách cá nhân, tổ và quản trị, kể cả tổng và dữ liệu kỳ trước', () => {
  const personal = scopedReport(view, actor);
  expect(personal.summary.summary).toMatchObject({ decls: 1, kpi: 2 });
  expect(JSON.stringify(personal)).not.toMatch(/Chi|Bình|hidden/);
  expect(scopedReport(view, { ...actor, role: 'lead' }).staff.items).toHaveLength(2);
  expect(scopedReport(view, { ...actor, role: 'admin' })).toBe(view);
  expect(() => scopedReport(view, { ...actor, memberName: null })).toThrow();
});
it('chỉ gửi chủ đề, không gửi chuỗi riêng hay số của người hỏi', () => {
  expect(privateQuestion('KPI Công ty ABC 0909876543 An abc@test.invalid')).not.toMatch(/ABC|090|An|@|invalid/);
});
it('kho không kết nối vẫn hỏi KPI, nhận nguồn, sổ riêng không vào sổ chung', async () => {
  const fetchImpl = vi.fn();
  const service = new AiService({ store: createMemoryAiStore(), fetchImpl, readReport: async () => view });
  const answer = await service.chat(actor, {
    message: 'KPI của tôi',
    context: { local: true, from: '2026-12-01', to: '2026-12-31' },
  });
  expect(answer.message.text).toContain('2 điểm');
  expect(answer.message.text).toContain('Nguồn');
  expect(answer.message.text).not.toContain('Chi');
  await service.saveNote(actor, { body: 'Riêng của An' });
  expect((await service.notes(actor)).notes).toHaveLength(1);
  const admin = { ...actor, username: 'other', role: 'admin', permissions: { aiUse: true, accountManage: true } };
  expect((await service.notes(admin)).notes).toHaveLength(0);
  expect((await service.adminOverview(admin)).learnings).toHaveLength(0);
  await service.saveNote(actor, { body: 'Quy ước chung', scope: 'shared' });
  const [pending] = (await service.adminOverview(admin)).learnings;
  expect(pending.status).toBe('pending');
  await service.reviewLearning(admin, pending.id, { status: 'approved' });
  expect((await service.notes(admin)).notes.map((x) => x.body)).toEqual(['Quy ước chung']);
  await expect(service.readConversation({ ...actor, memberName: 'Bình' }, answer.conversationId)).rejects.toThrow(
    'Phạm vi',
  );
  await expect(
    service.chat({ ...actor, memberName: null }, { message: 'KPI', context: { local: true } }),
  ).rejects.toThrow('liên kết');
  expect(fetchImpl).not.toHaveBeenCalled();
});
it('đang xem tờ khai thì câu hỏi đọc đúng hồ sơ nội bộ, không lấy tổng cả kỳ', async () => {
  const readEvidence = vi.fn(async () => ({ lines: ['Tờ mẫu có 2 điểm'], source: 'Phân công và quy tắc' }));
  const readReport = vi.fn(async () => view);
  const service = new AiService({ store: createMemoryAiStore(), readEvidence, readReport });
  const reply = await service.chat(actor, {
    message: 'Tờ này tính điểm thế nào?',
    context: { filters: { decl: '123_' } },
  });
  expect(reply.message.text).toContain('Tờ mẫu có 2 điểm');
  expect(readReport).not.toHaveBeenCalled();
  expect(readEvidence).toHaveBeenCalledWith(actor, { kind: 'declaration', id: '123_' });
});
it('ưu tiên câu hỏi xếp hạng trên tab doanh nghiệp, câu cá nhân chỉ xem một người trong tổ', async () => {
  const service = new AiService({ store: createMemoryAiStore(), readReport: async () => view });
  const lead = { ...actor, role: 'lead' };
  const rank = await service.chat(lead, {
    message: 'Ai đang dẫn đầu KPI?',
    context: { filters: { view: 'companies' } },
  });
  expect(rank.message.text).toContain('Bình');
  expect(rank.message.text).not.toContain('Chi');
  const mine = await service.chat(lead, { message: 'KPI của tôi', context: { local: true } });
  expect(mine.message.text).toContain('An');
  expect(mine.message.text).not.toContain('Bình');
  const noMember = await service.chat(
    { ...lead, memberName: null },
    { message: 'KPI của tôi', context: { local: true } },
  );
  expect(noMember.message.text).toContain('liên kết');
});
it('không lấy tổng khi có tên, ngày hoặc số tờ cụ thể', async () => {
  const service = new AiService({ store: createMemoryAiStore(), readReport: async () => view });
  const lead = { ...actor, role: 'lead' };
  const one = await service.chat(lead, { message: 'KPI của Bình' });
  expect(one.message.text).toContain('Bình');
  expect(one.message.text).not.toContain('An —');
  expect((await service.chat(lead, { message: 'Tờ khai 123456789012' })).message.text).not.toContain('3 tờ khai');
  const month = await service.chat(lead, { message: 'KPI tháng 11/2026' });
  expect(month.period).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  expect(month.message.text).toContain('3 tờ khai');
  expect(month.message.text).not.toContain('6 tờ khai');
});
it('không thay tổng lọc theo loại hình bằng số toàn công ty', async () => {
  const service = new AiService({ store: createMemoryAiStore(), readReport: async () => view });
  const reply = await service.chat(actor, {
    message: 'Có bao nhiêu tờ?',
    context: { local: true, filters: { type: 'A11' } },
  });
  expect(reply.message.text).toContain('bộ lọc');
});
