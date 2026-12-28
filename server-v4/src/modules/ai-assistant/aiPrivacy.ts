import { foldText, type AiActor, type ReportView } from './aiTools.js';
import type { AiLearning } from './aiStore.js';

type Row = Record<string, unknown>;
const rows = (value: unknown): Row[] => (Array.isArray(value) ? value : []);
const number = (v: unknown) => Number(v) || 0;
export const same = (a: unknown, b: unknown) =>
  Boolean(String(a ?? '').trim()) &&
  String(a).trim().normalize().toLowerCase() ===
    String(b ?? '')
      .trim()
      .normalize()
      .toLowerCase();
export const isAdmin = (actor: AiActor) => actor.role === 'admin';
export function scopeName(actor: AiActor) {
  if (isAdmin(actor)) return 'Toàn công ty';
  if (actor.role === 'lead') return actor.teamName?.trim() ? 'Tổ phụ trách — ' + actor.teamName.trim() : '';
  return actor.memberName?.trim() ? 'Cá nhân — ' + actor.memberName.trim() : '';
}
export function canSeePerson(actor: AiActor, name: unknown, team: unknown) {
  return isAdmin(actor) || (actor.role === 'lead' ? same(actor.teamName, team) : same(actor.memberName, name));
}
export function scopedReport(
  view: ReportView,
  actor: AiActor,
  filters: Record<string, string> = {},
  personalOnly = false,
): ReportView {
  if (!scopeName(actor)) throw Error('Tài khoản chưa liên kết nhân viên hoặc tổ.');
  if (
    !personalOnly &&
    isAdmin(actor) &&
    !filters.staff &&
    !filters.team &&
    !filters.status &&
    !filters.group &&
    !(filters.q && filters.view === 'adjustments') &&
    filters.mine !== '1'
  )
    return view;
  const team = view.teams.items.find((t) => same(t.key, filters.team))?.name || filters.team;
  const staffName = view.staff.items.find((t) => same(t.key, filters.staff))?.name || filters.staff;
  const allowed = (name: unknown, teamLabel: unknown) =>
    canSeePerson(actor, name, teamLabel) &&
    (!personalOnly || same(actor.memberName, name)) &&
    (!staffName || same(staffName, name)) &&
    (!team || same(team, teamLabel));
  const staff = view.staff.items.filter((p) => allowed(p.name, p.teamLabel));
  const summary = { decls: 0, kpi: 0, import: 0, export: 0 };
  const companies = new Map<string, Row>();
  for (const member of staff) {
    const stats = (member.stats ?? {}) as Row;
    for (const k of Object.keys(summary) as (keyof typeof summary)[]) summary[k] += number(stats[k]);
    for (const c of rows(member.companies)) {
      const mst = String(c.mst ?? '');
      if (!mst) continue;
      const prev = companies.get(mst);
      companies.set(mst, { mst, name: c.cong_ty, decls: number(prev?.decls) + number(c.decls) });
    }
  }
  const list = rows((view.summary.adjustments as Row)?.list).filter(
    (s) =>
      allowed(s.staffName, s.teamName) &&
      (!filters.status || filters.status === s.status) &&
      (filters.mine !== '1' || same(s.staffName, actor.memberName)) &&
      (!filters.group || filters.group === s.optionKey || filters.group === s.groupKey) &&
      (!filters.q ||
        foldText(
          [
            s.staffName,
            s.label,
            s.references,
            s.companyName,
            s.taxCode,
            s.customerName,
            s.customerTaxCode,
            s.beneficiaryName,
            s.beneficiaryTaxCode,
            s.note,
          ].join(' '),
        ).includes(foldText(filters.q))),
  );
  const approved = list.filter((s) => s.status === 'approved');
  return {
    staff: { items: staff },
    teams: { items: [] },
    summary: {
      summary,
      companyInsights: { companyCount: companies.size, companies: [...companies.values()] },
      adjustments: {
        list,
        pendingCount: list.filter((s) => s.status === 'pending').length,
        approvedCount: approved.length,
        rejectedCount: list.filter((s) => s.status === 'rejected').length,
        totalPoints: approved.reduce((s, p) => s + number(p.totalPoints), 0),
      },
    },
  };
}

export const personal = (item: AiLearning) => item.id.startsWith('private-');
export const visible = (item: AiLearning, actor: AiActor) =>
  item.status === 'approved' && (!personal(item) || item.createdBy === actor.username);

// Không gửi câu người dùng, lịch sử, ghi chú hay giá trị lọc nguyên văn.
export function privateQuestion(input: string) {
  const q = foldText(input);
  const keywords = [
    'kpi',
    'tong quan',
    'nhan vien',
    'doanh nghiep',
    'khach',
    'tang',
    'giam',
    'chua gan',
    'dai ly',
    'to khai',
    'tuan',
    'thang',
    'nam',
    'ky truoc',
    'ky nay',
    'hom nay',
    'hai quan',
    'diem cong tru',
    'phieu',
    'xep hang',
    'dan dau',
    'nhap',
    'xuat',
    'so sanh',
    'bao nhieu',
    'ghi nho',
    'cach lam',
    'gan mst',
    'lich su',
    'hoi thoai',
    'to doi',
  ];
  return (
    keywords.filter((k) => (' ' + q.replace(/[^a-z ]/g, ' ') + ' ').includes(' ' + k + ' ')).join(', ') ||
    'Hướng dẫn sử dụng hệ thống KPI'
  );
}

// Dùng bí danh theo lượt. Văn bản tự do và khóa định danh không đi qua nhà cung cấp.
export function aliases() {
  const originals = new Map<string, string>();
  const keys = new Map<string, string>();
  function hide(v: string) {
    if (!v) return '';
    let key = keys.get(v);
    if (!key) {
      key = '[Mã ' + (keys.size + 1) + ']';
      keys.set(v, key);
      originals.set(key, v);
    }
    return key;
  }
  const encode = (value: unknown) =>
    JSON.stringify(value, (key: string, v: unknown) => {
      if (key === 'ghi_chu' || key === 'noi_dung' || key === 'cac_buoc' || key === 'ma_cach_lam') return undefined;
      if (typeof v !== 'string') return v;
      if ((key === 'from' || key === 'to') && /^\d{4}-\d\d-\d\d$/.test(v)) return v;
      if (key === 'duong_dan' && /^\/\?tab=reports&view=[a-z]+&range=custom&from=[\d-]+&to=[\d-]+$/.test(v)) return v;
      if (
        ['approved', 'pending', 'rejected', 'mới', 'quay lại', 'đã áp dụng ngay', 'chờ quản trị viên duyệt'].includes(v)
      )
        return v;
      return hide(v);
    });
  // Nhà cung cấp có thể đổi khoảng trắng thường thành khoảng trắng hẹp khi viết số.
  return {
    encode,
    resolve: (value: string) =>
      value.replace(/\[Mã[^\S\r\n]*(\d+)\]/gi, (key, number: string) => originals.get('[Mã ' + number + ']') ?? key),
  };
}
