/**
 * QĐ-1 A: gộp tờ khai lệch nhánh khi nhập. Khi không có bản ghi đúng khóa `${so_tk}_${nhanh}`,
 * hàng nhập được gộp vào bản ghi cùng Số 11 nếu một trong hai bên có nhánh rỗng và chỉ có
 * đúng 1 ứng viên như vậy (ECUS không có cột nhánh, file Excel có thể có).
 */
type AliasRow = { key: string; so_tk?: unknown; nhanh?: unknown };

/** Trường định danh lấy từ ứng viên để `mergeDeclarationRows` gộp như hàng cùng khóa. */
const BINDING_FIELDS = ['key', 'id', 'declaration_id', 'nhanh', 'branch', 'branch_code'] as const;

const branchOf = (row: { nhanh?: unknown }): string => String(row.nhanh ?? '').trim();

/** Ứng viên lệch nhánh duy nhất, hoặc `null` khi không có hoặc có từ 2 ứng viên trở lên. */
export function findBranchAliasCandidate<T extends AliasRow>(
  mapped: { key: string; so_tk: string; nhanh: string },
  rows: Iterable<T>,
): T | null {
  const mappedBranch = branchOf(mapped);
  let found: T | null = null;
  for (const row of rows) {
    if (row.key === mapped.key || String(row.so_tk ?? '') !== mapped.so_tk) continue;
    if (branchOf(row) !== '' && mappedBranch !== '') continue;
    if (found) return null;
    found = row;
  }
  return found;
}

/** Bản sao `mapped` mang định danh và nhánh của ứng viên; trường ứng viên không có thì bỏ khỏi bản sao. */
export function rebindToCandidate<T extends Record<string, unknown>>(mapped: T, candidate: Record<string, unknown>): T {
  const next: Record<string, unknown> = { ...mapped };
  for (const field of BINDING_FIELDS) {
    if (candidate[field] === undefined) delete next[field];
    else next[field] = candidate[field];
  }
  return next as T;
}

/** Số 11 duy nhất từ các khóa `${so_tk}_${nhanh}` (`so_tk` chỉ gồm chữ số nên `_` đầu tiên là dấu tách). */
export function soTksFromKeys(keys: Iterable<string>): string[] {
  const result = new Set<string>();
  for (const key of keys) {
    const separator = key.indexOf('_');
    if (separator > 0) result.add(key.slice(0, separator));
  }
  return [...result];
}
