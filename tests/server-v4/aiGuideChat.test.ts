import { describe, expect, it, vi } from 'vitest';
import { AiService } from '../../server-v4/src/modules/ai-assistant/aiService.ts';
import { createMemoryAiStore } from '../../server-v4/src/modules/ai-assistant/aiStore.ts';

const user = { username: 'admin', role: 'admin', name: 'Quản trị', permissions: { aiUse: true, accountManage: true } };
const question = 'Muốn đổi người xử lý hàng nhập cho một doanh nghiệp thì vào mục nào?';
async function setup() {
  const store = createMemoryAiStore();
  const readReport = vi.fn(async () => ({ summary: { summary: { decls: 17 } }, staff: { items: [] }, teams: { items: [] } }));
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.endsWith('/embeddings')) return Response.json({ choices: [{ message: { content: 'Trả lời thông thường.' } }] });
    const { input } = JSON.parse(String(init?.body));
    return Response.json({ data: input.map((s: string, index: number) => ({
      index, embedding: [Number(index === 0 || s.includes('Chuyển giao')), Number(index !== 0 && !s.includes('Chuyển giao')), ...Array(1022).fill(0)],
    })), usage: { prompt_tokens: 43 } });
  });
  const service = new AiService({ store, readReport, fetchImpl });
  await service.saveConnection(user, { name: 'CF', baseUrl: 'https://api.cloudflare.com/client/v4/accounts/' + 'a'.repeat(32) + '/ai/v1', model: 'chat', apiKey: 'test' });
  const ask = (message: string, context: object = {external:true}, conversationId?: string) => service.chat(user, {message, context, conversationId});
  return { store, service, readReport, fetchImpl, ask };
}
describe('Trợ lý tìm hướng dẫn theo nghĩa', () => {
  it('ưu tiên xếp hạng và tổng quan dù câu hỏi mở đầu bằng chỉ mình', async () => {
    const t = await setup();
    for (const q of ['Chỉ mình ai dẫn đầu KPI hôm nay?', 'Chỉ mình nhân viên nào cao nhất KPI?', 'Chỉ mình tổng quan KPI']) {
      const { message } = await t.ask(q);
      expect(message.text).toContain('Nguồn báo cáo KPI');
    }
    expect(t.fetchImpl).not.toHaveBeenCalled();
  });
  it('không gọi embeddings cho số liệu, ghi chú, hướng dẫn đã khớp, khi tắt AI hoặc có hồ sơ đang lọc', async () => {
    const t = await setup();
    await t.ask(question, {local:true});
    await t.ask('Ai dẫn đầu KPI hôm nay?');
    await t.ask('Làm sao để xử lý lệch ECUS?');
    await t.ask(question, {external:true, local:true, filters:{mst:'0100000000'}});
    await t.service.saveNote(user, {body:'Quy ước trên phần mềm là lưu vào thứ hai.'});
    await t.ask('Quy ước trên phần mềm lưu ở đâu?');
    expect(t.fetchImpl).not.toHaveBeenCalled();
  });
  it('hỏi lại khi không phân biệt được hai mục, ghi ngân sách và chặn lượt ngoài tiếp theo', async () => {
    const t = await setup();
    await t.service.saveSettings(user,{ monthlyTokenBudget: 10 });
    t.fetchImpl.mockImplementationOnce(async (_url, init) => Response.json({
      data: JSON.parse(String(init?.body)).input.map((_:string, index:number) => ({index, embedding:Array(1024).fill(1)})),
    }));
    expect((await t.ask(question)).message.text).toContain('trang nào');
    await expect(t.ask(question)).rejects.toMatchObject({code:'monthly_budget'});
    expect((await t.ask('Tổng quan KPI hôm nay')).message.text).toContain('17 tờ khai');
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
  });
  it('khi Cloudflare từ chối thì hướng dẫn nội bộ và báo cáo vẫn dùng được', async () => {
    const t = await setup();
    t.fetchImpl.mockResolvedValueOnce(new Response(null,{status:429}));
    expect((await t.ask(question)).message.text).toContain('tạm thời');
    expect((await t.ask(question)).message.text).toContain('tạm thời');
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
    expect((await t.ask('Sửa vai trò đại lý ở đâu?')).message.text).toContain('Đối tác dịch vụ');
    expect((await t.ask('Tổng quan KPI hôm nay')).message.text).toContain('17 tờ khai');
  });
  it('chỉ gửi câu hỏi và tài liệu tĩnh, trả đúng nguồn, không đọc dữ liệu hay gọi chat thêm', async () => {
    const t = await setup();
    await t.service.saveNote(user, { body: 'Mục riêng cần giữ kín.' });
    const prior = await t.ask('Dữ liệu riêng tư', { local: true });
    const reply = await t.ask(question, {external:true, page:'Quản trị',from:'2026-01-01',to:'2026-01-31'}, prior.conversationId);
    expect(reply.message.text).toMatch(/mstTab=mst.*Chuyển giao/);
    expect(reply.message.steps[0].label).toContain('BGE-M3');
    expect(reply.message.connectionName).toBe('Cloudflare BGE-M3');
    expect(reply.period).toBeUndefined();
    expect(t.readReport).not.toHaveBeenCalled();
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
    const body = String(t.fetchImpl.mock.calls[0][1]?.body);
    expect(body).not.toMatch(/Mục riêng|Dữ liệu riêng|2026-01-01|messages/);
    expect(JSON.parse(body).input[0]).toBe(question);
    expect(await t.store.tokensSince('2020-01-01')).toBe(43);
  });
});
