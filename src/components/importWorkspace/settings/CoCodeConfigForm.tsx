import { useEffect, useId, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ImportErrorSummary } from '../ImportErrorSummary';
import { createImportWorkspaceApi } from '../importWorkspaceApi';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { CoCodeConfig } from '../importWorkspaceTypes';
import { useSettingsForm } from './useSettingsForm';

const COPY = IMPORT_COPY.settings;

/** Mỗi dòng một mã: trim, bỏ dòng trống, upper-case, bỏ trùng (giữ thứ tự xuất hiện). */
export function normalizeCoCodes(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const code = line.trim().toUpperCase();
    if (code && !out.includes(code)) out.push(code);
  }
  return out;
}

export function findCoCodeConflicts(whitelist: string[], blacklist: string[]): string[] {
  return whitelist.filter((code) => blacklist.includes(code));
}

export interface CoCodeConfigFormProps {
  api?: Pick<ImportWorkspaceApi, 'readCoCodes' | 'saveCoCodes'>;
  onDirtyChange?: (dirty: boolean) => void;
}

export function CoCodeConfigForm({ api, onDirtyChange }: CoCodeConfigFormProps) {
  const uid = useId();
  const resolvedApi = useMemo(() => api ?? createImportWorkspaceApi(), [api]);
  const { draft, setDraft, dirty, loading, saving, error, fieldErrors, setFieldErrors, submit, reset } =
    useSettingsForm<CoCodeConfig>(
      () => resolvedApi.readCoCodes(),
      (value) => resolvedApi.saveCoCodes({ whitelist: value.whitelist, blacklist: value.blacklist }),
    );
  const [wlText, setWlText] = useState<string | null>(null);
  const [blText, setBlText] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  // Đồng bộ ô nhập khi draft đổi từ bên ngoài (tải, lưu, hoàn tác) mà không phá dòng đang gõ.
  useEffect(() => {
    if (!draft) return;
    setWlText((t) => (t !== null && JSON.stringify(normalizeCoCodes(t)) === JSON.stringify(draft.whitelist) ? t : null));
    setBlText((t) => (t !== null && JSON.stringify(normalizeCoCodes(t)) === JSON.stringify(draft.blacklist) ? t : null));
  }, [draft]);

  if (loading) {
    return (
      <p role="status" aria-busy="true" aria-label={COPY.sections.coCodes} className="text-ds-text-muted">
        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
      </p>
    );
  }
  if (!draft) {
    return (
      <ImportErrorSummary
        tone="destructive"
        title={formatCopy(COPY.loadError, { message: error?.message ?? '' })}
        items={[]}
      />
    );
  }

  const conflicts = findCoCodeConflicts(draft.whitelist, draft.blacklist);
  const conflictMessage = conflicts.length > 0 ? formatCopy(COPY.coCodes.conflict, { codes: conflicts.join(', ') }) : '';
  const showConflict = Boolean(conflictMessage) && (submitted || Boolean(fieldErrors['co-blacklist']));
  const blErrId = `${uid}-bl-err`;
  const hintId = `${uid}-hint`;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (conflictMessage) {
      setFieldErrors({ 'co-blacklist': conflictMessage });
      return;
    }
    setFieldErrors({});
    if (await submit()) setSubmitted(false);
  };

  const change = (key: 'whitelist' | 'blacklist', text: string) => {
    if (key === 'whitelist') setWlText(text);
    else setBlText(text);
    setDraft((prev) => ({ ...prev, [key]: normalizeCoCodes(text) }));
  };

  const summaryItems = showConflict ? [{ message: conflictMessage, href: '#co-blacklist' }] : [];

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label={COPY.sections.coCodes}>
      {showConflict || error ? (
        <ImportErrorSummary
          tone="destructive"
          title={showConflict ? conflictMessage : (error?.message ?? '')}
          items={showConflict ? summaryItems : []}
          autoFocus
        />
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="co-whitelist" className="text-sm font-medium">{COPY.coCodes.whitelist}</Label>
          <Textarea
            id="co-whitelist"
            rows={8}
            spellCheck={false}
            autoComplete="off"
            className="font-mono"
            value={wlText ?? draft.whitelist.join('\n')}
            onChange={(e) => change('whitelist', e.target.value)}
            onBlur={() => setWlText(null)}
            aria-invalid={showConflict ? true : undefined}
            aria-describedby={hintId}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="co-blacklist" className="text-sm font-medium">{COPY.coCodes.blacklist}</Label>
          <Textarea
            id="co-blacklist"
            rows={8}
            spellCheck={false}
            autoComplete="off"
            className="font-mono"
            value={blText ?? draft.blacklist.join('\n')}
            onChange={(e) => change('blacklist', e.target.value)}
            onBlur={() => setBlText(null)}
            aria-invalid={showConflict ? true : undefined}
            aria-describedby={showConflict ? `${blErrId} ${hintId}` : hintId}
          />
          {showConflict ? (
            <p id={blErrId} className="text-sm text-ds-destructive">{conflictMessage}</p>
          ) : null}
        </div>
      </div>
      <p id={hintId} className="text-sm text-ds-text-muted">{COPY.coCodes.hint}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" className="h-11 sm:h-9" disabled={!dirty || saving}>
          {saving ? COPY.saving : COPY.save}
        </Button>
        <Button type="button" variant="outline" className="h-11 sm:h-9" disabled={!dirty || saving} onClick={reset}>
          {COPY.reset}
        </Button>
        {dirty ? <span className="text-sm text-ds-text-muted">{COPY.unsaved}</span> : null}
      </div>
    </form>
  );
}

