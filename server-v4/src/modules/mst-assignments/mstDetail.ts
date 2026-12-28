import { normalizePersonName } from './mstAssignmentChanges.js';
import { summarizeAssignmentDisplay, type AssignmentDisplayState, type OverviewAgency, type OverviewPeriodRow } from './mstOverview.js';
import {
  containsDate,
  dayAfter,
  dayBefore,
  resolveAssignee,
  type RosterMember,
} from './mstPeriodRules.js';

// Hàm thuần dựng payload GET /detail (design 4.5): không gọi DB, không đọc đồng hồ —
// `today` luôn là tham số. Bộ đọc chuẩn bị giai đoạn, tờ khai, lịch sử và roster;
// hàm này chỉ đếm và định hình JSON.

export type DetailDeclarationRow = {
  declared_at: string;
  is_export: boolean;
  staff: string;
  agency: string;
  company: string;
};

export type DetailPeriodRow = OverviewPeriodRow;

export type DetailPeriodSummary = {
  mst: string;
  company: string;
  person_import: string;
  person_export: string;
  team: string;
  effective_from: string;
  effective_to: string;
  status: string;
  origin: string;
  declarations: { total: number; unassigned: number; mismatch: number };
};

export type DetailGap = { from: string; to: string; declarations: number };

export type MstDetail = {
  mst: string;
  company: string;
  state: AssignmentDisplayState;
  missing: 'import' | 'export' | null;
  periods: DetailPeriodSummary[];
  gaps: DetailGap[];
  agency: OverviewAgency | null;
  suggested: { agency: string | null; company: string | null };
  history: unknown[];
};

export type MstDetailInputs = {
  periods: DetailPeriodRow[];
  declarations: DetailDeclarationRow[];
  history: unknown[];
  roster: RosterMember[];
  today: string;
};

const lowerBound = (period: DetailPeriodRow): string => period.effective_from || '0000-00-00';
const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function buildDetail(input: MstDetailInputs): MstDetail {
  const summary = summarizeAssignmentDisplay(input.periods, input.today, input.declarations.length);
  const orderedPeriods = [...summary.periods].sort((a, b) => compareText(lowerBound(b), lowerBound(a)));
  const agency = input.periods.find((period) => period.agency)?.agency ?? null;

  return {
    mst: input.periods[0]?.mst ?? '',
    company: summary.company ?? '',
    state: summary.state,
    missing: summary.missing,
    periods: orderedPeriods.map((period) => ({
      mst: period.mst,
      company: period.company,
      person_import: period.person_import,
      person_export: period.person_export,
      team: period.team,
      effective_from: period.effective_from,
      effective_to: period.effective_to,
      status: period.status,
      origin: period.origin,
      declarations: countDeclarationsInPeriod(period, summary.periods, input.declarations, input.roster),
    })),
    gaps: buildGaps(summary.periods, input.declarations),
    agency: agency ? { agents: [...agency.agents], company: agency.company } : null,
    suggested: {
      agency: mostFrequentText(input.declarations.map((declaration) => declaration.agency)),
      company: mostFrequentText(input.declarations.map((declaration) => declaration.company)),
    },
    history: [...input.history],
  };
}

// Giá trị khác rỗng xuất hiện nhiều nhất sau khi trim; hòa nhau thì giá trị gặp trước thắng.
function mostFrequentText(values: readonly string[]): string | null {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const value = raw.trim();
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  let best: string | null = null;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

function buildGaps(
  periods: readonly DetailPeriodRow[],
  declarations: readonly DetailDeclarationRow[],
): DetailGap[] {
  return uncoveredRanges(periods)
    .map((range) => ({
      ...range,
      declarations: declarations.filter((declaration) => rangeContainsDate(range, declarationDate(declaration))).length,
    }))
    .filter((range) => range.declarations > 0);
}

// Phần bù của các giai đoạn trên trục ngày rời rạc. Biên rỗng của kết quả nghĩa là
// trước giai đoạn đầu (`from`) hoặc sau giai đoạn cuối đã kết thúc (`to`).
function uncoveredRanges(periods: readonly DetailPeriodRow[]): Array<{ from: string; to: string }> {
  const ordered = [...periods].sort((a, b) => compareText(lowerBound(a), lowerBound(b)));
  const ranges: Array<{ from: string; to: string }> = [];
  let coverageEnd: string | null = null;
  let coverageOpen = false;
  let hasCoverage = false;

  for (const period of ordered) {
    if (coverageOpen) break;
    const start = period.effective_from;
    const end = period.effective_to;

    if (!hasCoverage) {
      if (start) ranges.push({ from: '', to: dayBefore(start) });
    } else if (start && coverageEnd) {
      const nextUncovered = dayAfter(coverageEnd);
      if (start > nextUncovered) ranges.push({ from: nextUncovered, to: dayBefore(start) });
    }

    if (end) {
      if (!coverageEnd || end > coverageEnd) coverageEnd = end;
    } else {
      coverageOpen = true;
    }
    hasCoverage = true;
  }

  if (!hasCoverage) return [{ from: '', to: '' }];
  if (!coverageOpen && coverageEnd) ranges.push({ from: dayAfter(coverageEnd), to: '' });
  return ranges;
}

function rangeContainsDate(range: { from: string; to: string }, isoDate: string): boolean {
  if (!isoDate) return false;
  return (!range.from || range.from <= isoDate) && (!range.to || isoDate <= range.to);
}

function countDeclarationsInPeriod(
  period: DetailPeriodRow,
  allPeriods: readonly DetailPeriodRow[],
  declarations: readonly DetailDeclarationRow[],
  roster: readonly RosterMember[],
): { total: number; unassigned: number; mismatch: number } {
  const inside = declarations.filter((declaration) => containsDate(period, declarationDate(declaration)));
  let unassigned = 0;
  let mismatch = 0;

  for (const declaration of inside) {
    const staff = declaration.staff.trim();
    if (!staff) {
      unassigned += 1;
      continue;
    }
    const assignee = resolveAssignee(allPeriods, roster, {
      declaredAt: declarationDate(declaration),
      isExport: declaration.is_export,
    });
    if (assignee.staff && normalizePersonName(assignee.staff) !== normalizePersonName(staff)) {
      mismatch += 1;
    }
  }

  return { total: inside.length, unassigned, mismatch };
}

function declarationDate(declaration: DetailDeclarationRow): string {
  return declaration.declared_at.slice(0, 10);
}
