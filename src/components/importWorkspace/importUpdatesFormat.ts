import { IMPORT_COPY } from './importWorkspaceCopy';
import type { ImportUpdateReason } from './importWorkspaceTypes';

/** Giá trị trước/sau → chuỗi hiển thị; rỗng → "(trống)". */
export function formatUpdateValue(value: unknown): string {
  const { updates } = IMPORT_COPY;
  if (value === null || value === undefined) return updates.blank;
  if (typeof value === 'boolean') return value ? updates.yes : updates.no;
  if (Array.isArray(value)) {
    const items = value.map((item) => formatUpdateValue(item)).filter((item) => item !== updates.blank);
    return items.length > 0 ? items.join(', ') : updates.blank;
  }
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value).trim();
  return text ? text : updates.blank;
}

export function reasonLabel(reason: ImportUpdateReason, source: 'file' | 'ecus'): string {
  const { updates } = IMPORT_COPY;
  if (reason === 'source_changed' && source === 'file') return updates.reasonFileSourceChanged;
  return updates.reason[reason] ?? updates.reason.source_changed;
}
