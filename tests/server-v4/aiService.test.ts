import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resetSecretBoxForTests } from '../../server-v4/src/config/secretBox.ts';
import { AiHttpError, AiService } from '../../server-v4/src/modules/ai-assistant/aiService.ts';
import { createMemoryAiStore } from '../../server-v4/src/modules/ai-assistant/aiStore.ts';

// spec ai-assistant: trợ lý hỏi số liệu qua công cụ, tự học, làm hộ có xác nhận, bản tin sáng, quản trị.
// AI thật không được gọi: fetch giả trả lời theo kịch bản.
const NOW = new Date('2026-12-21T09:00:00+07:00');
const perms = (extra = {}) => ({ aiUse: true, mstEdit: true, accountManage: false, ...extra });
const ADMIN = { username: 'admin', role: 'admin', name: 'Quản trị viên', permissions: perms({ accountManage: true }), memberName: null };
const LEAD = { username: 'lead', role: 'lead', name: 'Hằng', permissions: perms(), memberName: 'Nguyễn Thị Hằng', teamName:'Tổ 2' };
const VIEWER = { username: 'xem', role: 'staff', name: 'Chỉ xem', permissions: perms({ mstEdit: false }), memberName: 'Nguyễn Xuân Hòa' };
const NO_AI = { username: 'nv', role: 'staff', name: 'NV', permissions: perms({ aiUse: false }), memberName: null };

const VIEW = {
  summary: {
    summary: { decls: 10, import: 6, export: 4, kpi: 21.5 },
    previous: { range: { from: '2026-11-01', to: '2026-11-30' }, summary: { decls: 20, kpi: 40 } },
    comparison: { from: '2026-11-01', to: '2026-11-21', sameDays: true },
    companyInsights: {
      companyCount: 3,
      companies: [
        { mst: '0100000001', name: 'CÔNG TY A', decls: 6, isNew: false, prevSame: 9, prevFull: 12, status: '', channels: { do: 1 }, agency: 'JNB' },
        { mst: '0200000002', name: 'CÔNG TY B', decls: 3, isNew: true, prevSame: 0, prevFull: 0, status: 'new', channels: {} },
        { mst: '0300000003', name: 'CÔNG TY C', decls: 1, isNew: false, prevSame: 0, prevFull: 0, status: 'back', channels: {} },
      ],
      previousOnly: [{ mst: '0900000009', name: 'CÔNG TY KOMOS', prevFull: 71, prevSame: 47, lastDate: '2026-11-30', agency: '' }],
    },
    offices: [{ maHq: '18A3', displayName: 'HQ Bắc Ninh', decls: 8, prevDecls: 10, unassigned: 2, staff: [{ staffName: 'Nguyễn Thị Hằng', decls: 5 }] }],
    adjustments: { list: [{ staffName: 'Nguyễn Thị Hằng', month: '2026-12', totalPoints: 3, status: 'pending', companyName: 'CÔNG TY A', note: 'hỗ trợ' }], pendingCount: 1, approvedCount: 0, rejectedCount: 0, totalPoints: 0 },
  },
  staff: {
    items: [
      { key: 'hang', name: 'Nguyễn Thị Hằng', teamLabel: 'Tổ 2', stats: { decls: 6, import: 4, export: 2, kpi: 13 }, adjustmentSummary: { support: { points: 2 } }, companies: [{ mst: '0100000001', cong_ty: 'CÔNG TY A', decls: 5, kpi: 11 }, { mst: '0200000002', cong_ty: 'CÔNG TY B', decls: 1, kpi: 2 }] },
      { key: 'hoa', name: 'Nguyễn Xuân Hòa', teamLabel: 'Tổ 2', stats: { decls: 2, import: 1, export: 1, kpi: 5 }, adjustmentSummary: {}, companies: [{ mst: '0100000001', cong_ty: 'CÔNG TY A', decls: 1, kpi: 2 }, { mst: '0300000003', cong_ty: 'CÔNG TY C', decls: 1, kpi: 3 }] },
      { key: '__unassigned_staff__', name: 'Chưa gán', teamLabel: '', stats: { decls: 2, kpi: 3.5 }, adjustmentSummary: {}, companies: [{ mst: '0200000002', cong_ty: 'CÔNG TY B', decls: 2, kpi: 3.5 }] },
    ],
  },
  teams: { items: [{ key: 'to 2', name: 'Tổ 2', stats: { decls: 8, kpi: 18 } }] },
};

const say = (content: string) => ({ choices: [{ message: { role: 'assistant', content } }], usage: { prompt_tokens: 100, completion_tokens: 20 } });
const call = (name: string, args: unknown) => ({
  choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: `c-${name}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }],
  usage: { prompt_tokens: 50, completion_tokens: 10 },
});

import * as aiTools from '../../server-v4/src/modules/ai-assistant/aiTools.ts';
function setup(script: unknown[] = [], overrides: Record<string, unknown> = {}) {
  const tools = vi.spyOn(aiTools,'runAiTool').mockClear();
  const local = async (index:number) => (await tools.mock.results[index].value).result;
  const store = createMemoryAiStore();
  const requests: Array<{ url: string; body: { messages: Array<{ role: string; content: string }>; tools?: Array<{ function: { name: string } }> } }> = [];
  const queue = [...script];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    requests.push({ url, body: JSON.parse(String(init?.body ?? '{}')) });
    const next = queue.shift();
    if (next === 'down') return new Response('x', { status: 500 });
    return new Response(JSON.stringify(next ?? say('hết kịch bản')), { status: 200 });
  });
  const assignMst = vi.fn(async () => ({ saved: true }));
  const events = { record: vi.fn(async () => {}) };
  let id = 0;
  let now = NOW;
  const service = new AiService({
    store, fetchImpl: fetchImpl as never, assignMst, events,
    readReport: vi.fn(async () => structuredClone(VIEW)) as never,
    listAccounts: async () => [ADMIN, LEAD, NO_AI],
    now: () => now, newId: () => `id-${(id += 1)}`,
    ...overrides,
  });
  return { local, service, store, requests, fetchImpl, assignMst, events, queue, setNow: (d: Date) => { now = d; } };
}
async function connect(service: AiService) {
  return (await service.saveConnection(ADMIN, { name: 'Chính', baseUrl: 'https://ai.test/v1', model: 'm1', apiKey: 'sk-bi-mat' })).connection;
}
const code = (error: unknown) => (error instanceof AiHttpError ? `${error.status}:${error.code}` : String(error));

beforeEach(() => {
  process.env.KPI_CONFIG_ENCRYPTION_KEY = 'khoa-ma-hoa-danh-cho-test-dai-hon-32-ky-tu';
  resetSecretBoxForTests();
});

describe('AiService.chat — hỏi số liệu qua công cụ', () => {
  it('AI gọi công cụ, nhận số từ báo cáo, trả lời kèm các bước; lưu hội thoại và lượt dùng', async () => {
    const t = setup([call('kpi_doanh_nghiep', { loc: 'giam' }), say('**CÔNG TY A** giảm 9 → 6 tờ.')]);
    await connect(t.service);
    const out = await t.service.chat(ADMIN, { message: 'Khách nào giảm?', context: { page: 'Báo cáo KPI · Theo doanh nghiệp', from: '2026-12-01', to: '2026-12-31' } });

    expect(out.message).toMatchObject({ role: 'assistant', text: expect.stringContaining('[Nguồn báo cáo KPI]'), connectionName: 'Chính', steps: [
      { label: 'Đọc doanh nghiệp kỳ 01/12/2026–31/12/2026 (lọc: giảm)' },
      { label: 'Đã kiểm tra số và kỳ với báo cáo trong lượt này' },
    ] });
    const system = t.requests[0].body.messages[0].content;
    expect(system).toContain("Người hỏi: quản trị viên");
    expect(system).toContain('Đang xem: Báo cáo KPI · Theo doanh nghiệp');
    expect(system).toContain('Mọi con số phải lấy từ công cụ');
    const toolMessage = t.requests[1].body.messages.at(-1)!;
    expect(toolMessage.role).toBe('tool');
    expect(toolMessage.content).not.toMatch(/CÔNG TY A|0100000001|Hằng|JNB/);
    const data = await t.local(0);
    expect(data.doanh_nghiep).toEqual([expect.objectContaining({ ten: 'CÔNG TY A', mst: '0100000001', to_khai: 6, cung_ky_truoc: 9, chenh_lech: -3, nhan_vien: 'Nguyễn Thị Hằng (5 tờ), Nguyễn Xuân Hòa (1 tờ)', dai_ly: 'JNB', to_luong_do: 1 })]);
    expect(data.duong_dan).toBe('/?tab=reports&view=companies&range=custom&from=2026-12-01&to=2026-12-31');
    expect(await t.store.tokensSince('2026-01-01')).toBe(180);

    t.queue.push(say('Dạ.'));
    await t.service.chat(ADMIN, { conversationId: out.conversationId, message: 'Cảm ơn' });
    expect(t.requests[2].body.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect((await t.service.readConversation(ADMIN, out.conversationId)).messages).toHaveLength(4);
    await expect(t.service.readConversation(LEAD, out.conversationId)).rejects.toThrow('Không tìm thấy cuộc trò chuyện.');
  });

  it('lấy tổng tờ và điểm trực tiếp từ báo cáo, kể cả khi đang chọn dùng kết nối AI', async () => {
    const t = setup([say('Tổng 21,5 tờ và 10 điểm.')]);
    await connect(t.service);
    const out = await t.service.chat(ADMIN, {
      message: 'Tổng quan KPI kỳ này có bao nhiêu tờ khai và bao nhiêu điểm?',
    });
    expect(out.message.text).toContain('10 tờ khai, 21,5 điểm KPI');
    expect(out.message.text).toContain('view=overview');
    expect(out.message.connectionName).toBe('Nội bộ');
    expect(t.requests).toHaveLength(0);
  });

  it('kiểm tra số và ngày trước khi hiển thị, đối chiếu nội bộ nếu AI bịa dù đã gọi công cụ', async () => {
    const t = setup([
      call('kpi_hai_quan', {}),
      say('Chi cục [Mã 1] có 999 tờ từ 15/11/2025. [Xem báo cáo](/?tab=reports&view=hq)'),
    ]);
    await connect(t.service);
    const { message } = await t.service.chat(ADMIN, { message: 'Chi cục nào có nhiều tờ khai?' });
    expect(message.text).toContain('HQ Bắc Ninh (mã 18A3) — 8 tờ');
    expect(message.text).toContain('view=hq');
    expect(message.text).not.toMatch(/999 tờ|15\/11\/2025/);
    expect(message.steps).toContainEqual({ label: 'Đã tra lại số liệu trong báo cáo nội bộ' });
    expect(message.connectionName).toBe('Nội bộ');
    expect((await t.store.usageByUser('2026-01-01'))[0]?.tokens).toBe(180);
  });

  it('tra lại kỳ đang xem nếu AI gọi báo cáo sai kỳ dù câu trả lời dùng số có trong nguồn', async () => {
    const t = setup([
      call('kpi_hai_quan', { tu_ngay: '2025-10-01', den_ngay: '2025-10-31' }),
      say('Chi cục [Mã 1] có 8 tờ từ 01/10/2025 đến 31/10/2025.'),
    ]);
    await connect(t.service);
    const { message } = await t.service.chat(ADMIN, { message: 'Cho xem tờ khai theo chi cục hải quan' });
    expect(message.text).not.toContain('2025');
    expect(message.text).toContain('HQ Bắc Ninh (mã 18A3) — 8 tờ');
    expect(message.text).toContain('from=2026-12-01&to=2026-12-31');
    expect(message.connectionName).toBe('Nội bộ');
  });

  it('thử tra cứu nội bộ nếu AI trả số liệu khi chưa đọc báo cáo', async () => {
    const t = setup([say('Chi cục này có 999 tờ.')]);
    await connect(t.service);
    const { message } = await t.service.chat(ADMIN, { message: 'Xem số tờ khai theo hải quan' });
    expect(message.text).toContain('HQ Bắc Ninh (mã 18A3) — 8 tờ');
    expect(message.text).not.toContain('999');
    expect(message.connectionName).toBe('Nội bộ');
  });

  it('giữ cả số tờ hai kỳ khi tra lại câu hỏi doanh nghiệp giảm', async () => {
    const t = setup([call('kpi_doanh_nghiep', { loc: 'giam' }), say('Doanh nghiệp này giảm 999 tờ.')]);
    await connect(t.service);
    const { message } = await t.service.chat(ADMIN, { message: 'Doanh nghiệp nào có số tờ khai giảm trong kỳ này?' });
    expect(message.connectionName).toBe('Nội bộ');
    expect(message.text).toContain('CÔNG TY A — 6 tờ, cùng kỳ trước 9 tờ (giảm 3 tờ)');
    expect(message.text).not.toContain('999');
    expect(message.text).toContain('view=companies');
  });

  it('các công cụ đọc khác trả đúng số: tổng quan, nhân viên, chưa gán, kỳ này chưa có, hải quan, điểm cộng trừ', async () => {
    const t = setup([
      call('tong_quan_kpi', {}), call('kpi_nhan_vien', { ten: 'hang' }), call('kpi_doanh_nghiep', { loc: 'chua_gan' }),
      call('kpi_doanh_nghiep', { loc: 'ky_nay_chua_co' }), call('kpi_hai_quan', {}), call('diem_cong_tru', {}), say('xong'),
    ]);
    await connect(t.service);
    await t.service.chat(ADMIN, { message: 'tổng hợp' });
    const results = await Promise.all(t.requests.slice(1).map((_,i)=>t.local(i)));
    expect(results[0]).toMatchObject({ ky: { from: '2026-12-01', to: '2026-12-31' }, to_khai: 10, diem_kpi: 21.5, to_khai_chua_gan_nhan_vien: 2, ca_ky_truoc: { to_khai: 20 }, theo_to: [{ to: 'Tổ 2', to_khai: 8, diem_kpi: 18 }] });
    expect(results[1].nhan_vien).toEqual([expect.objectContaining({ hang: 1, ten: 'Nguyễn Thị Hằng', to_khai: 6, diem_kpi: 11, diem_cong_tru: 2, tong_diem: 13, so_doanh_nghiep: 2 })]);
    expect(results[2].doanh_nghiep).toEqual([expect.objectContaining({ ten: 'CÔNG TY B', to_chua_gan: 2, nguoi_lam_nhieu_nhat: 'Nguyễn Thị Hằng', ty_le_nguoi_do: 100, trang_thai: 'mới' })]);
    expect(results[3].doanh_nghiep).toEqual([{ ten: 'CÔNG TY KOMOS', mst: '0900000009', ca_ky_truoc: 71, cung_ky_truoc: 47, to_cuoi_cung: '2026-11-30', dai_ly: '' }]);
    expect(results[4].chi_cuc[0]).toMatchObject({ ten: 'HQ Bắc Ninh (mã 18A3)', ma: '18A3', to_khai: 8, ky_truoc: 10, to_chua_gan: 2 });
    expect(results[5]).toMatchObject({ cho_duyet: 1, phieu: [expect.objectContaining({ nhan_vien: 'Nguyễn Thị Hằng', diem: 3, trang_thai: 'pending' })] });
  });

  it('hiển thị tên và mã chi cục khi nhà cung cấp đổi khoảng trắng trong bí danh', async () => {
    const t = setup([call('kpi_hai_quan', {}), say('Chi cục [Mã\u202f1] có 8 tờ, 2 tờ chưa gán.')]);
    await connect(t.service);
    const out = await t.service.chat(ADMIN, { message: 'Cho xem tờ khai theo chi cục hải quan trong kỳ' });

    expect(out.message.text).toContain('HQ Bắc Ninh (mã 18A3) có 8 tờ, 2 tờ chưa gán.');
    expect(out.message.text).toContain('view=hq');
    expect(t.requests[1].body.messages.at(-1)?.content).not.toMatch(/HQ Bắc Ninh|18A3|Nguyễn Thị Hằng/);
  });

  it('tra cứu nội bộ theo chi cục cũng hiện mã hải quan từ báo cáo', async () => {
    const t = setup();
    const out = await t.service.chat(ADMIN, { message: 'Tờ khai theo chi cục hải quan', context: { local: true } });

    expect(out.message.text).toContain('HQ Bắc Ninh (mã 18A3) — 8 tờ');
    expect(t.requests).toHaveLength(0);
  });

  it('trả chi cục nhiều tờ nhất và số chưa gán trên đúng dòng báo cáo', async () => {
    const readReport = async () => ({ ...VIEW, summary: { ...VIEW.summary, offices: [
      { maHq: '18A3', displayName: 'HQ Bắc Ninh', decls: 19, unassigned: 2 },
      { maHq: '18BC', displayName: 'HQ Bắc Giang', decls: 11, unassigned: 6 },
    ] } });
    const t = setup([say('Không rõ mã hải quan.')], { readReport });
    await connect(t.service);
    const { message } = await t.service.chat(ADMIN, {
      message: 'Chi cục hải quan nào có nhiều tờ khai nhất và bao nhiêu tờ chưa gán?',
    });
    expect(message.connectionName).toBe('Nội bộ');
    expect(message.text).toContain('HQ Bắc Ninh (mã 18A3) — 19 tờ khai, 2 tờ chưa gán');
    expect(message.text).not.toMatch(/18BC|6 tờ chưa gán/);
    expect(message.text).toContain('view=hq');
    expect(t.requests).toHaveLength(0);
  });

  it('trả người dẫn đầu KPI và số tờ theo đúng tiêu chí ngay cả khi đang bật AI bên ngoài', async () => {
    const readReport = async () => ({ ...VIEW, staff: { items: [
      { key: 'an', name: 'An', stats: { kpi: 21.5, decls: 6 } },
      { key: 'binh', name: 'Bình', stats: { kpi: 19, decls: 12 } },
      { key: '__unassigned_staff__', name: 'Chưa gán', stats: { kpi: 50, decls: 20 } },
    ] } });
    const t = setup([say('Vui lòng cung cấp tên nhân viên.')], { readReport });
    await connect(t.service);
    const first = await t.service.chat(ADMIN, { message: 'Nhân viên nào dẫn đầu KPI kỳ này?' });
    expect(first.message.connectionName).toBe('Nội bộ');
    expect(first.message.text).toContain('An — 21,5 điểm');
    expect(first.message.text).not.toContain('Dẫn đầu số tờ khai');
    const both = await t.service.chat(ADMIN, {
      conversationId: first.conversationId,
      message: 'Mình muốn hỏi nhân viên nào đang dẫn đầu KPI và lượng tờ khai',
    });
    expect(both.message.text).toContain('An — 21,5 điểm');
    expect(both.message.text).toContain('Bình — 12 tờ khai');
    expect(both.message.text).toContain('view=staff');
    expect(both.message.text).not.toContain('Chưa gán');
    expect(t.requests).toHaveLength(0);
  });

  it('xếp đồng hạng theo đúng quyền tổ và loại người chỉ đếm tờ khỏi nhóm dẫn đầu KPI', async () => {
    const readReport = async () => ({ ...VIEW, staff: { items: [
      { name: 'Bên ngoài', teamLabel: 'Tổ 1', stats: { decls: 25, kpi: 50 } },
      { name: 'Quản lý', teamLabel: 'Tổ 2', countOnly: true, stats: { decls: 12, kpi: 40 } },
      { name: 'An', teamLabel: 'Tổ 2', stats: { decls: 6, kpi: 21.5 } },
      { name: 'Bình', teamLabel: 'Tổ 2', stats: { decls: 6, kpi: 21.5 } },
    ] } });
    const t = setup([], { readReport });
    const result = await t.service.chat(LEAD, { message: 'Nhân viên nào dẫn đầu KPI kỳ này?' });
    expect(result.message.text).toContain('An — 21,5 điểm');
    expect(result.message.text).toContain('Bình — 21,5 điểm');
    expect(result.message.text).toContain('Đồng dẫn đầu');
    expect(result.message.text).not.toMatch(/Quản lý|Bên ngoài/);
    expect(t.requests).toHaveLength(0);
  });

  it('tìm người có số tờ cao nhất trong toàn bộ bảng, kể cả ngoài 40 hạng đầu về KPI', async () => {
    const readReport = async () => ({ ...VIEW, staff: { items: [
      ...Array.from({ length: 41 }, (_, i) => ({ name: 'Nhân viên ' + i, stats: { decls: 3, kpi: 10 } })),
      { name: 'Người nhiều tờ', stats: { decls: 90, kpi: 5 } },
    ] } });
    const t = setup([], { readReport });
    const volume = await t.service.chat(ADMIN, { message: 'Ai có nhiều tờ khai nhất kỳ này?' });
    expect(volume.message.text).toContain('Người nhiều tờ — 90 tờ khai');
    expect(volume.message.text).not.toContain('Dẫn đầu KPI');
    expect(t.requests).toHaveLength(0);
  });

  it('nói rõ khi kỳ chỉ có người đếm tờ, không có ai để xếp hạng điểm KPI', async () => {
    const readReport = async () => ({ ...VIEW, staff: { items: [
      { name: 'Quản lý', countOnly: true, stats: { decls: 9, kpi: 0 } },
      { name: 'Chưa phát sinh', stats: { decls: 0, kpi: 0 } },
    ] } });
    const t = setup([], { readReport });
    const out = await t.service.chat(ADMIN, { message: 'Nhân viên nào đứng đầu KPI và sản lượng?' });
    expect(out.message.text).toContain('Chưa có dữ liệu để xếp hạng KPI trong kỳ này.');
    expect(out.message.text).toContain('Quản lý — 9 tờ khai (chỉ đếm tờ)');
    expect(out.message.text).not.toContain('Chưa phát sinh');
  });

  it('cng-tkoo: tổng đã gồm điều chỉnh, quản lý chỉ đếm tờ không chiếm hạng', async () => {
    const readReport = async () => ({ ...VIEW, staff: { items: [
      { name: 'Quản lý', countOnly: true, stats: { decls: 9, kpi: 0 } },
      { name: 'An', stats: { kpi: -1 }, adjustmentSummary: { penalty: { points: -3 } } },
      { name: 'Bình', stats: { kpi: -2 }, adjustmentSummary: { support: { points: 2 } } },
    ] } });
    const t = setup([call('kpi_nhan_vien', {}), say('xong')], { readReport });
    await connect(t.service);
    await t.service.chat(ADMIN, { message: 'Xếp hạng nhân viên' });
    const { nhan_vien } = await t.local(0);
    expect(nhan_vien).toEqual(expect.arrayContaining([
      expect.objectContaining({ ten: 'An', hang: 1, diem_kpi: 2, diem_cong_tru: -3, tong_diem: -1 }),
      expect.objectContaining({ ten: 'Bình', hang: 2, diem_kpi: -4, diem_cong_tru: 2, tong_diem: -2 }),
      expect.objectContaining({ ten: 'Quản lý', hang: null, to_khai: 9 }),
    ]));
  });

  it('cng-tkoo: tổng phiếu theo người chỉ gồm phiếu khớp tên và chỉ cộng điểm đã duyệt', async () => {
    const adjustments = { pendingCount: 1, approvedCount: 2, rejectedCount: 1, totalPoints: 8, list: [
      { staffName: 'An', status: 'approved', totalPoints: -2 },
      { staffName: 'An', status: 'pending', totalPoints: 3 },
      { staffName: 'Bình', status: 'approved', totalPoints: 10 },
      { staffName: 'Bình', status: 'rejected', totalPoints: 7 },
    ] };
    const t = setup([call('diem_cong_tru', { ten: 'an' }), call('diem_cong_tru', { ten: 'Mai' }), say('xong')], {
      readReport: async () => ({ ...VIEW, summary: { ...VIEW.summary, adjustments } }),
    });
    await connect(t.service);
    await t.service.chat(ADMIN, { message: 'Phiếu của An và Mai' });
    expect(t.requests).toHaveLength(0);
    const results = await Promise.all([t.local(0),t.local(1)]);
    expect(results[0]).toMatchObject({ so_phieu: 2, cho_duyet: 1, da_duyet: 1, tu_choi: 0, tong_diem_da_tinh: -2 });
    expect(results[1]).toMatchObject({ so_phieu: 0, cho_duyet: 0, da_duyet: 0, tu_choi: 0, tong_diem_da_tinh: 0 });
  });

  it('cng-tkoo: tra cứu trực tiếp theo MST vẫn phân biệt tờ chưa gán và MST đã gán', async () => {
    const t = setup([call('kpi_doanh_nghiep', { tim: '0200000002' }), say('xong')], {
      readAssignedTaxCodes: async () => ['0200000002'],
    });
    await connect(t.service);
    const answer=await t.service.chat(ADMIN, { message: 'MST 0200000002 có tờ nào chưa gán?' });
    expect(t.requests).toHaveLength(0);
    expect(answer.message.text).toContain('MST đã có phân công');
    const { doanh_nghiep } = await t.local(0);
    expect(doanh_nghiep).toMatchObject([{ to_chua_gan: 2, da_co_dong_gan_mst: true }]);
  });

  it('quyền và cấu hình: chưa đăng nhập 401, không có quyền 403, chưa có kết nối 409, câu rỗng 400, AI lỗi 502', async () => {
    const t = setup(['down']);
    expect(await t.service.chat(null, { message: 'a' }).catch(code)).toBe('401:auth_required');
    expect(await t.service.chat(NO_AI, { message: 'a' }).catch(code)).toBe('403:forbidden');
    expect(await t.service.chat(LEAD, { message: 'a' }).catch(code)).toBe('409:not_configured');
    await connect(t.service);
    expect(await t.service.chat(LEAD, { message: '  ' }).catch(code)).toBe('400:empty_message');
    const error = await t.service.chat(LEAD, { message: 'a' }).catch((e) => e);
    expect(code(error)).toBe('502:ai_unreachable');
    expect(error.message).toContain('Chính: bên cung cấp đang lỗi (mã 500)');
  });

  it('A05: hỏi theo kỳ màn hình tháng 01 thì công cụ đọc đúng tháng đó; tất cả kỳ thì yêu cầu chọn kỳ', async () => {
    const t = setup([call('diem_cong_tru', {}), say('Tháng 01 có 1 phiếu.')]);
    await connect(t.service);
    const out = await t.service.chat(LEAD, { message: 'Kỳ này có bao nhiêu phiếu?', context: { page: 'Điểm cộng trừ', from: '2026-01-01', to: '2026-01-31' } });
    expect(t.requests[0].body.messages[0].content).toContain('Kỳ mặc định khi không nêu ngày: 2026-01-01 đến 2026-01-31.');
    const data = JSON.parse(t.requests[1].body.messages.at(-1)!.content);
    expect(data.ky).toEqual({ from: '2026-01-01', to: '2026-01-31' });
    expect(out.period).toEqual({ from: '2026-01-01', to: '2026-01-31' });
    expect(await t.service.chat(LEAD, { message: 'Kỳ này có bao nhiêu phiếu?', context: { page: 'Tờ khai', periodScope: 'all' } }).catch(code)).toBe('400:need_period');
    expect(t.fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('giới hạn: số câu hỏi mỗi ngày và ngân sách tháng', async () => {
    const t = setup([say('1'), say('2')]);
    await connect(t.service);
    await t.service.saveSettings(ADMIN, { dailyQuestionLimit: 1 });
    await t.service.chat(LEAD, { message: 'câu 1' });
    expect(await t.service.chat(LEAD, { message: 'câu 2' }).catch(code)).toBe('429:daily_limit');
    await t.service.saveSettings(ADMIN, { dailyQuestionLimit: 0, monthlyTokenBudget: 100 });
    expect(await t.service.chat(ADMIN, { message: 'câu 3' }).catch(code)).toBe('429:monthly_budget');
  });
});

describe('AiService — tự học (L4: chờ quản trị viên duyệt, có chế độ tự duyệt)', () => {
  it('chế độ quản trị duyệt: điều đã học chờ duyệt, chỉ vào lời dặn sau khi được duyệt', async () => {
    const t = setup([call('de_nghi_ghi_nho', { noi_dung: 'KOMOS tạm dừng đến hết 01/2027, không tính là mất khách.' }), say('Em đã ghi, chờ duyệt.'), say('ok'), say('ok')]);
    await connect(t.service);
    const out = await t.service.chat(LEAD, { message: 'KOMOS chỉ tạm dừng' });
    expect(out.message.cards).toEqual([{ type: 'learning', id: expect.any(String), kind: 'note', title: '', body: 'KOMOS tạm dừng đến hết 01/2027, không tính là mất khách.', status: 'pending' }]);
    expect(JSON.parse(t.requests[1].body.messages.at(-1)!.content)).toEqual({ da_ghi: true, trang_thai: 'chờ quản trị viên duyệt' });

    await t.service.chat(LEAD, { message: 'hỏi lại' });
    expect(t.requests[2].body.messages[0].content).toContain('Sổ tay: chưa có gì.');
    const id = (out.message.cards[0] as { id: string }).id;
    expect(await t.service.reviewLearning(LEAD, id, { status: 'approved' }).catch(code)).toBe('403:forbidden');
    await t.service.reviewLearning(ADMIN, id, { status: 'approved' });
    await t.service.chat(LEAD, { message: 'hỏi lại lần nữa' });
    expect(t.requests[3].body.messages[0].content).toContain('Có ghi nhớ đã duyệt');
    expect(t.requests[3].body.messages[0].content).not.toContain('KOMOS');
    expect((await t.service.readConversation(LEAD, out.conversationId)).messages[1].cards[0]).toMatchObject({ status: 'approved' });
  });

  it('chế độ tự duyệt: cách làm dùng được ngay; dùng lại thì đếm lượt, khen hữu ích thì cộng điểm', async () => {
    const t = setup([
      call('de_nghi_luu_cach_lam', { ten: 'Khách giảm theo tuần', mo_ta: 'Khi hỏi khách giảm', cac_buoc: '1. kpi_doanh_nghiep loc=giam' }), say('Đã lưu.'),
      call('xem_cach_lam', { ten: 'khach giam' }), say('Làm theo cách đã học.'),
    ]);
    await connect(t.service);
    await t.service.saveSettings(ADMIN, { learningApproval: 'auto' });
    const saved = await t.service.chat(ADMIN, { message: 'lưu cách làm' });
    expect(saved.message.cards[0]).toMatchObject({ kind: 'skill', title: 'Khách giảm theo tuần', status: 'approved' });
    const used = await t.service.chat(ADMIN, { message: 'khách giảm tuần này' });
    expect(t.requests[2].body.messages[0].content).toContain('Có cách làm đã duyệt');
    expect(used.message.steps).toEqual([{ label: 'Dùng cách làm đã học: Khách giảm theo tuần' }]);
    await t.service.feedback(ADMIN, used.message.id, true);
    expect((await t.service.adminOverview(ADMIN)).learnings[0]).toMatchObject({ uses: 1, helpful: 1, reviewedBy: 'tự động' });
    await t.service.feedback(ADMIN, used.message.id, true);
    expect((await t.service.adminOverview(ADMIN)).learnings[0]).toMatchObject({ helpful: 1 });
    await t.service.feedback(ADMIN, used.message.id, false);
    expect((await t.service.adminOverview(ADMIN)).learnings[0]).toMatchObject({ helpful: 0 });
    await t.service.feedback(ADMIN, used.message.id, true);
    expect((await t.service.adminOverview(ADMIN)).learnings[0]).toMatchObject({ helpful: 1 });
    expect(await t.service.feedback(LEAD, used.message.id, true).catch(code)).toBe('404:message_not_found');
  });
});

describe('AiService — làm hộ việc có xác nhận', () => {
  it('chuẩn bị gán MST thành thẻ; chỉ ghi khi người dùng xác nhận, qua dịch vụ gán MST sẵn có', async () => {
    const t = setup([call('de_nghi_gan_mst', { danh_sach: [{ mst: '0200000002', nhan_vien: 'Hằng' }, { mst: '0999', nhan_vien: 'Hằng' }, { mst: '0300000003', nhan_vien: 'Nguyễn' }] }), say('Chị xác nhận giúp em.')]);
    await connect(t.service);
    const out = await t.service.chat(LEAD, { message: 'gán giúp', context: { from: '2026-12-01', to: '2026-12-31' } });
    const card = out.message.cards[0] as { id: string };
    expect(card).toEqual({ type: 'action', id: expect.any(String), kind: 'assign_mst', from: '2026-12-01', status: 'pending', rows: [{ mst: '0200000002', company: 'CÔNG TY B', person: 'Nguyễn Thị Hằng', team: 'Tổ 2' }] });
    expect((await t.local(0)).bi_loai).toEqual(['MST 0999: không có tờ khai trong kỳ', 'CÔNG TY C: không xác định được nhân viên "Nguyễn"']);
    expect(t.assignMst).not.toHaveBeenCalled();

    expect(await t.service.decideAction(ADMIN, card.id, true).catch(code)).toBe('404:action_not_found');
    expect(await t.service.decideAction(LEAD, card.id, true)).toEqual({ status: 'done', created: 1 });
    expect(t.assignMst).toHaveBeenCalledWith(LEAD, {
      source: 'table', detail: 'Qua trợ lý AI',
      changes: [{ op: 'create', row: { mst: '0200000002', company: 'CÔNG TY B', person_import: 'Nguyễn Thị Hằng', person_export: 'Nguyễn Thị Hằng', team: 'Tổ 2', effective_from: '2026-12-01', effective_to: '', status: '' } }],
    });
    expect(t.events.record).toHaveBeenCalledWith(expect.objectContaining({ area: 'ai', action: 'assign_mst', actor: 'lead' }));
    expect(await t.service.decideAction(LEAD, card.id, true)).toEqual({ status: 'done', created: 1 });
    expect(t.assignMst).toHaveBeenCalledTimes(1);
  });

  it('người không có quyền gán MST thì trợ lý không có công cụ đó; dịch vụ gốc từ chối thì báo lỗi và không coi là xong; bỏ qua thì không ghi', async () => {
    const t = setup([say('không làm được'), call('de_nghi_gan_mst', { danh_sach: [{ mst: '0200000002', nhan_vien: 'Hằng' }] }), say('x'), call('de_nghi_gan_mst', { danh_sach: [{ mst: '0200000002', nhan_vien: 'Hằng' }] }), say('x')]);
    await connect(t.service);
    await t.service.chat(VIEWER, { message: 'gán giúp' });
    expect(t.requests[0].body.tools!.map((tool) => tool.function.name)).not.toContain('de_nghi_gan_mst');

    t.assignMst.mockRejectedValueOnce(new Error('MST 0200000002 đã có dòng gán.'));
    const first = await t.service.chat(LEAD, { message: 'gán giúp' });
    const error = await t.service.decideAction(LEAD, (first.message.cards[0] as { id: string }).id, true).catch((e) => e);
    expect(code(error)).toBe('409:action_failed');
    expect(error.message).toBe('Không gán được: MST 0200000002 đã có dòng gán. Mở trang Gán MST và Đại lý để xử lý từng dòng.');
    const second = await t.service.chat(LEAD, { message: 'gán giúp lần nữa' });
    expect(await t.service.decideAction(LEAD, (second.message.cards[0] as { id: string }).id, false)).toEqual({ status: 'cancelled' });
    expect(t.assignMst).toHaveBeenCalledTimes(1);
  });

  it('A01: hai xác nhận song song chỉ gọi cổng gán một lần; gửi lại trả kết quả đã có', async () => {
    const t = setup([call('de_nghi_gan_mst', { danh_sach: [{ mst: '0200000002', nhan_vien: 'Hằng' }] }), say('x')]);
    await connect(t.service);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    t.assignMst.mockImplementation(async () => {
      await gate;
      return { saved: true };
    });
    const out = await t.service.chat(LEAD, { message: 'gán giúp', context: { from: '2026-12-01', to: '2026-12-31' } });
    const id = (out.message.cards[0] as { id: string }).id;
    const first = t.service.decideAction(LEAD, id, true);
    const second = t.service.decideAction(LEAD, id, true);
    await vi.waitFor(() => expect(t.assignMst).toHaveBeenCalledTimes(1));
    release();
    const results = await Promise.all([first, second]);
    expect(t.assignMst).toHaveBeenCalledTimes(1);
    expect(t.events.record.mock.calls.filter((call) => call[0]?.action === 'assign_mst')).toHaveLength(1);
    expect(results).toEqual(expect.arrayContaining([{ status: 'done', created: 1 }, { status: 'done', created: 1 }]));
    expect(await t.store.readAction(id)).toMatchObject({ status: 'done', result: { created: 1 } });
    expect(await t.service.decideAction(LEAD, id, true)).toEqual({ status: 'done', created: 1 });
    expect(t.assignMst).toHaveBeenCalledTimes(1);
  });

  it('A01: xác nhận và hủy song song chỉ một bên thắng; hủy thắng thì không ghi MST', async () => {
    const t = setup([call('de_nghi_gan_mst', { danh_sach: [{ mst: '0200000002', nhan_vien: 'Hằng' }] }), say('x')]);
    await connect(t.service);
    t.assignMst.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 40));
      return { saved: true };
    });
    const out = await t.service.chat(LEAD, { message: 'gán giúp', context: { from: '2026-12-01', to: '2026-12-31' } });
    const id = (out.message.cards[0] as { id: string }).id;
    const [confirmResult, cancelResult] = await Promise.allSettled([
      t.service.decideAction(LEAD, id, true),
      t.service.decideAction(LEAD, id, false),
    ]);
    const action = await t.store.readAction(id);
    expect(['done', 'cancelled']).toContain(action?.status);
    if (action?.status === 'cancelled') {
      expect(t.assignMst).not.toHaveBeenCalled();
      expect(t.events.record.mock.calls.filter((call) => call[0]?.action === 'assign_mst')).toHaveLength(0);
      expect(cancelResult).toMatchObject({ status: 'fulfilled', value: { status: 'cancelled' } });
    } else {
      expect(t.assignMst).toHaveBeenCalledTimes(1);
      expect(t.events.record.mock.calls.filter((call) => call[0]?.action === 'assign_mst')).toHaveLength(1);
      expect(confirmResult).toMatchObject({ status: 'fulfilled', value: { status: 'done', created: 1 } });
    }
    expect(await t.service.decideAction(LEAD, id, true)).toMatchObject({ status: action?.status });
    expect(await t.service.decideAction(LEAD, id, false)).toMatchObject({ status: action?.status });
    expect(t.assignMst.mock.calls.length).toBe(action?.status === 'done' ? 1 : 0);
  });

  it('A01: lỗi không rõ sau khi đã nhận việc thì gửi lại không gọi cổng gán lần nữa', async () => {
    const t = setup([call('de_nghi_gan_mst', { danh_sach: [{ mst: '0200000002', nhan_vien: 'Hằng' }] }), say('x')]);
    await connect(t.service);
    const out = await t.service.chat(LEAD, { message: 'gán giúp', context: { from: '2026-12-01', to: '2026-12-31' } });
    const id = (out.message.cards[0] as { id: string }).id;
    t.assignMst.mockImplementationOnce(async () => {
      throw new Error('mất kết nối giữa chừng');
    });
    expect(await t.service.decideAction(LEAD, id, true).catch(code)).toBe('409:action_failed');
    expect(t.assignMst).toHaveBeenCalledTimes(1);
    expect(await t.service.decideAction(LEAD, id, true).catch(code)).toBe('409:action_failed');
    expect(t.assignMst).toHaveBeenCalledTimes(1);
    expect((await t.store.readAction(id))?.status).toBe('failed');
  });
});

describe('AiService — doanh nghiệp đã có dòng gán MST', () => {
  it('tờ chưa gán của doanh nghiệp đã có dòng gán là do nguyên nhân khác: nói rõ và không đề nghị gán MST', async () => {
    const t = setup(
      [call('kpi_doanh_nghiep', { loc: 'chua_gan' }), call('de_nghi_gan_mst', { danh_sach: [{ mst: '0200000002', nhan_vien: 'Hằng' }] }), say('Không gán MST được.')],
      { readAssignedTaxCodes: async () => ['0200000002'] },
    );
    await connect(t.service);
    const out = await t.service.chat(ADMIN, { message: 'gán giúp' });
    const listed = await t.local(0);
    expect(listed.doanh_nghiep[0]).toMatchObject({ ten: 'CÔNG TY B', to_chua_gan: 2, da_co_dong_gan_mst: true });
    expect(listed.luu_y).toContain('máy tính');
    const proposed = await t.local(1);
    expect(proposed).toEqual({ loi: 'Không có dòng nào hợp lệ.', bi_loai: ['CÔNG TY B: đã có dòng gán MST nên tờ chưa gán là do nguyên nhân khác (thường do máy tính chưa phân loại)'] });
    expect(out.message.cards).toEqual([]);
  });
});

describe('AiService — bản tin sáng', () => {
  it('tạo theo yêu cầu, đánh dấu đã đọc; AI lỗi thì dùng bản tin dựng sẵn từ số liệu', async () => {
    const t = setup([say('**Bản tin sáng 21/12**\n- 2 tờ chưa gán.'), 'down']);
    await connect(t.service);
    expect((await t.service.briefing(LEAD)).briefing).toBeNull();
    const made = await t.service.briefing(LEAD, { refresh: true });
    expect(made.briefing!.content).toBe('**Bản tin sáng 21/12**\n- 2 tờ chưa gán.');
    const facts = JSON.parse(t.requests[0].body.messages[1].content);
    expect(Object.keys(facts)).toEqual(['tong_quan', 'khach_giam', 'khach_ky_nay_chua_co_to', 'co_to_chua_gan', 'diem_cong_tru', 'kpi_cua_nguoi_nhan']);
    expect((await t.service.status(LEAD)).briefingUnread).toBe(true);
    await t.service.markBriefingRead(LEAD);
    expect((await t.service.status(LEAD)).briefingUnread).toBe(false);

    const fallback = await t.service.briefing(ADMIN, { refresh: true });
    expect(fallback.briefing!.content).toContain('Tháng này đến nay: 10 tờ khai, 21,5 điểm KPI.');
    expect(fallback.briefing!.content).toContain('- 2 tờ khai chưa gán nhân viên.');
  });

  it('A04: hết ngân sách thì tạo lại và lịch bản tin không gọi cổng AI, chỉ dùng tóm tắt nội bộ', async () => {
    const t = setup([say('không được gọi'), say('không được gọi')]);
    await connect(t.service);
    await t.service.saveSettings(ADMIN, { monthlyTokenBudget: 100, briefingHour: 0 });
    let budgetReads = 0;
    const original = t.store.tokensSince.bind(t.store);
    t.store.tokensSince = async (since) => {
      budgetReads += 1;
      return original(since);
    };
    await t.store.addUsage({ username: 'admin', connectionName: 'Chính', kind: 'chat', promptTokens: 80, completionTokens: 20 });
    const refreshed = await t.service.briefing(LEAD, { refresh: true });
    expect(t.fetchImpl).not.toHaveBeenCalled();
    expect(refreshed.briefing!.content).toContain('Tháng này đến nay: 8 tờ khai');
    t.setNow(new Date('2026-12-21T07:05:00+07:00'));
    expect(await t.service.runBriefings()).toBe(1);
    expect(t.fetchImpl).not.toHaveBeenCalled();
    expect(budgetReads).toBeGreaterThan(0);
    expect((await t.store.readBriefing('admin', '2026-12-21'))!.content).toContain('điểm KPI');
    expect((await t.store.readBriefing('lead', '2026-12-21'))!.content).toContain('Tháng này đến nay: 8 tờ khai');
  });

  it('A04: chạm ngân sách giữa lúc chạy nhiều tài khoản thì tài khoản sau không gọi cổng AI', async () => {
    const t = setup([say('bản tin admin')]);
    await connect(t.service);
    await t.service.saveSettings(ADMIN, { monthlyTokenBudget: 100, briefingHour: 0 });
    t.setNow(new Date('2026-12-21T07:05:00+07:00'));
    expect(await t.service.runBriefings()).toBe(2);
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
    expect((await t.store.readBriefing('admin', '2026-12-21'))!.content).toBe('Phạm vi — Toàn công ty\nbản tin admin');
    expect((await t.store.readBriefing('lead', '2026-12-21'))!.content).toContain('Tháng này đến nay: 8 tờ khai');
  });

  it('bộ hẹn giờ: chỉ tạo sau giờ đã đặt, cho tài khoản có quyền dùng, mỗi ngày một bản', async () => {
    const t = setup([say('bản tin admin'), say('bản tin lead')]);
    await connect(t.service);
    t.setNow(new Date('2026-12-21T06:30:00+07:00'));
    expect(await t.service.runBriefings()).toBe(0);
    t.setNow(new Date('2026-12-21T07:05:00+07:00'));
    expect(await t.service.runBriefings()).toBe(2);
    expect(await t.service.runBriefings()).toBe(0);
    expect((await t.store.readBriefing('nv', '2026-12-21'))).toBeNull();
    await t.service.saveSettings(ADMIN, { briefingEnabled: false });
    t.setNow(new Date('2026-12-22T08:00:00+07:00'));
    expect(await t.service.runBriefings()).toBe(0);
  });
});

describe('AiService — quản trị kết nối', () => {
  it('khoá được mã hoá và không bao giờ trả ra; sửa mà để trống ô khoá thì giữ khoá cũ', async () => {
    const t = setup([say('xong')]);
    const created = await connect(t.service);
    expect(created).toEqual({ id: expect.any(String), name: 'Chính', baseUrl: 'https://ai.test/v1', model: 'm1', sortOrder: 1, enabled: true, hasKey: true });
    const stored = (await t.store.listConnections())[0];
    expect(stored.apiKeySealed).not.toContain('sk-bi-mat');
    expect(JSON.stringify(await t.service.adminOverview(ADMIN))).not.toContain('sk-bi-mat');

    await t.service.saveConnection(ADMIN, { id: created.id, name: 'Chính 2', baseUrl: 'https://ai.test/v1', model: 'm2' });
    expect((await t.store.listConnections())[0]).toMatchObject({ name: 'Chính 2', model: 'm2', apiKeySealed: stored.apiKeySealed });
    await t.service.chat(ADMIN, { message: 'thử' });
    expect((t.fetchImpl.mock.calls[0][1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer sk-bi-mat' });
  });

  it('kiểm tra hợp lệ, thử kết nối, lấy danh sách mô hình, chỉ quản trị viên', async () => {
    const t = setup([say('xong'), 'down']);
    expect(await t.service.saveConnection(LEAD, {}).catch(code)).toBe('403:forbidden');
    expect(await t.service.saveConnection(ADMIN, { name: 'x', baseUrl: 'ftp://a', model: 'm' }).catch(code)).toBe('400:invalid_connection');
    const created = await connect(t.service);
    expect(await t.service.testConnection(ADMIN, { id: created.id })).toMatchObject({ ok: true, reply: 'xong' });
    const error = await t.service.testConnection(ADMIN, { id: created.id }).catch((e) => e);
    expect(error.message).toBe('Kết nối chưa dùng được: bên cung cấp đang lỗi (mã 500).');
    t.fetchImpl.mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ id: 'm2' }, { id: 'm1' }] }), { status: 200 }));
    expect(await t.service.connectionModels(ADMIN, { baseUrl: 'https://moi.test/v1', apiKey: 'k' })).toEqual({ models: ['m1', 'm2'] });
    await t.service.deleteConnection(ADMIN, created.id);
    expect((await t.service.status(ADMIN)).configured).toBe(false);
  });
});
