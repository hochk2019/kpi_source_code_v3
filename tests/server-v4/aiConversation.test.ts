import { describe, it, expect, vi } from 'vitest';
import { AiService } from '../../server-v4/src/modules/ai-assistant/aiService.ts';
import { createMemoryAiStore, normalizeAiSettings } from '../../server-v4/src/modules/ai-assistant/aiStore.ts';

const admin = { username: 'admin', role: 'admin', name: 'Lan', permissions: { aiUse: true, accountManage: true } };
const month = { from: '2026-12-01', to: '2026-12-31' };
const today = { from: '2027-01-01', to: '2027-01-01' };
function setup() {
  const store = createMemoryAiStore();
  const items = ['An', 'Bình', 'Chi', 'Dũng', 'Hiền', 'Nga'].map((name, i) => ({
    key: name, name, teamLabel: 'A', stats: { kpi: 16 - i, decls: 1 + i },
  }));
  const readReport = vi.fn(async () => ({
    staff: { items }, teams: { items: [] }, summary: { summary: { decls: 21, kpi: 81 } },
  }));
  const requests: { role: string; content: string }[][] = [];
  const replies: string[] = [];
  const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
    requests.push(JSON.parse(String(init?.body)).messages);
    return Response.json({ choices: [{ message: { content: replies.shift() || 'Được rồi.' } }] });
  });
  const service = new AiService({ store, readReport, fetchImpl, now: () => new Date('2026-12-31T17:05:00Z') });
  const connect = () => service.saveConnection(admin, { name: 'Thử', baseUrl: 'https://ai.test/v1', model: 'test' });
  return { service, readReport, requests, replies, items, connect, fetchImpl, store };
}

describe('Trợ lý đọc báo cáo theo từng lượt', () => {
  it('dùng đúng kỳ đã chọn dù mô hình tự đổi ngày và không mở thẻ ghi khi chỉ hỏi số liệu', async () => {
    const t = setup();
    await t.connect();
    const calls = [{ name: 'de_nghi_ghi_nho', arguments: JSON.stringify({ noi_dung: 'Ghi sai' }) },
      { name: 'kpi_doanh_nghiep', arguments: JSON.stringify({ tu_ngay: '2026-01-01', den_ngay: '2026-01-31' }) }];
    t.fetchImpl.mockResolvedValueOnce(Response.json({ choices: [{ message: { tool_calls:
      calls.map((fn, i) => ({ id: String(i), type: 'function', function: fn })) } }] }));
    await t.service.chat(admin, { message: 'Khách nào giảm hôm nay?', context: month });
    expect(t.readReport).toHaveBeenCalledWith(today.from, today.to);
    expect(t.readReport).not.toHaveBeenCalledWith('2026-01-01', '2026-01-31');
    expect(await t.store.listLearnings()).toHaveLength(0);
  });
  it('hỏi lại ngày, nhận ngày bổ sung và vẫn hiểu đối tượng vừa hỏi', async () => {
    const t = setup();
    const first = await t.service.chat(admin, { message: 'Ai cao nhất KPI ngày 31/02/2026?' });
    const result = await t.service.chat(admin, { message: '28/02/2026', conversationId: first.conversationId });
    expect(result.message.text).toMatch(/Dẫn đầu KPI.*An/);
    expect(result.period?.from).toBe('2026-02-28');
  });
  it('câu hỏi phổ thông trên hồ sơ không gửi bộ lọc hoặc mở công cụ nghiệp vụ', async () => {
    const t = setup();
    await t.connect();
    const context = { page: 'Tờ khai', local: true, external: true, filters: { decl: '12345678901_' } };
    t.replies.push('Hẹn quý khách lúc 15h.', '12 × 5 = 60.');
    for (const message of ['Soạn email cho khách hẹn lúc 15h', '12 nhân 5 bằng bao nhiêu?']) {
      const out = await t.service.chat(admin, { message, context });
      expect(out.message.text).toMatch(/15h|60/);
      const body = JSON.parse(String(t.fetchImpl.mock.calls.at(-1)?.[1]?.body));
      expect(body.tools).toBeUndefined();
      expect(JSON.stringify(body)).not.toContain('12345678901');
    }
    expect(t.readReport).not.toHaveBeenCalled();
  });
  it('không thực thi công cụ bất ngờ khi dịch câu', async () => {
    const t = setup();
    await t.connect();
    t.fetchImpl.mockResolvedValueOnce(Response.json({ choices: [{ message: { tool_calls: [
      { id: 'bad', type: 'function', function: { name: 'de_nghi_ghi_nho', arguments: JSON.stringify({ noi_dung: 'Riêng tư' }) } },
    ] } }] }));
    await t.service.chat(admin, { message: 'Dịch sang tiếng Anh câu này' });
    expect(await t.store.listLearnings()).toHaveLength(0);
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
  });
  it('không tự chọn tổng tuần hay tháng khi hỏi theo thứ hoặc số ngày', async () => {
    const t = setup();
    for (const message of ['KPI thứ 5 tuần này', 'KPI 7 ngày qua']) {
      const out = await t.service.chat(admin, { message, context: { local: true } });
      expect(out.message.text).toContain('ngày');
    }
    expect(t.readReport).not.toHaveBeenCalled();
  });
  it('hôm nay theo giờ Việt Nam, hỏi hạng 5 đọc lại đúng ngày, đổi sang hôm qua', async () => {
    const t = setup();
    const first = await t.service.chat(admin, { message: 'KPI hôm nay thế nào? ai cao nhất ngày hôm nay', context: month });
    expect(first.period).toEqual(today);
    expect(first.message.text).toContain('An — 16 điểm KPI');
    expect(first.message.text).toContain('21 tờ khai');
    t.items[4].stats.kpi = 2;
    const next = (message: string) => t.service.chat(admin, { message, context: month, conversationId: first.conversationId });
    const fifth = await next('ai cao thứ 5');
    expect(fifth.period).toEqual(today);
    expect(fifth.message.text).toMatch(/Hạng 5.*Nga/);
    expect(fifth.message.text).toContain('from=2027-01-01&to=2027-01-01');
    expect(t.readReport).toHaveBeenCalledTimes(2);
    const yesterday = await next('còn hôm qua thì sao?');
    expect(yesterday.period).toEqual({ from: '2026-12-31', to: '2026-12-31' });
    expect(yesterday.message.text).toMatch(/Hạng 5.*Nga/);
    expect((await next('Ai dẫn đầu KPI kỳ đang xem?')).period).toEqual(month);
    expect(t.requests).toHaveLength(0);
  });
  it('hỏi lại tiêu chí, hiểu câu trả lời ngắn và không lẫn cuộc khác', async () => {
    const t = setup();
    const question = await t.service.chat(admin, { message: 'Ai đứng thứ 2 hôm nay?' });
    expect(question.message.text).toMatch(/điểm KPI.*số tờ khai/);
    expect(question.message.period).toBeUndefined();
    expect(t.readReport).not.toHaveBeenCalled();
    const reply = await t.service.chat(admin, { conversationId: question.conversationId, message: 'theo số tờ' });
    expect(reply.message.text).toMatch(/Hạng 2.*Hiền/);
    expect(reply.period).toEqual(today);
    const other = await t.service.chat(admin, { message: 'ai cao thứ 5' });
    expect(other.message.text).toMatch(/điểm KPI.*số tờ khai/);
  });
  it.each([
    ['KPI ngày 28/02/2026', '2026-02-28', '2026-02-28'],
    ['Tổng quan KPI tháng 2/2024', '2024-02-01', '2024-02-29'],
    ['KPI tháng trước', '2026-12-01', '2026-12-31'],
    ['KPI tuần này', '2026-12-28', '2027-01-03'],
    ['KPI từ 23/12/2026 đến 25/12/2026', '2026-12-23', '2026-12-25'],
  ])('%s', async (message, from, to) => {
    const t = setup();
    const result = await t.service.chat(admin, { message, context: { local: true, periodScope: 'all' } });
    expect(result.period).toEqual({ from, to });
    expect(t.readReport).toHaveBeenCalledWith(from, to, undefined);
  });
  it('không suy diễn ngày sai hoặc hai kỳ thành tổng cả tháng', async () => {
    const t = setup();
    for (const message of ['KPI ngày 31/02/2026', 'KPI hôm nay và hôm qua']) {
      const out = await t.service.chat(admin, { message, context: month });
      expect(out.message.text).toMatch(/ngày|kỳ/);
    }
    expect(t.readReport).not.toHaveBeenCalled();
  });
  it('hướng dẫn thao tác và tự tìm lại ghi chú mới, đúng chủ sở hữu', async () => {
    const t = setup();
    const help = await t.service.chat(admin, { message: 'Làm sao để xử lý lệch ECUS?', context: { local: true } });
    expect(help.message.text).toMatch(/Tờ khai.*Công cụ.*Xử lý lệch ECUS/);
    expect(help.message.period).toBeUndefined();
    await t.service.saveNote(admin, { body: 'Hãng Lam Sơn đối chiếu vào thứ sáu.' });
    await t.service.saveNote({ ...admin, username: 'other' }, { body: 'Lam Sơn riêng tư khác' });
    await t.service.saveNote(admin, { body: 'Lam Sơn đang chờ duyệt', scope: 'shared' });
    const answer = await t.service.chat(admin, { message: 'Lam Sơn đối chiếu khi nào?', context: { local: true } });
    expect(answer.message.text).toContain('thứ sáu');
    expect(answer.message.text).not.toMatch(/riêng tư|chờ duyệt/);
    expect(t.readReport).not.toHaveBeenCalled();
  });
  it('giữ ngữ nghĩa câu hỏi tự do và các con số phổ thông, lịch sử nội bộ ở lại máy chủ', async () => {
    const t = setup();
    await t.connect();
    const first = await t.service.chat(admin, { message: 'KPI của An', context: { local: true } });
    const ask = (message: string) => t.service.chat(admin, { message, conversationId: first.conversationId, context: { external: true, periodScope: 'all' } });
    t.replies.push('12 × 5 = 60.', '60 cộng 4 là 64.');
    const out = await ask('12 nhân 5 bằng bao nhiêu?');
    expect(out.message.text).toContain('60');
    expect(out.message.period).toBeUndefined();
    expect((await ask('cộng thêm 4 thì sao?')).message.text).toContain('64');
    expect(t.requests[1].map(m => m.content)).toContain('12 nhân 5 bằng bao nhiêu?');
    expect(t.requests[1].map(m => m.content)).toContain('12 × 5 = 60.');
    expect(JSON.stringify(t.requests)).not.toMatch(/KPI của An|16 điểm KPI|chỉ trả lời về số liệu KPI/i);
  });
  it('mặc định hệ thống bật, quản trị tắt được, mỗi người có thể ghi đè', async () => {
    const t = setup();
    await t.connect();
    expect(normalizeAiSettings({}).externalDefault).toBe(true);
    expect((await t.service.status(admin)).externalDefault).toBe(true);
    await t.service.saveSettings(admin, { externalDefault: false });
    expect((await t.service.status(admin)).externalDefault).toBe(false);
    await t.service.chat(admin, { message: 'Xin chào' });
    expect(t.requests).toHaveLength(0);
    await t.service.chat(admin, { message: 'Xin chào', context: { external: true } });
    expect(t.requests[0].at(-1)?.content).toBe('Xin chào');
    await t.service.chat(admin, { message: 'Hãy soạn email', context: { local: true } });
    expect(t.requests).toHaveLength(1);
  });
});
