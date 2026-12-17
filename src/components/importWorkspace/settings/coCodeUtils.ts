import type { CoCodeCatalog, CoCodeConfig } from '../importWorkspaceTypes';

export type CoCodeMode = 'blacklist' | 'whitelist';

export interface CoCodeTableRow {
  code: string;
  lineCount: number | null;
  declarationCount: number | null;
  inCatalog: boolean;
}

/** Chế độ cấu hình: có whitelist => chỉ định, không có whitelist => loại trừ (design §4 / T8). */
export function resolveCoCodeMode(config: Pick<CoCodeConfig, 'whitelist'>): CoCodeMode {
  return config.whitelist.length > 0 ? 'whitelist' : 'blacklist';
}

/** Trạng thái công tắc "Tính là C/O" của một mã theo chế độ hiện hành. */
export function isCoCodeEnabled(
  code: string,
  mode: CoCodeMode,
  draft: Pick<CoCodeConfig, 'whitelist' | 'blacklist'>,
): boolean {
  if (mode === 'whitelist') return draft.whitelist.includes(code);
  return code.startsWith('B') && !draft.blacklist.includes(code);
}

/** Ở chế độ loại trừ, chỉ mã bắt đầu bằng B mới bật/tắt được. */
export function isCoCodeToggleDisabled(code: string, mode: CoCodeMode): boolean {
  return mode === 'blacklist' && !code.startsWith('B');
}

/** Cập nhật nháp khi gạt công tắc một mã, giữ đúng chế độ hiện tại. */
export function toggleCoCodeDraft(
  draft: CoCodeConfig,
  code: string,
  enabled: boolean,
  mode: CoCodeMode,
): CoCodeConfig {
  if (mode === 'whitelist') {
    const next = new Set(draft.whitelist);
    if (enabled) next.add(code);
    else next.delete(code);
    return { ...draft, whitelist: [...next].sort() };
  }
  if (!code.startsWith('B')) return draft;
  const next = new Set(draft.blacklist);
  if (enabled) next.delete(code);
  else next.add(code);
  return { ...draft, whitelist: [], blacklist: [...next].sort() };
}

/** Payload gửi lên `PUT /co-codes` theo design §6.2 mục 6. */
export function buildCoCodeSavePayload(
  draft: Pick<CoCodeConfig, 'whitelist' | 'blacklist'>,
  mode: CoCodeMode,
  savedBlacklist: readonly string[],
): Pick<CoCodeConfig, 'whitelist' | 'blacklist'> {
  if (mode === 'whitelist') {
    return { whitelist: [...draft.whitelist].sort(), blacklist: [...savedBlacklist] };
  }
  return {
    whitelist: [],
    blacklist: [...draft.blacklist].filter((code) => code.startsWith('B')).sort(),
  };
}

/** Danh sách hàng hiển thị: các mã trong catalog cộng các mã đã lưu chưa xuất hiện trong catalog. */
export function buildCoCodeRows(
  catalog: CoCodeCatalog | null,
  savedConfig: Pick<CoCodeConfig, 'whitelist' | 'blacklist'>,
  mode: CoCodeMode,
): CoCodeTableRow[] {
  const rows: CoCodeTableRow[] = [];
  const seen = new Set<string>();
  if (catalog) {
    for (const item of catalog.codes) {
      if (seen.has(item.code)) continue;
      seen.add(item.code);
      rows.push({
        code: item.code,
        lineCount: item.lineCount,
        declarationCount: item.declarationCount,
        inCatalog: true,
      });
    }
  }
  const extraCodes = mode === 'whitelist' ? savedConfig.whitelist : savedConfig.blacklist;
  for (const code of extraCodes) {
    if (seen.has(code)) continue;
    seen.add(code);
    rows.push({ code, lineCount: null, declarationCount: null, inCatalog: false });
  }
  return rows;
}

/** Tổng số dòng hàng đang tính C/O trong catalog theo nháp hiện tại. */
export function computeEnabledLineCount(
  catalog: CoCodeCatalog | null,
  mode: CoCodeMode,
  draft: Pick<CoCodeConfig, 'whitelist' | 'blacklist'>,
): number {
  if (!catalog) return 0;
  let total = 0;
  for (const item of catalog.codes) {
    if (isCoCodeEnabled(item.code, mode, draft)) {
      total += item.lineCount;
    }
  }
  return total;
}
