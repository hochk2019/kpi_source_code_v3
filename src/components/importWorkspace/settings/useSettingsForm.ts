import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '@/shared/toast';
import { ImportApiError } from '../importApiErrors';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import type { ImportUiError } from '../importWizard/importWizardMachine';

/** Hook form cấu hình nguồn: tải, sửa nháp, lưu, hoàn tác (design: settings/ImportSettingsTab). */

// `ImportUiError.stage` chưa có giá trị "settings": tải dùng 'preview', lưu dùng 'commit'.
function toUiError(err: unknown, stage: ImportUiError['stage']): ImportUiError {
  if (err instanceof ImportApiError) {
    return { stage, status: err.status, code: err.code, message: err.message };
  }
  return { stage, code: '', message: IMPORT_COPY.errors.unknown };
}

export function useSettingsForm<T>(load: () => Promise<T>, save: (draft: T) => Promise<T>) {
  const [initial, setInitial] = useState<T | null>(null);
  const [draft, setDraftState] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ImportUiError | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const draftRef = useRef<T | null>(null);
  const savingRef = useRef(false);
  const loadRef = useRef(load);
  const saveRef = useRef(save);
  loadRef.current = load;
  saveRef.current = save;

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadRef
      .current()
      .then((value) => {
        if (!active) return;
        draftRef.current = value;
        setInitial(value);
        setDraftState(value);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(toUiError(err, 'preview'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setDraft = useCallback((updater: (prev: T) => T) => {
    const prev = draftRef.current;
    if (prev === null) return;
    const next = updater(prev);
    draftRef.current = next;
    setDraftState(next);
  }, []);

  const submit = useCallback(async (): Promise<boolean> => {
    const current = draftRef.current;
    if (current === null || savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveRef.current(current);
      draftRef.current = saved;
      setInitial(saved);
      setDraftState(saved);
      setFieldErrors({});
      toast.success(IMPORT_COPY.settings.saved, { prefix: false });
      return true;
    } catch (err) {
      setError(toUiError(err, 'commit'));
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, []);

  const reset = useCallback(() => {
    draftRef.current = initial;
    setDraftState(initial);
    setError(null);
    setFieldErrors({});
  }, [initial]);

  const dirty = JSON.stringify(initial) !== JSON.stringify(draft);

  return { initial, draft, setDraft, dirty, loading, saving, error, fieldErrors, setFieldErrors, submit, reset };
}
