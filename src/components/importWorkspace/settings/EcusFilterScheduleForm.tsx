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
import { saveFilterSchedule, toDraft, validateFilterSchedule } from './filterScheduleUtils';
import type { FilterScheduleDraft } from './filterScheduleUtils';
import { useSettingsForm } from './useSettingsForm';

const COPY = IMPORT_COPY.settings.filters;

export interface EcusFilterScheduleFormProps {
  api: Pick<ImportWorkspaceApi, 'readEcusConfig' | 'saveEcusConfig'>;
  /** Cho `ImportSettingsTab` chặn rời mục khi có thay đổi chưa lưu. */
  onDirtyChange?: (dirty: boolean) => void;
}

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
            className="h-9 w-full rounded-md border border-ds-border-subtle bg-ds-surface-card px-3 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring"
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
        <legend className="text-sm font-medium text-ds-text-primary">{COPY.autoWorkDays}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1">
          {DAY_NAMES.map((d, i) => {
            const day = i + 1;
            return (
              <label key={day} className="flex cursor-pointer items-center gap-1.5 text-sm text-ds-text-primary">
                <input
                  type="checkbox"
                  aria-label={d.full}
                  checked={draft.workDays.includes(day)}
                  onChange={() => toggleDay(day)}
                  className="size-4 accent-ds-accent-strong"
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
