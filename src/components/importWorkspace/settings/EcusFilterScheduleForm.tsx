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
import type { EcusScheduleMode, EcusSyncConfig } from '../importWorkspaceTypes';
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
  mode: EcusScheduleMode;
  value: string;
  time: string;
  cron: string;
  rangeDays: string;
  preferMonthFirst: boolean;
  /** Mô tả lịch chữ do server trả (`scheduleDescription`), chỉ đọc. */
  description: string;
}

const MODES: Array<{ value: EcusScheduleMode; label: string }> = [
  { value: 'minutes', label: COPY.modeMinutes },
  { value: 'hours', label: COPY.modeHours },
  { value: 'daily', label: COPY.modeDaily },
  { value: 'custom', label: COPY.modeCustom },
];

export function toDraft(c: EcusSyncConfig): FilterScheduleDraft {
  const p = c.schedulePreset;
  return {
    includeText: formatMstList(c.includeTaxCodes ?? []),
    excludeText: formatMstList(c.excludeTaxCodes ?? []),
    enabled: c.enabled === true,
    mode: p.mode,
    value: String(p.value ?? ''),
    time: p.time ?? '',
    cron: c.schedule ?? p.cron ?? '',
    rangeDays: String(c.rangeDays ?? ''),
    preferMonthFirst: c.preferMonthFirst === true,
    description: typeof c.scheduleDescription === 'string' ? c.scheduleDescription : '',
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
  if (d.mode === 'minutes' && !integerIn(d.value, 5, 59)) errors['ecus-schedule-value'] = `${COPY.value}: 5–59.`;
  if (d.mode === 'hours' && !integerIn(d.value, 1, 23)) errors['ecus-schedule-value'] = `${COPY.value}: 1–23.`;
  if (d.mode === 'daily' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)) errors['ecus-schedule-time'] = `${COPY.time}: HH:mm.`;
  if (d.mode === 'custom' && d.cron.trim().split(/\s+/).filter(Boolean).length !== 5) {
    errors['ecus-schedule-cron'] = `${COPY.cron}: 5 trường. ${COPY.cronHint}`;
  }
  if (!integerIn(d.rangeDays, 1, 31)) errors['ecus-range-days'] = `${COPY.rangeDays}: 1–31.`;
  return errors;
}

/** Không gửi `connection`; luôn `preservePassword: true` để không mất mật khẩu đã lưu. */
export function saveFilterSchedule(api: EcusFilterScheduleFormProps['api'], d: FilterScheduleDraft): Promise<EcusSyncConfig> {
  const cron = d.cron.trim().split(/\s+/).join(' ');
  const config: Partial<EcusSyncConfig> = {
    enabled: d.enabled,
    includeTaxCodes: parseMstList(d.includeText).values,
    excludeTaxCodes: parseMstList(d.excludeText).values,
    rangeDays: Number(d.rangeDays),
    preferMonthFirst: d.preferMonthFirst,
    schedulePreset: { mode: d.mode, value: d.mode === 'daily' ? 1 : Number(d.value), time: d.time, cron },
    ...(d.mode === 'custom' ? { schedule: cron } : {}),
  };
  return api.saveEcusConfig(config, true);
}

export function EcusFilterScheduleForm({ api, onDirtyChange }: EcusFilterScheduleFormProps) {
  const form = useSettingsForm<FilterScheduleDraft>(
    () => api.readEcusConfig().then(toDraft),
    (draft) => saveFilterSchedule(api, draft).then(toDraft),
  );
  const { draft, initial, dirty, loading, saving, error, fieldErrors, setFieldErrors, setDraft, submit, reset } = form;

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

  const scheduleUnchanged =
    !!initial &&
    initial.mode === draft.mode &&
    initial.value === draft.value &&
    initial.time === draft.time &&
    initial.cron === draft.cron;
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
        {field('ecus-schedule-mode', COPY.scheduleMode, (a) => (
          <select
            {...a}
            value={draft.mode}
            onChange={(e) => patch({ mode: e.target.value as EcusScheduleMode })}
            className="h-9 w-full rounded-md border border-ds-border bg-ds-surface px-3 text-sm text-ds-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-focus"
          >
            {MODES.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        ))}
        {draft.mode === 'minutes' || draft.mode === 'hours'
          ? field('ecus-schedule-value', COPY.value, (a) => (
              <Input {...a} type="number" inputMode="numeric" value={draft.value} onChange={(e) => patch({ value: e.target.value })} />
            ))
          : null}
        {draft.mode === 'daily'
          ? field('ecus-schedule-time', COPY.time, (a) => (
              <Input {...a} type="time" value={draft.time} onChange={(e) => patch({ time: e.target.value })} />
            ))
          : null}
        {draft.mode === 'custom'
          ? field('ecus-schedule-cron', COPY.cron, (a) => (
              <Input {...a} value={draft.cron} onChange={(e) => patch({ cron: e.target.value })} />
            ), COPY.cronHint)
          : null}
        {field('ecus-range-days', COPY.rangeDays, (a) => (
          <Input {...a} type="number" inputMode="numeric" value={draft.rangeDays} onChange={(e) => patch({ rangeDays: e.target.value })} />
        ))}
      </div>
      {scheduleUnchanged && draft.description ? (
        <p data-testid="ecus-schedule-description" className="text-sm text-ds-text-muted">
          <code>{draft.cron}</code> · {draft.description}
        </p>
      ) : null}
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
