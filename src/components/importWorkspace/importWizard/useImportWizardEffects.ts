import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch } from 'react';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { toFileImportPayloadRow } from '../importWorkspaceApi';
import { mapEcusStatusToConnection } from './ecusSourceMapping';
import type { EcusConnectionState } from './ecusSourceMapping';
import { ImportParseError, mapSheetRows, readImportWorkbook } from './excelImportParsing';
import type { ImportWizardEvent, ImportWizardState } from './importWizardMachine';
import {
  isAbortError,
  toImportUiError,
  useImportWizardCommitEffects,
} from './useImportWizardCommitEffects';

/** Side-effect của wizard nhập liệu theo trạng thái (design: Side-effect theo trạng thái). */

export const PREVIEW_ROWS_LIMIT = 2000;

export interface ImportWizardEffectsDeps {
  api: Pick<
    ImportWorkspaceApi,
    'previewFile' | 'previewEcus' | 'commitFile' | 'commitEcus' | 'readJob' | 'readEcusStatus'
  >;
  onCommitted: () => Promise<void>;
  announce: (message: string) => void;
}

export function useImportWizardEffects(
  state: ImportWizardState,
  dispatch: Dispatch<ImportWizardEvent>,
  deps: ImportWizardEffectsDeps,
): { connection: EcusConnectionState; handleFileChosen: (file: File) => Promise<void> } {
  const stateRef = useRef(state);
  stateRef.current = state;
  const depsRef = useRef(deps);
  depsRef.current = deps;
  const pendingFileRef = useRef<File | null>(null);
  const [connection, setConnection] = useState<EcusConnectionState>({ state: 'loading' });

  useImportWizardCommitEffects(state, dispatch, stateRef, deps);

  const handleFileChosen = useCallback(async (file: File) => {
    pendingFileRef.current = file;
    dispatch({ type: 'FILE_PARSE_STARTED' });
  }, [dispatch]);

  // parsing: đọc file Excel
  useEffect(() => {
    if (state.status !== 'parsing') return undefined;
    const { requestId } = stateRef.current;
    const file = pendingFileRef.current;
    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      try {
        if (!file) throw new Error('missing_file');
        const { sheetRows, ...workbook } = await readImportWorkbook(file);
        if (signal.aborted) return;
        const rows = mapSheetRows(sheetRows, { autoAssignStaff: false });
        if (signal.aborted) return;
        pendingFileRef.current = null;
        dispatch({ type: 'FILE_PARSED', requestId, workbook: { ...workbook, sheetRows }, rows });
      } catch (error) {
        if (signal.aborted) return;
        pendingFileRef.current = null;
        const uiError = error instanceof ImportParseError
          ? error.uiError
          : { stage: 'parse' as const, code: 'file_read', message: IMPORT_COPY.errors.fileRead };
        dispatch({ type: 'FILE_REJECTED', requestId, error: uiError });
      }
    })();
    return () => controller.abort();
  }, [state.status, state.requestId, dispatch]);

  // validating: gọi dry-run
  useEffect(() => {
    if (state.status !== 'validating') return undefined;
    const s = stateRef.current;
    const { requestId } = s;
    const controller = new AbortController();
    const { signal } = controller;
    const { api } = depsRef.current;

    const fail = (error: unknown) => {
      if (signal.aborted || isAbortError(error)) return;
      dispatch({ type: 'PREVIEW_FAILED', requestId, error: toImportUiError(error, 'preview') });
    };

    if (s.source === 'file' && s.file) {
      let rows = s.file.rows;
      const remapped = s.revalidateTarget === 'confirm';
      try {
        if (remapped) rows = mapSheetRows(s.file.sheetRows, { autoAssignStaff: false });
      } catch (error) {
        fail(error);
        return () => controller.abort();
      }
      api
        .previewFile({
          rows: rows.map(toFileImportPayloadRow),
          fileName: s.file.fileName,
          rowsLimit: PREVIEW_ROWS_LIMIT,
          autoAssignStaff: s.options.autoAssignStaff,
        }, signal)
        .then((preview) => {
          if (!signal.aborted) dispatch({ type: 'PREVIEW_SUCCEEDED', requestId, preview, rows: remapped ? rows : undefined });
        }, fail);
    } else if (s.source === 'ecus') {
      api
        .previewEcus(
          { from: s.ecus.from, to: s.ecus.to, includeTaxCodes: s.ecus.includeTaxCodes, rowsLimit: PREVIEW_ROWS_LIMIT },
          signal,
        )
        .then((preview) => {
          if (!signal.aborted) dispatch({ type: 'PREVIEW_SUCCEEDED', requestId, preview });
        }, fail);
    }
    return () => controller.abort();
  }, [state.status, state.requestId, dispatch]);

  // Trạng thái kết nối ECUS + MST mặc định từ cấu hình (một lần khi chọn nguồn ECUS).
  const wantsEcus = state.source === 'ecus';
  const loadedRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    if (!wantsEcus || loadedRef.current) return;
    loadedRef.current = true;
    depsRef.current.api.readEcusStatus().then(
      (status) => {
        if (!mountedRef.current) return;
        setConnection(mapEcusStatusToConnection(status));
        const codes = status.config?.includeTaxCodes;
        if (Array.isArray(codes)) dispatch({ type: 'ECUS_DEFAULTS_LOADED', includeTaxCodes: codes });
      },
      (error: unknown) => {
        if (!mountedRef.current) return;
        setConnection({ state: 'error', message: toImportUiError(error, 'preview').message });
      },
    );
  }, [wantsEcus, dispatch]);

  return { connection, handleFileChosen };
}
