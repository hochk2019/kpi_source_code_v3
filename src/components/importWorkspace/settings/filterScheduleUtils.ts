import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { EcusSyncConfig } from '../importWorkspaceTypes';
import { formatMstList, parseMstList } from './mstListCodec';

const COPY = IMPORT_COPY.settings.filters;

type EcusFilterScheduleApi = Pick<ImportWorkspaceApi, 'readEcusConfig' | 'saveEcusConfig'>;

/** Trạng thái nháp của form: số nhập dạng chuỗi, MST dạng văn bản. */
export interface FilterScheduleDraft {
  includeText: string;
  excludeText: string;
  enabled: boolean;
  preferMonthFirst: boolean;
  everyMinutes: string;
  workStart: string;
  workEnd: string;
  workDays: number[];
  nightlyTime: string;
  dayWindowDays: string;
  nightWindowDays: string;
  inventoryMonths: string;
  lateGraceDays: string;
}

/** Mặc định theo thiết kế 6.1 khi cấu hình chưa có `auto` (bản ghi cũ). */
export const AUTO_DEFAULTS = {
  everyMinutes: 30,
  workStart: '07:00',
  workEnd: '19:00',
  workDays: [1, 2, 3, 4, 5, 6],
  nightlyTime: '03:00',
  dayWindowDays: 2,
  nightWindowDays: 7,
  inventoryMonths: 13,
  lateGraceDays: 3,
} as const;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function toDraft(c: EcusSyncConfig): FilterScheduleDraft {
  const a = { ...AUTO_DEFAULTS, ...(c.auto ?? {}) };
  return {
    includeText: formatMstList(c.includeTaxCodes ?? []),
    excludeText: formatMstList(c.excludeTaxCodes ?? []),
    enabled: c.enabled === true,
    preferMonthFirst: c.preferMonthFirst === true,
    everyMinutes: String(a.everyMinutes),
    workStart: a.workStart,
    workEnd: a.workEnd,
    workDays: Array.isArray(a.workDays) ? [...a.workDays] : [...AUTO_DEFAULTS.workDays],
    nightlyTime: a.nightlyTime,
    dayWindowDays: String(a.dayWindowDays),
    nightWindowDays: String(a.nightWindowDays),
    inventoryMonths: String(a.inventoryMonths),
    lateGraceDays: String(a.lateGraceDays),
  };
}

function integerIn(text: string, min: number, max: number): boolean {
  if (!/^\d+$/.test(text.trim())) return false;
  const n = Number(text);
  return n >= min && n <= max;
}

export function validateFilterSchedule(d: FilterScheduleDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  const include = parseMstList(d.includeText).invalid;
  const exclude = parseMstList(d.excludeText).invalid;
  if (include.length) errors['ecus-include-mst'] = formatCopy(COPY.invalidMst, { values: include.join(', ') });
  if (exclude.length) errors['ecus-exclude-mst'] = formatCopy(COPY.invalidMst, { values: exclude.join(', ') });
  if (!TIME_RE.test(d.workStart)) errors['ecus-auto-work-start'] = `${COPY.autoWorkFrom}: HH:mm.`;
  if (!TIME_RE.test(d.workEnd)) errors['ecus-auto-work-end'] = `${COPY.autoWorkTo}: HH:mm.`;
  if (TIME_RE.test(d.workStart) && TIME_RE.test(d.workEnd) && d.workStart >= d.workEnd) {
    errors['ecus-auto-work-end'] = COPY.autoWorkOrder;
  }
  if (d.nightlyTime !== '' && !TIME_RE.test(d.nightlyTime)) errors['ecus-auto-nightly'] = `${COPY.autoNightlyAt}: HH:mm.`;
  if (!integerIn(d.dayWindowDays, 1, 7)) errors['ecus-auto-day-window'] = `${COPY.autoDayWindow}: 1–7.`;
  if (!integerIn(d.nightWindowDays, 1, 31)) errors['ecus-auto-night-window'] = `${COPY.autoNightWindow}: 1–31.`;
  if (!integerIn(d.inventoryMonths, 1, 24)) errors['ecus-auto-inventory'] = `${COPY.autoInventory}: 1–24.`;
  if (!integerIn(d.lateGraceDays, 0, 15)) errors['ecus-auto-late-grace'] = `${COPY.autoLateGrace}: 0–15.`;
  return errors;
}

/** Không gửi `connection`/`lateTrackingSince`; luôn `preservePassword: true` để không mất mật khẩu đã lưu. */
export function saveFilterSchedule(api: EcusFilterScheduleApi, d: FilterScheduleDraft): Promise<EcusSyncConfig> {
  const config: Partial<EcusSyncConfig> = {
    enabled: d.enabled,
    includeTaxCodes: parseMstList(d.includeText).values,
    excludeTaxCodes: parseMstList(d.excludeText).values,
    preferMonthFirst: d.preferMonthFirst,
    auto: {
      everyMinutes: Number(d.everyMinutes),
      workStart: d.workStart,
      workEnd: d.workEnd,
      workDays: [...d.workDays].sort((x, y) => x - y),
      nightlyTime: d.nightlyTime,
      dayWindowDays: Number(d.dayWindowDays),
      nightWindowDays: Number(d.nightWindowDays),
      inventoryMonths: Number(d.inventoryMonths),
      lateGraceDays: Number(d.lateGraceDays),
    },
  };
  return api.saveEcusConfig(config, true);
}
