// Công cụ của trợ lý AI (spec ai-assistant T3). Trợ lý không đọc thẳng cơ sở dữ liệu: nó gọi các công cụ
// này, và công cụ lấy số từ chính read model báo cáo mà màn hình đang dùng. Kết quả được rút gọn trước
// khi gửi cho AI. Công cụ "đề nghị" không ghi dữ liệu nghiệp vụ — chỉ tạo thẻ chờ người dùng xác nhận.

import type { ChatTool } from './aiGateway.js';
import type { AiAction, AiLearning, AiSettings, AiStore } from './aiStore.js';

export type AiActor = {
  username: string;
  role: string;
  name: string;
  permissions: Record<string, boolean | undefined>;
  memberName?: string | null;
  teamName?: string | null;
};

type Row = Record<string, unknown>;
export type ReportView = { summary: Row; staff: { items: Row[] }; teams: { items: Row[] } };

export type AiCard =
  | { type: 'learning'; id: string; kind: 'note' | 'skill'; title: string; body: string; status: string }
  | { type: 'action'; id: string; kind: 'assign_mst'; from: string; rows: Array<{ mst: string; company: string; person: string; team: string }>; status: string };

export type AiToolContext = {
  scope?:string;
  actor: AiActor;
  store: AiStore;
  settings: AiSettings;
  readReport(from: string, to: string): Promise<ReportView>;
  /** Kỳ mặc định khi AI không nêu ngày: kỳ người dùng đang xem, không có thì tháng hiện tại. */
  period: { from: string; to: string };
  conversationId: string;
  canAssignMst: boolean;
  /** MST đã có dòng gán (bất kỳ giai đoạn nào). Vắng thì coi như chưa MST nào có. */
  readAssignedTaxCodes?(): Promise<string[]>;
  newId(): string;
  now(): string;
};

export type AiToolOutcome = { result: unknown; label: string; card?: AiCard };

export const UNASSIGNED_STAFF_KEY = '__unassigned_staff__';
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const text = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();
const num = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const round1 = (value: number) => Math.round(value * 10) / 10;
const list = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : []);
const obj = (value: unknown): Row => (value && typeof value === 'object' ? (value as Row) : {});
export const foldText = (value: unknown) =>
  text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const dmy = (iso: string) => (ISO_DAY.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);

function resolvePeriod(args: Row, ctx: AiToolContext): { from: string; to: string } {
  const from = text(args.tu_ngay);
  const to = text(args.den_ngay);
  return ISO_DAY.test(from) && ISO_DAY.test(to) && from <= to ? { from, to } : ctx.period;
}

function reportLink(view: string, period: { from: string; to: string }): string {
  return `/?tab=reports&view=${view}&range=custom&from=${period.from}&to=${period.to}`;
}

const PERIOD_PROPS = {
  tu_ngay: { type: 'string', description: 'Ngày đầu kỳ, dạng yyyy-mm-dd. Bỏ trống để dùng kỳ người dùng đang xem.' },
  den_ngay: { type: 'string', description: 'Ngày cuối kỳ, dạng yyyy-mm-dd.' },
};
const fn = (name: string, description: string, properties: Row, required: string[] = []): ChatTool => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required } },
});

export function buildAiTools(ctx: Pick<AiToolContext, 'canAssignMst'>): ChatTool[] {
  const tools = [
    fn('tong_quan_kpi', 'Số liệu tổng của một kỳ: tờ khai, điểm KPI, theo tổ, so với kỳ trước, số tờ chưa gán nhân viên.', PERIOD_PROPS),
    fn('kpi_nhan_vien', 'Bảng KPI nhân viên. Dùng tong_diem để trả lời điểm cuối cùng, đã gồm diem_kpi (điểm tờ khai) và diem_cong_tru. Người chỉ đếm tờ có hang = null, không xếp hạng. Truyền "ten" để xem một người kèm doanh nghiệp.', {
      ...PERIOD_PROPS,
      ten: { type: 'string', description: 'Tên hoặc một phần tên nhân viên.' },
    }),
    fn('kpi_doanh_nghiep', 'Doanh nghiệp trong kỳ: số tờ, so với cùng kỳ trước, người phụ trách, trạng thái. Lọc được nhóm tăng, giảm, mới/quay lại, kỳ này chưa có tờ, có tờ chưa gán nhân viên.', {
      ...PERIOD_PROPS,
      loc: { type: 'string', enum: ['tat_ca', 'tang', 'giam', 'moi_quay_lai', 'ky_nay_chua_co', 'chua_gan'] },
      tim: { type: 'string', description: 'Tên doanh nghiệp hoặc MST cần tìm.' },
      gioi_han: { type: 'integer', description: 'Số dòng tối đa, mặc định 15, nhiều nhất 40.' },
    }),
    fn('kpi_hai_quan', 'Tờ khai theo chi cục hải quan của một kỳ, so với kỳ trước, số tờ chưa gán.', PERIOD_PROPS),
    fn('diem_cong_tru', 'Phiếu điểm cộng trừ của một kỳ: số chờ duyệt, đã duyệt, từ chối và danh sách phiếu.', {
      ...PERIOD_PROPS,
      ten: { type: 'string', description: 'Tên nhân viên để lọc.' },
    }),
    fn('tim_hoi_thoai_cu', 'Tìm trong các cuộc trò chuyện trước của chính người dùng này.', { tu_khoa: { type: 'string' } }, ['tu_khoa']),
    fn('xem_cach_lam', 'Đọc đầy đủ các bước của một cách làm đã lưu (xem danh sách trong lời dặn hệ thống).', { ten: { type: 'string' } }, ['ten']),
    fn('de_nghi_ghi_nho', 'Đề nghị ghi một điều vào sổ tay để lần sau nhớ: sự thật về công ty, cách gọi tên, sở thích của người dùng. Không dùng để ghi số liệu.', {
      noi_dung: { type: 'string', description: 'Một câu ngắn, tự đủ nghĩa.' },
    }, ['noi_dung']),
    fn('de_nghi_luu_cach_lam', 'Đề nghị lưu một quy trình nhiều bước vừa làm tốt để lần sau làm lại giống hệt.', {
      ten: { type: 'string', description: 'Tên ngắn của cách làm.' },
      mo_ta: { type: 'string', description: 'Khi nào dùng cách làm này.' },
      cac_buoc: { type: 'string', description: 'Các bước: gọi công cụ nào, lọc gì, trình bày thế nào.' },
    }, ['ten', 'cac_buoc']),
  ];
  if (ctx.canAssignMst) {
    tools.push(
      fn('de_nghi_gan_mst', 'Chuẩn bị việc gán nhân viên phụ trách cho doanh nghiệp chưa có dòng gán MST. Chỉ tạo thẻ chờ người dùng bấm xác nhận, không tự ghi.', {
        danh_sach: {
          type: 'array',
          items: { type: 'object', properties: { mst: { type: 'string' }, nhan_vien: { type: 'string' } }, required: ['mst', 'nhan_vien'] },
        },
        tu_ngay: { type: 'string', description: 'Ngày bắt đầu hiệu lực yyyy-mm-dd; bỏ trống = ngày đầu kỳ.' },
      }, ['danh_sach']),
    );
  }
  return tools;
}

function staffRows(view: ReportView) {
  return view.staff.items
    .filter((item) => item.key !== UNASSIGNED_STAFF_KEY)
    .map((item) => {
      const stats = obj(item.stats);
      const adjust = Object.values(obj(item.adjustmentSummary)).reduce<number>((sum, entry) => sum + num(obj(entry).points), 0);
      return {
        name: text(item.name),
        team: text(item.teamLabel),
        decls: num(stats.decls),
        imports: num(stats.import),
        exports: num(stats.export),
        // Báo cáo đã cộng phiếu được duyệt vào stats.kpi. Giữ nguyên độ chính xác khi xếp hạng.
        kpi: round1(num(stats.kpi) - adjust),
        adjust: round1(adjust),
        total: num(stats.kpi),
        countOnly: item.countOnly === true,
        companies: list(item.companies),
      };
    })
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'));
}

function companyRows(view: ReportView) {
  const insights = obj(view.summary.companyInsights);
  const byMst = new Map<string, { staff: Map<string, number>; kpi: number; unassigned: number }>();
  for (const member of view.staff.items) {
    const unassigned = member.key === UNASSIGNED_STAFF_KEY;
    for (const company of list(member.companies)) {
      const mst = text(company.mst);
      if (!mst) continue;
      const entry = byMst.get(mst) ?? { staff: new Map<string, number>(), kpi: 0, unassigned: 0 };
      entry.kpi += num(company.kpi);
      if (unassigned) entry.unassigned += num(company.decls);
      else entry.staff.set(text(member.name), (entry.staff.get(text(member.name)) ?? 0) + num(company.decls));
      byMst.set(mst, entry);
    }
  }
  const rows = list(insights.companies).map((company) => {
    const mst = text(company.mst);
    const extra = byMst.get(mst) ?? { staff: new Map<string, number>(), kpi: 0, unassigned: 0 };
    const staff = [...extra.staff.entries()].sort((a, b) => b[1] - a[1]);
    const decls = num(company.decls);
    const prevSame = company.prevSame === undefined ? null : num(company.prevSame);
    return {
      mst,
      name: text(company.name),
      decls,
      prevSame,
      diff: prevSame === null ? null : decls - prevSame,
      status: text(company.status) || (company.isNew === true ? 'new' : ''),
      kpi: round1(extra.kpi),
      staff,
      unassigned: extra.unassigned,
      agency: text(company.agency),
      redChannel: num(obj(company.channels).do),
    };
  });
  return { rows, previousOnly: list(insights.previousOnly) };
}

const STATUS_TEXT: Record<string, string> = { new: 'mới', back: 'quay lại' };
const FILTER_TEXT: Record<string, string> = { tang: 'tăng', giam: 'giảm', moi_quay_lai: 'mới và quay lại', ky_nay_chua_co: 'kỳ này chưa có tờ', chua_gan: 'có tờ chưa gán nhân viên' };

async function toolTongQuan(args: Row, ctx: AiToolContext): Promise<AiToolOutcome> {
  const period = resolvePeriod(args, ctx);
  const view = await ctx.readReport(period.from, period.to);
  const summary = obj(view.summary.summary);
  const previous = obj(view.summary.previous);
  const unassigned = view.staff.items.find((item) => item.key === UNASSIGNED_STAFF_KEY);
  return {
    label: `Đọc số liệu tổng quan kỳ ${dmy(period.from)}–${dmy(period.to)}`,
    result: {
      ky: period,
      to_khai: num(summary.decls),
      nhap: num(summary.import),
      xuat: num(summary.export),
      diem_kpi: round1(num(summary.kpi)),
      so_doanh_nghiep: num(obj(view.summary.companyInsights).companyCount),
      to_khai_chua_gan_nhan_vien: num(obj(unassigned?.stats).decls),
      ca_ky_truoc: { ky: obj(previous.range), to_khai: num(obj(previous.summary).decls), diem_kpi: round1(num(obj(previous.summary).kpi)) },
      ky_so_sanh_cung_so_ngay: view.summary.comparison ?? null,
      theo_to: view.teams.items.map((team) => ({ to: text(team.name), to_khai: num(obj(team.stats).decls), diem_kpi: round1(num(obj(team.stats).kpi)) })),
      duong_dan: reportLink('overview', period),
    },
  };
}

// Xếp trên toàn bộ báo cáo đã giới hạn quyền, trước khi cắt số dòng trả cho mô hình.
function staffPositions(people: ReturnType<typeof staffRows>, metric: 'total' | 'decls', position: number, top: boolean) {
  const eligible = people.filter(row => row.name && (metric === 'decls'
    ? row.decls > 0
    : !row.countOnly && (row.decls > 0 || row.total !== 0)));
  if (metric === 'decls') eligible.sort((a, b) => b.decls - a.decls || a.name.localeCompare(b.name, 'vi'));
  const start = top ? 0 : position - 1;
  const rows = eligible.slice(start, top ? Math.min(position, 40) : position);
  const selected = rows[0];
  const tied = selected && !top
    ? eligible.filter(row => row !== selected && row[metric] === selected[metric]).map(row => row.name)
    : [];
  return {
    total: eligible.length,
    rows: rows.map((row, index) => ({
      rank: start + index + 1, name: row.name, kpi: round1(row.total), decls: row.decls, countOnly: row.countOnly,
    })),
    tied,
  };
}

export type StaffPositions = ReturnType<typeof staffPositions>;

async function toolNhanVien(args: Row, ctx: AiToolContext): Promise<AiToolOutcome> {
  const period = resolvePeriod(args, ctx);
  const view = await ctx.readReport(period.from, period.to);
  let rank = 0;
  const all = staffRows(view).map((row) => ({ ...row, rank: row.countOnly ? null : ++rank }));
  const needle = foldText(args.ten);
  const picked = needle ? all.filter((row) => foldText(row.name).includes(needle)) : all;
  const position = num(args.vi_tri);
  if (Number.isSafeInteger(position) && position > 0) {
    const metric = args.theo_so_to === true ? 'decls' : 'total';
    return {
      label: `Đọc bảng KPI nhân viên kỳ ${dmy(period.from)}–${dmy(period.to)}`,
      result: {
        ky: period,
        xep_hang: staffPositions(picked, metric, position, args.top === true),
        duong_dan: reportLink('staff', period),
      },
    };
  }
  let leaders;
  if (args.dan_dau === true) {
    const named = picked.filter((row) => row.name);
    const eligible = named.filter((row) => !row.countOnly && (row.decls > 0 || row.total !== 0));
    const mostDeclarations = named.reduce((max, row) => Math.max(max, row.decls), 0);
    leaders = {
      kpi: eligible.filter((row) => row.total === eligible[0]?.total)
        .map((row) => ({ ten: row.name, to_khai: row.decls, tong_diem: round1(row.total) })),
      san_luong: named.filter((row) => mostDeclarations > 0 && row.decls === mostDeclarations)
        .map((row) => ({ ten: row.name, to_khai: row.decls, chi_dem_to: row.countOnly })),
    };
  }
  return {
    label: needle ? `Đọc KPI của ${text(args.ten)}, kỳ ${dmy(period.from)}–${dmy(period.to)}` : `Đọc bảng KPI nhân viên kỳ ${dmy(period.from)}–${dmy(period.to)}`,
    result: {
      ky: period,
      tong_so_nhan_vien: all.length,
      ...(leaders ? { dan_dau: leaders } : {}),
      ...(args.tong_quan === true && !needle ? { tong_to: num(obj(view.summary.summary).decls), tong_kpi: round1(num(obj(view.summary.summary).kpi)) } : {}),
      nhan_vien: picked.slice(0, 40).map((row) => ({
        hang: row.rank,
        ten: row.name,
        to: row.team,
        to_khai: row.decls,
        nhap: row.imports,
        xuat: row.exports,
        diem_kpi: row.kpi,
        diem_cong_tru: row.adjust,
        tong_diem: round1(row.total),
        so_doanh_nghiep: row.companies.length,
        ...(needle
          ? {
              doanh_nghiep_nhieu_to_nhat: row.companies
                .slice()
                .sort((a, b) => num(b.decls) - num(a.decls))
                .slice(0, 8)
                .map((company) => ({ ten: text(company.cong_ty), mst: text(company.mst), to_khai: num(company.decls), diem: round1(num(company.kpi)) })),
            }
          : {}),
      })),
      duong_dan: reportLink('staff', period),
    },
  };
}

async function toolDoanhNghiep(args: Row, ctx: AiToolContext): Promise<AiToolOutcome> {
  const period = resolvePeriod(args, ctx);
  const view = await ctx.readReport(period.from, period.to);
  const { rows, previousOnly } = companyRows(view);
  const filter = text(args.loc) || 'tat_ca';
  const needle = foldText(args.tim);
  const limit = Math.min(40, Math.max(1, Math.trunc(num(args.gioi_han)) || 15));
  const label = `Đọc doanh nghiệp kỳ ${dmy(period.from)}–${dmy(period.to)}${FILTER_TEXT[filter] ? ` (lọc: ${FILTER_TEXT[filter]})` : ''}`;
  if (filter === 'ky_nay_chua_co') {
    const lost = previousOnly.filter((item) => !needle || foldText(`${item.name} ${item.mst}`).includes(needle));
    return {
      label,
      result: {
        ky: period,
        tong_so: lost.length,
        doanh_nghiep: lost.slice(0, limit).map((item) => ({
          ten: text(item.name), mst: text(item.mst), ca_ky_truoc: num(item.prevFull), cung_ky_truoc: num(item.prevSame), to_cuoi_cung: text(item.lastDate), dai_ly: text(item.agency),
        })),
        duong_dan: reportLink('companies', period),
      },
    };
  }
  const tests: Record<string, (row: (typeof rows)[number]) => boolean> = {
    tat_ca: () => true,
    tang: (row) => row.prevSame !== null && row.prevSame > 0 && row.decls > row.prevSame,
    giam: (row) => row.prevSame !== null && row.prevSame > 0 && row.decls < row.prevSame,
    moi_quay_lai: (row) => row.status === 'new' || row.status === 'back',
    chua_gan: (row) => row.unassigned > 0,
  };
  const picked = rows
    .filter(tests[filter] ?? tests.tat_ca)
    .filter((row) => !needle || foldText(`${row.name} ${row.mst}`).includes(needle));
  const sorted = picked.slice().sort((a, b) => {
    if (filter === 'giam') return (a.diff ?? 0) - (b.diff ?? 0);
    if (filter === 'tang') return (b.diff ?? 0) - (a.diff ?? 0);
    if (filter === 'chua_gan') return b.unassigned - a.unassigned;
    return b.decls - a.decls;
  });
  const shown = sorted.slice(0, limit);
  const assigned = shown.some((row) => row.unassigned > 0) && ctx.readAssignedTaxCodes
    ? new Set(await ctx.readAssignedTaxCodes())
    : null;
  return {
    label,
    result: {
      ky: period,
      ky_so_sanh: view.summary.comparison ?? null,
      tong_so: picked.length,
      tong_doanh_nghiep_trong_ky: rows.length,
      doanh_nghiep: shown.map((row) => ({
        ten: row.name,
        mst: row.mst,
        to_khai: row.decls,
        cung_ky_truoc: row.prevSame,
        chenh_lech: row.diff,
        diem_kpi: row.kpi,
        nhan_vien: row.staff.map(([name, decls]) => `${name} (${decls} tờ)`).join(', ') || 'chưa gán',
        ...(row.unassigned
          ? {
              to_chua_gan: row.unassigned,
              nguoi_lam_nhieu_nhat: row.staff[0]?.[0] ?? '',
              ty_le_nguoi_do: row.staff[0] ? Math.round((row.staff[0][1] / Math.max(1, row.decls - row.unassigned)) * 100) : 0,
              da_co_dong_gan_mst: assigned?.has(row.mst) ?? null,
            }
          : {}),
        ...(row.status ? { trang_thai: STATUS_TEXT[row.status] } : {}),
        ...(row.agency ? { dai_ly: row.agency } : {}),
        ...(row.redChannel ? { to_luong_do: row.redChannel } : {}),
      })),
      ...(filter === 'chua_gan'
        ? { luu_y: 'Doanh nghiệp đã có dòng gán MST mà vẫn có tờ chưa gán thì nguyên nhân thường là máy tính truyền tờ khai chưa được phân loại (trang Gán MST và Đại lý, tab Máy tính: /?tab=mst-hq&mstTab=machines). Chỉ đề nghị gán MST cho doanh nghiệp chưa có dòng gán.' }
        : {}),
      duong_dan: reportLink('companies', period),
    },
  };
}

async function toolHaiQuan(args: Row, ctx: AiToolContext): Promise<AiToolOutcome> {
  const period = resolvePeriod(args, ctx);
  const view = await ctx.readReport(period.from, period.to);
  return {
    label: `Đọc tờ khai theo chi cục hải quan kỳ ${dmy(period.from)}–${dmy(period.to)}`,
    result: {
      ky: period,
      ky_so_sanh: view.summary.comparison ?? null,
      chi_cuc: list(view.summary.offices).slice(0, 30).map((office) => {
        const code = text(office.maHq);
        const name = text(office.displayName);
        const label = name && name !== code ? (code ? `${name} (mã ${code})` : name) : code || 'Chưa rõ chi cục';
        return {
          ten: label,
          ma: code,
          to_khai: num(office.decls),
          ky_truoc: num(office.prevDecls),
          to_chua_gan: num(office.unassigned),
          nhan_vien_chinh: list(office.staff).slice(0, 2).map((staff) => `${text(staff.staffName)} (${num(staff.decls)} tờ)`).join(', '),
        };
      }),
      duong_dan: reportLink('hq', period),
    },
  };
}

async function toolDiemCongTru(args: Row, ctx: AiToolContext): Promise<AiToolOutcome> {
  const period = resolvePeriod(args, ctx);
  const view = await ctx.readReport(period.from, period.to);
  const adjustments = obj(view.summary.adjustments);
  const needle = foldText(args.ten);
  const slips = list(adjustments.list).filter((slip) => !needle || foldText(slip.staffName).includes(needle));
  const totals = needle ? {
    pendingCount: slips.filter((slip) => slip.status === 'pending').length,
    approvedCount: slips.filter((slip) => slip.status === 'approved').length,
    rejectedCount: slips.filter((slip) => slip.status === 'rejected').length,
    totalPoints: slips.reduce((sum, slip) => sum + (slip.status === 'approved' ? num(slip.totalPoints) : 0), 0),
  } : adjustments;
  return {
    label: `Đọc phiếu điểm cộng trừ kỳ ${dmy(period.from)}–${dmy(period.to)}`,
    result: {
      ky: period,
      cho_duyet: num(totals.pendingCount),
      da_duyet: num(totals.approvedCount),
      tu_choi: num(totals.rejectedCount),
      tong_diem_da_tinh: round1(num(totals.totalPoints)),
      so_phieu: slips.length,
      phieu: slips.slice(0, 25).map((slip) => ({
        nhan_vien: text(slip.staffName), thang: text(slip.month), diem: round1(num(slip.totalPoints)), trang_thai: text(slip.status),
        doanh_nghiep: text(slip.companyName), ghi_chu: text(slip.note).slice(0, 120),
      })),
      duong_dan: reportLink('adjustments', period),
    },
  };
}

async function toolTimHoiThoai(args: Row, ctx: AiToolContext): Promise<AiToolOutcome> {
  const found = await ctx.store.searchMessages(ctx.actor.username, text(args.tu_khoa), 8);
  return {
    label: `Tìm trong các cuộc trò chuyện trước: "${text(args.tu_khoa)}"`,
    result: { ket_qua: found.map((item) => ({ ngay: item.createdAt.slice(0, 10), ai_noi: item.role === 'user' ? 'người dùng' : 'trợ lý', noi_dung: item.content.slice(0, 400) })) },
  };
}

async function toolXemCachLam(args: Row, ctx: AiToolContext): Promise<AiToolOutcome> {
  const needle = foldText(args.ten);
  const skills = (await ctx.store.listLearnings()).filter((item) => item.kind === 'skill' && item.status === 'approved' && (!item.id.startsWith('private-')||item.createdBy===ctx.actor.username));
  const skill = skills.find((item) => foldText(item.title) === needle) ?? skills.find((item) => foldText(item.title).includes(needle));
  if (!skill) return { label: `Tìm cách làm "${text(args.ten)}"`, result: { loi: 'Không có cách làm nào tên như vậy.' } };
  await ctx.store.bumpLearning(skill.id, 'uses');
  return { label: `Dùng cách làm đã học: ${skill.title}`, result: { ten: skill.title, cac_buoc: skill.body, ma_cach_lam: skill.id } };
}

async function proposeLearning(kind: 'note' | 'skill', title: string, body: string, ctx: AiToolContext): Promise<AiToolOutcome> {
  if (!body) return { label: 'Đề nghị ghi nhớ', result: { loi: 'Thiếu nội dung.' } };
  const auto = ctx.settings.learningApproval === 'auto';
  const now = ctx.now();
  const learning: AiLearning = {
    id: ctx.newId(), kind, title: title.slice(0, 120), body: body.slice(0, kind === 'note' ? 400 : 2000),
    status: auto ? 'approved' : 'pending', createdBy: ctx.actor.username, reviewedBy: auto ? 'tự động' : '',
    uses: 0, helpful: 0, createdAt: now, updatedAt: now,
  };
  await ctx.store.saveLearning(learning);
  return {
    label: kind === 'note' ? 'Đề nghị ghi vào sổ tay' : `Đề nghị lưu cách làm: ${learning.title}`,
    result: { da_ghi: true, trang_thai: auto ? 'đã áp dụng ngay' : 'chờ quản trị viên duyệt' },
    card: { type: 'learning', id: learning.id, kind, title: learning.title, body: learning.body, status: learning.status },
  };
}

async function toolGanMst(args: Row, ctx: AiToolContext): Promise<AiToolOutcome> {
  const label = 'Chuẩn bị việc gán nhân viên phụ trách';
  if (!ctx.canAssignMst) return { label, result: { loi: 'Người dùng này không có quyền sửa gán MST.' } };
  const from = ISO_DAY.test(text(args.tu_ngay)) ? text(args.tu_ngay) : ctx.period.from;
  const view = await ctx.readReport(ctx.period.from, ctx.period.to);
  const companies = new Map(companyRows(view).rows.map((row) => [row.mst, row]));
  const staff = staffRows(view);
  const assigned = new Set((await ctx.readAssignedTaxCodes?.()) ?? []);
  const rows: Array<{ mst: string; company: string; person: string; team: string }> = [];
  const rejected: string[] = [];
  for (const item of list(args.danh_sach).slice(0, 50)) {
    const mst = text(item.mst).replace(/\D/g, '');
    const company = companies.get(mst);
    const needle = foldText(item.nhan_vien);
    const exact = staff.filter((row) => foldText(row.name) === needle);
    const matches = exact.length ? exact : staff.filter((row) => needle && foldText(row.name).includes(needle));
    if (!company) rejected.push(`MST ${mst || '(trống)'}: không có tờ khai trong kỳ`);
    else if (assigned.has(mst)) rejected.push(`${company.name}: đã có dòng gán MST nên tờ chưa gán là do nguyên nhân khác (thường do máy tính chưa phân loại)`);
    else if (matches.length !== 1) rejected.push(`${company.name}: không xác định được nhân viên "${text(item.nhan_vien)}"`);
    else if (rows.some((row) => row.mst === mst)) rejected.push(`${company.name}: trùng dòng`);
    else rows.push({ mst, company: company.name, person: matches[0].name, team: matches[0].team });
  }
  if (!rows.length) return { label, result: { loi: 'Không có dòng nào hợp lệ.', bi_loai: rejected } };
  const action: AiAction = {
    id: ctx.newId(), username: ctx.actor.username, conversationId: ctx.conversationId, kind: 'assign_mst',
    payload: { from, rows,scope:ctx.scope }, status: 'pending', result: null, createdAt: ctx.now(),
  };
  await ctx.store.saveAction(action);
  return {
    label,
    result: { cho_nguoi_dung_xac_nhan: true, so_dong: rows.length, bi_loai: rejected, luu_y: 'Chưa ghi gì. Người dùng phải bấm Xác nhận trên thẻ.' },
    card: { type: 'action', id: action.id, kind: 'assign_mst', from, rows, status: 'pending' },
  };
}

export async function runAiTool(name: string, args: Row, ctx: AiToolContext): Promise<AiToolOutcome> {
  switch (name) {
    case 'tong_quan_kpi': return toolTongQuan(args, ctx);
    case 'kpi_nhan_vien': return toolNhanVien(args, ctx);
    case 'kpi_doanh_nghiep': return toolDoanhNghiep(args, ctx);
    case 'kpi_hai_quan': return toolHaiQuan(args, ctx);
    case 'diem_cong_tru': return toolDiemCongTru(args, ctx);
    case 'tim_hoi_thoai_cu': return toolTimHoiThoai(args, ctx);
    case 'xem_cach_lam': return toolXemCachLam(args, ctx);
    case 'de_nghi_ghi_nho': return proposeLearning('note', '', text(args.noi_dung), ctx);
    case 'de_nghi_luu_cach_lam':
      return proposeLearning('skill', text(args.ten), [text(args.mo_ta), text(args.cac_buoc)].filter(Boolean).join('\n'), ctx);
    case 'de_nghi_gan_mst': return toolGanMst(args, ctx);
    default: return { label: `Công cụ lạ: ${name}`, result: { loi: 'Không có công cụ này.' } };
  }
}
