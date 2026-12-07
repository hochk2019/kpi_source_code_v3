// Phải là đúng hàm chuẩn hoá của khâu nhập (declarationsImportService): số ECUS dài 12 chữ số, khoá
// lưu trong kho là 11 chữ số đầu. Bản của packages/domain không cắt độ dài nên không khớp kho.
import { normalizeDeclarationNumber } from '../../legacy/legacy-normalizers.js';

export const KPI_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export type AutoSyncPlanConfig = {
  enabled: boolean;
  auto: {
    everyMinutes: number;
    workStart: string;
    workEnd: string;
    workDays: number[];
    nightlyTime: string;
    dayWindowDays: number;
    nightWindowDays: number;
    inventoryMonths: number;
    lateGraceDays: number;
    lateTrackingSince: string;
  };
};

export type AutoSyncPlanState = {
  lastNightlyDate: string;
  lastFrequentSlot: string;
};

export type DueRun =
  | { kind: 'nightly' | 'frequent'; slot: string; window: { from: string; to: string } }
  | { kind: 'none'; slot: string; window: { from: string; to: string } };

const NONE_WINDOW = { from: '', to: '' };

const dateTimeFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: KPI_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function localParts(nowIso: string): {
  date: string;
  time: string;
  weekday: number;
  minutes: number;
} {
  const parts = dateTimeFormat.formatToParts(new Date(nowIso));
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  const year = values.year ?? '1970';
  const month = values.month ?? '01';
  const day = values.day ?? '01';
  const hour = values.hour === '24' ? '00' : values.hour ?? '00';
  const minute = values.minute ?? '00';
  const date = `${year}-${month}-${day}`;
  const time = `${hour}:${minute}`;

  return {
    date,
    time,
    weekday: weekdayOfDate(date),
    minutes: Number.parseInt(hour, 10) * 60 + Number.parseInt(minute, 10),
  };
}

function weekdayOfDate(date: string): number {
  const [year, month, day] = date.split('-').map((part) => Number.parseInt(part, 10));
  const jsDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return ((jsDay + 6) % 7) + 1;
}

function parseDateUtc(date: string): number {
  const [year, month, day] = date.split('-').map((part) => Number.parseInt(part, 10));
  return Date.UTC(year, month - 1, day);
}

function formatDateUtc(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  return formatDateUtc(parseDateUtc(date) + days * 24 * 60 * 60 * 1000);
}

function minutesOfTime(time: string): number {
  const [hour, minute] = time.split(':').map((part) => Number.parseInt(part, 10));
  return (hour || 0) * 60 + (minute || 0);
}

export function dueRun(
  config: AutoSyncPlanConfig,
  state: AutoSyncPlanState,
  nowIso: string,
): DueRun {
  if (config?.enabled !== true) {
    return { kind: 'none', slot: '', window: { ...NONE_WINDOW } };
  }

  const auto = config.auto;
  const local = localParts(nowIso);

  if (auto.nightlyTime && local.minutes >= minutesOfTime(auto.nightlyTime) && state.lastNightlyDate !== local.date) {
    return {
      kind: 'nightly',
      slot: local.date,
      window: { from: addDays(local.date, -(auto.nightWindowDays - 1)), to: local.date },
    };
  }

  if (
    auto.workDays.includes(local.weekday) &&
    local.minutes >= minutesOfTime(auto.workStart) &&
    local.minutes <= minutesOfTime(auto.workEnd)
  ) {
    const slot = `${local.date}#${Math.floor(local.minutes / auto.everyMinutes)}`;
    if (slot !== state.lastFrequentSlot) {
      return {
        kind: 'frequent',
        slot,
        window: { from: addDays(local.date, -(auto.dayWindowDays - 1)), to: local.date },
      };
    }
  }

  return { kind: 'none', slot: '', window: { ...NONE_WINDOW } };
}

export function nextRunAt(
  config: AutoSyncPlanConfig,
  state: AutoSyncPlanState,
  nowIso: string,
): string | null {
  if (config?.enabled !== true) {
    return null;
  }

  const effectiveState = { ...state };
  const current = dueRun(config, effectiveState, nowIso);
  if (current.kind === 'nightly') {
    effectiveState.lastNightlyDate = current.slot;
  } else if (current.kind === 'frequent') {
    effectiveState.lastFrequentSlot = current.slot;
  }

  const startMs = new Date(nowIso).getTime();
  const limitMs = startMs + 8 * 24 * 60 * 60 * 1000;
  for (let cursor = startMs + 60 * 1000; cursor <= limitMs; cursor += 60 * 1000) {
    const scanned = new Date(cursor).toISOString();
    const due = dueRun(config, effectiveState, scanned);
    if (due.kind !== 'none') {
      const local = localParts(scanned);
      return `${local.date}T${local.time}+07:00`;
    }
  }

  return null;
}

export function inventoryRange(config: AutoSyncPlanConfig, nowIso: string): { from: string; to: string } {
  const local = localParts(nowIso);
  const [year, month] = local.date.split('-').map((part) => Number.parseInt(part, 10));
  const totalMonths = year * 12 + (month - 1) - config.auto.inventoryMonths;
  const fromYear = Math.floor(totalMonths / 12);
  const fromMonth = (totalMonths % 12) + 1;
  const from = `${fromYear}-${String(fromMonth).padStart(2, '0')}-01`;
  return { from, to: local.date };
}

export function diffInventory(
  inventory: Array<{ so_tk?: unknown; ngay_dang_ky?: unknown; mst?: unknown }>,
  known: Set<string>,
  filters: { include?: string[]; exclude?: string[] },
): Array<{ soTk: string; date: string }> {
  const include = new Set(filters?.include ?? []);
  const exclude = new Set(filters?.exclude ?? []);
  const seen = new Map<string, string>();

  for (const row of inventory ?? []) {
    const number = normalizeDeclarationNumber(row?.so_tk ?? '');
    if (!number || seen.has(number)) {
      continue;
    }

    const mst = typeof row?.mst === 'string' ? row.mst.trim() : '';
    if (exclude.has(mst)) {
      continue;
    }

    if (include.size > 0 && !include.has(mst)) {
      continue;
    }

    if (known.has(number)) {
      continue;
    }

    const rawDate = typeof row?.ngay_dang_ky === 'string' ? row.ngay_dang_ky : '';
    seen.set(number, rawDate.slice(0, 10));
  }

  return [...seen.entries()]
    .map(([soTk, date]) => ({ soTk, date }))
    .sort((left, right) => (left.date === right.date ? (left.soTk < right.soTk ? -1 : 1) : left.date < right.date ? -1 : 1));
}

export function planBackfillRanges(
  dates: string[],
  maxSpanDays: number = 31,
  maxRanges: number = 6,
): { ranges: Array<{ from: string; to: string }>; deferred: number } {
  const unique = [...new Set(dates.filter((date) => typeof date === 'string' && date))].sort();
  const ranges: Array<{ from: string; to: string }> = [];
  let covered = 0;

  while (covered < unique.length && ranges.length < maxRanges) {
    const from = unique[covered];
    const spanEnd = addDays(from, maxSpanDays);
    let end = from;
    let index = covered;
    while (index < unique.length && unique[index] < spanEnd) {
      end = unique[index];
      index += 1;
    }
    ranges.push({ from, to: end });
    covered = index;
  }

  return { ranges, deferred: unique.length - covered };
}

export function isLate(declaredAt: string, storedLocalDate: string, graceDays: number): boolean {
  if (!declaredAt || !storedLocalDate) {
    return false;
  }

  const declared = declaredAt.slice(0, 10);
  const [year, month] = declared.split('-').map((part) => Number.parseInt(part, 10));
  if (!year || !month) {
    return false;
  }

  const lastDayOfMonth = formatDateUtc(Date.UTC(year, month, 0));
  const threshold = addDays(lastDayOfMonth, graceDays);
  return storedLocalDate.slice(0, 10) > threshold;
}
