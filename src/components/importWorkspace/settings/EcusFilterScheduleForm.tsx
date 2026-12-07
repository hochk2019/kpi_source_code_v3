import { useEffect } from 'react';
import type { FormEvent, ReactElement } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ImportErrorSummary } from '../ImportErrorSummary';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { EcusSyncConfig } from '../importWorkspaceTypes';
import { formatMstList, parseMstList } from './mstListCodec';
import { useSettingsForm } from './useSettingsForm';

const COPY = IMPORT_COPY.settings.filters;

export interface EcusFilterScheduleFormProps {
  api: Pick<ImportWorkspaceApi, 'readEcusConfig' | 'saveEcusConfig'>;
  /** Cho `ImportSettingsTab` chặn rời mục khi có thay đổi chưa lưu. */
  onDirtyChange?: (dirty: boolean) => void;
}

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

const EVERY_OPTIONS = [15, 30, 60, 120];

/** Tên ngày trong tuần: 1 = thứ Hai … 7 = Chủ nhật (từ vựng lịch, không phải copy sản phẩm). */
const DAY_NAMES: Array<{ short: string; full: string }> = [
  { short: 'T2', full: 'Thứ Hai' },
  { short: 'T3', full: 'Thứ Ba' },
  { short: 'T4', full: 'Thứ Tư' },
  { short: 'T5', full: 'Thứ Năm' },
  { short: 'T6', full: 'Thứ Sáu' },
  { short: 'T7', full: 'Thứ Bảy' },
  { short: 'CN', full: 'Chủ nhật' },
];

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
export function saveFilterSchedule(api: EcusFilterScheduleFormProps['api'], d: FilterScheduleDraft): Promise<EcusSyncConfig> {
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

export function EcusFilterScheduleForm({ api, onDirtyChange }: EcusFilterScheduleFormProps) {
  const form = useSettingsForm<FilterScheduleDraft>(
    () => api.readEcusConfig().then(toDraft),
    (draft) => saveFilterSchedule(api, draft).then(toDraft),
  );
  const { draft, dirty, loading, saving, error, fieldErrors, setFieldErrors, setDraft, submit, reset } = form;

  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  if (!loading && !draft) {
    const message = formatCopy(IMPORT_COPY.settings.loadError, { message: error?.message ?? '' });
    return <ImportErrorSummary tone="destructive" title={message} items={[]} />;
  }
  if (loading || !draft) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-ds-text-muted">
        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
        {IMPORT_COPY.settings.loading}
      </p>
    );
  }

  const patch = (p: Partial<FilterScheduleDraft>) => setDraft((prev) => ({ ...prev, ...p }));
  const toggleDay = (day: number) =>
    patch({ workDays: draft.workDays.includes(day) ? draft.workDays.filter((x) => x !== day) : [...draft.workDays, day] });

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errors = validateFilterSchedule(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    await submit();
  };

  const field = (id: string, label: string, input: (aria: Record<string, unknown>) => ReactElement, hint?: string) => {
    const msg = fieldErrors[id];
    const hintId = hint ? `${id}-hint` : undefined;
    const describedBy = [msg ? `${id}-error` : undefined, hintId].filter(Boolean).join(' ') || undefined;
    return (
      <div className="space-y-1.5">
        <Label htmlFor={id} className="text-sm font-medium">{label}</Label>
        {input({ id, 'aria-invalid': msg ? true : undefined, 'aria-describedby': describedBy })}
        {hint ? <p id={hintId} className="text-sm text-ds-text-muted">{hint}</p> : null}
        {msg ? <p id={`${id}-error`} className="text-sm text-ds-destructive">{msg}</p> : null}
      </div>
    );
  };

  const summaryItems = Object.entries(fieldErrors).map(([id, message]) => ({ message, href: `#${id}` }));

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label={IMPORT_COPY.settings.sections.filters}>
      {summaryItems.length > 0 ? (
        <ImportErrorSummary tone="destructive" title={IMPORT_COPY.settings.fixFields} items={summaryItems} autoFocus />
      ) : null}
      {error ? <ImportErrorSummary tone="destructive" title={error.message} items={[]} /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {field('ecus-include-mst', COPY.include, (a) => (
          <Textarea {...a} className="" rows={4} value={draft.includeText} onChange={(e) => patch({ includeText: e.target.value })} />
        ), COPY.mstHint)}
        {field('ecus-exclude-mst', COPY.exclude, (a) => (
          <Textarea {...a} className="" rows={4} value={draft.excludeText} onChange={(e) => patch({ excludeText: e.target.value })} />
        ), COPY.mstHint)}
      </div>
      <div className="flex items-center gap-2">
        <Switch className="" id="ecus-sync-enabled" checked={draft.enabled} onCheckedChange={(v: boolean) => patch({ enabled: v })} />
        <Label htmlFor="ecus-sync-enabled" className="text-sm">{COPY.enabled}</Label>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {field('ecus-auto-every', COPY.autoEvery, (a) => (
          <select
            {...a}
            value={draft.everyMinutes}
            onChange={(e) => patch({ everyMinutes: e.target.value })}
            className="h-9 w-full rounded-md border border-ds-border bg-ds-surface px-3 text-sm text-ds-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-focus"
          >
            {EVERY_OPTIONS.map((m) => (
              <option key={m} value={m}>{m} {COPY.autoEveryUnit}</option>
            ))}
          </select>
        ))}
        {field('ecus-auto-work-start', COPY.autoWorkFrom, (a) => (
          <Input {...a} type="time" value={draft.workStart} onChange={(e) => patch({ workStart: e.target.value })} />
        ))}
        {field('ecus-auto-work-end', COPY.autoWorkTo, (a) => (
          <Input {...a} type="time" value={draft.workEnd} onChange={(e) => patch({ workEnd: e.target.value })} />
        ))}
        {field('ecus-auto-nightly', COPY.autoNightlyAt, (a) => (
          <Input {...a} type="time" value={draft.nightlyTime} onChange={(e) => patch({ nightlyTime: e.target.value })} />
        ), COPY.autoNightlyHint)}
        {field('ecus-auto-day-window', COPY.autoDayWindow, (a) => (
          <Input {...a} type="number" inputMode="numeric" value={draft.dayWindowDays} onChange={(e) => patch({ dayWindowDays: e.target.value })} />
        ))}
        {field('ecus-auto-night-window', COPY.autoNightWindow, (a) => (
          <Input {...a} type="number" inputMode="numeric" value={draft.nightWindowDays} onChange={(e) => patch({ nightWindowDays: e.target.value })} />
        ))}
        {field('ecus-auto-inventory', COPY.autoInventory, (a) => (
          <Input {...a} type="number" inputMode="numeric" value={draft.inventoryMonths} onChange={(e) => patch({ inventoryMonths: e.target.value })} />
        ))}
        {field('ecus-auto-late-grace', COPY.autoLateGrace, (a) => (
          <Input {...a} type="number" inputMode="numeric" value={draft.lateGraceDays} onChange={(e) => patch({ lateGraceDays: e.target.value })} />
        ))}
      </div>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-ds-text">{COPY.autoWorkDays}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1">
          {DAY_NAMES.map((d, i) => {
            const day = i + 1;
            return (
              <label key={day} className="flex cursor-pointer items-center gap-1.5 text-sm text-ds-text">
                <input
                  type="checkbox"
                  aria-label={d.full}
                  checked={draft.workDays.includes(day)}
                  onChange={() => toggleDay(day)}
                  className="size-4 accent-ds-primary"
                />
                {d.short}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="flex items-center gap-2">
        <Switch className="" id="ecus-month-first" checked={draft.preferMonthFirst} onCheckedChange={(v: boolean) => patch({ preferMonthFirst: v })} />
        <Label htmlFor="ecus-month-first" className="text-sm">{COPY.monthFirst}</Label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={!dirty || saving}>
          {saving ? IMPORT_COPY.settings.saving : IMPORT_COPY.settings.save}
        </Button>
        <Button type="button" variant="outline" disabled={!dirty || saving} onClick={reset}>
          {IMPORT_COPY.settings.reset}
        </Button>
        {dirty ? <span className="text-sm text-ds-text-muted">{IMPORT_COPY.settings.unsaved}</span> : null}
      </div>
    </form>
  );
}
