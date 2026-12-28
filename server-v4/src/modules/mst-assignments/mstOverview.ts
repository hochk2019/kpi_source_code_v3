import { summarizeTaxCode, type MstState, type Period } from './mstPeriodRules.js';

// Hàm thuần dựng payload GET /overview (design 4.4): không gọi DB, không đọc đồng hồ —
// `today` luôn là tham số. Bộ đọc (postgresMstPeriodsReader) chuẩn bị đầu vào, kể cả
// agency đã gom sẵn theo binding; hàm này chỉ nhóm theo MST và định hình JSON.

export type OverviewAgency = { agents: string[]; company: string };

/** Một giai đoạn của bảng tổng quan: các trường của Period cộng thêm cột đọc thêm từ SQL. */
export type OverviewPeriodRow = Period & {
  serviceOnly?: boolean;
  displayCompany?: string;
  shortName?: string;
  /** Hồ sơ có vai trò nhưng chưa từng có giai đoạn. Không dùng để tính phân công. */
  profileOnly?: boolean;
  company: string;
  status: string;
  origin: string;
  /** `ma.created_at::text` — chỉ dùng để so sánh sớm/muộn trong cùng một tập kết quả (cùng định dạng). */
  created_at: string;
  /** null khi MST không có binding; reader gom agents theo đúng thứ tự binding. */
  agency: OverviewAgency | null;
  payerNames?: string[];
};

export type OverviewDeclarationStatsRow = {
  mst: string;
  total: number;
  unassigned: number;
  first_date: string | null;
  last_date: string | null;
};

export type OverviewLastEventRow = {
  mst: string;
  occurred_at: string;
  actor_username: string;
};

/** Đầu vào của buildOverview trừ `today` — đúng shape `readOverviewInputs()` của bộ đọc trả về. */
export type MstOverviewInputs = {
  periods: OverviewPeriodRow[];
  declarationStats: OverviewDeclarationStatsRow[];
  lastEvents: OverviewLastEventRow[];
  unassignedDeclarations: number;
  unknownTaxCodes: number;
};

export type OverviewPeriodSummary = Pick<Period, 'effective_from' | 'effective_to' | 'person_import' | 'person_export' | 'team'>;

export type AssignmentDisplayState = MstState | 'not_required' | 'review';

export function summarizeAssignmentDisplay(rows: readonly OverviewPeriodRow[], today: string, total: number) {
  const periods = rows.filter(row => !row.profileOnly);
  const summary = summarizeTaxCode(periods, today);
  const serviceOnly = rows[0]?.serviceOnly === true;
  const state: AssignmentDisplayState = serviceOnly
    ? (total > 0 ? 'review' : 'not_required')
    : summary.state;
  return {
    ...summary, periods, state, missing: serviceOnly ? null : summary.missing,
    company: rows[0]?.displayCompany || ((summary.latest as OverviewPeriodRow | null)?.company ?? rows[0]?.company ?? null),
  };
}

export type MstOverviewItem = {
  mst: string;
  company: string | null;
  shortName?: string;
  state: AssignmentDisplayState;
  missing: 'import' | 'export' | null;
  current: OverviewPeriodSummary | null;
  latest: OverviewPeriodSummary | null;
  periodCount: number;
  origin: string;
  lastChangedAt: string | null;
  lastChangedBy: string | null;
  agency: OverviewAgency | null;
  payerNames?: string[];
  declarations: { total: number; unassigned: number; firstDate: string | null; lastDate: string | null };
};

export type MstOverview = {
  items: MstOverviewItem[];
  counts: Record<AssignmentDisplayState | 'total', number>;
  unassignedDeclarations: number;
  unknownTaxCodes: number;
  today: string;
};

/** current/latest trong JSON chỉ gồm 5 trường của giai đoạn (design 4.4) — không lôi theo cột đọc thêm. */
const summarizePeriod = (period: Period | null): OverviewPeriodSummary | null =>
  period
    ? {
        effective_from: period.effective_from,
        effective_to: period.effective_to,
        person_import: period.person_import,
        person_export: period.person_export,
        team: period.team,
      }
    : null;

/** Giai đoạn có created_at sớm nhất; hòa nhau thì dòng đứng trước trong danh sách thắng (ổn định). */
const earliestCreatedOf = (periods: readonly OverviewPeriodRow[]): OverviewPeriodRow =>
  periods.reduce((a, b) => (a.created_at <= b.created_at ? a : b));

export function buildOverview(input: MstOverviewInputs & { today: string }): MstOverview {
  const periodsByMst = new Map<string, OverviewPeriodRow[]>();
  for (const period of input.periods) {
    const list = periodsByMst.get(period.mst) ?? [];
    list.push(period);
    periodsByMst.set(period.mst, list);
  }
  const statsByMst = new Map(input.declarationStats.map((row) => [row.mst, row]));
  const eventsByMst = new Map(input.lastEvents.map((row) => [row.mst, row]));

  const items: MstOverviewItem[] = [...periodsByMst.keys()].sort().map((mst) => {
    const periods = periodsByMst.get(mst) ?? [];
    const event = eventsByMst.get(mst);
    const stats = statsByMst.get(mst);
    const summary = summarizeAssignmentDisplay(periods, input.today, stats?.total ?? 0);
    const agency = periods[0]?.agency ?? null;
    return {
      mst,
      company: summary.company,
      ...(periods[0]?.shortName ? { shortName: periods[0].shortName } : {}),
      state: summary.state,
      missing: summary.missing,
      current: summarizePeriod(summary.current),
      latest: summarizePeriod(summary.latest),
      periodCount: summary.periods.length,
      origin: earliestCreatedOf(periods).origin,
      lastChangedAt: event?.occurred_at ?? null,
      lastChangedBy: event?.actor_username ?? null,
      agency: agency ? { agents: [...agency.agents], company: agency.company } : null,
      ...(periods[0]?.payerNames ? { payerNames: periods[0].payerNames } : {}),
      declarations: stats
        ? { total: stats.total, unassigned: stats.unassigned, firstDate: stats.first_date, lastDate: stats.last_date }
        : { total: 0, unassigned: 0, firstDate: null, lastDate: null },
    };
  });

  const counts = { total: items.length, assigned: 0, partial: 0, pending: 0, expired: 0, conflict: 0, not_required: 0, review: 0 };
  for (const item of items) {
    counts[item.state] += 1;
  }

  return {
    items,
    counts,
    unassignedDeclarations: input.unassignedDeclarations,
    unknownTaxCodes: input.unknownTaxCodes,
    today: input.today,
  };
}
