import { KpiRulesHttpError } from './kpiRulesService.js';
import type { StoredRuleCollection, StoredRuleSet } from './kpiRulesStore.js';

// Luật ghi bộ quy tắc KPI dưới dạng hàm thuần: nhận tập đang lưu, trả việc cần làm hoặc ném lỗi.
// Nội dung bộ quy tắc giữ nguyên văn; chỉ `version` và `updatedAt` do máy chủ đặt (KT-03, KT-04).

const findSet = (collection: StoredRuleCollection, ruleId: string) => collection.sets.find((entry) => entry.id === ruleId);

function requireSet(collection: StoredRuleCollection, ruleId: string): StoredRuleSet {
  const stored = findSet(collection, ruleId);
  if (!stored) {
    throw new KpiRulesHttpError(404, 'not_found', 'Không tìm thấy bộ quy tắc KPI.');
  }
  return stored;
}

function assertExpectedVersion(stored: StoredRuleSet, expectedVersion: number | undefined): void {
  if (expectedVersion !== undefined && expectedVersion !== (stored.version ?? 0)) {
    throw new KpiRulesHttpError(
      409,
      'version_conflict',
      `Bộ quy tắc "${stored.name}" đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.`,
    );
  }
}

/** Thêm bộ mới: bản sao kế thừa số phiên bản của bộ gốc rồi +1. */
export function planCreate(collection: StoredRuleCollection, ruleSet: StoredRuleSet, now: string): { ruleSet: StoredRuleSet } {
  if (findSet(collection, ruleSet.id)) {
    throw new KpiRulesHttpError(409, 'rule_set_exists', 'Mã bộ quy tắc đã tồn tại. Vui lòng tải lại trang.');
  }
  return { ruleSet: { ...ruleSet, version: (ruleSet.version ?? 0) + 1, updatedAt: now } };
}

/** Lưu, import JSON vào bộ hiện tại, khôi phục phiên bản: phiên bản = phiên bản đang lưu + 1. */
export function planSave(
  collection: StoredRuleCollection,
  ruleId: string,
  body: { ruleSet: StoredRuleSet; expectedVersion?: number },
  now: string,
): { ruleSet: StoredRuleSet; stored: StoredRuleSet } {
  if (body.ruleSet.id !== ruleId) {
    throw new KpiRulesHttpError(400, 'invalid_request', 'Mã bộ quy tắc không khớp đường dẫn.');
  }
  const stored = requireSet(collection, ruleId);
  assertExpectedVersion(stored, body.expectedVersion);
  return { ruleSet: { ...body.ruleSet, version: (stored.version ?? 0) + 1, updatedAt: now }, stored };
}

/** Xóa: không xóa bộ cuối cùng; xóa bộ mặc định thì bộ đầu tiên còn lại thành mặc định. */
export function planDelete(
  collection: StoredRuleCollection,
  ruleId: string,
  expectedVersion?: number,
): void {
  const stored = requireSet(collection, ruleId);
  if (collection.sets.length <= 1) {
    throw new KpiRulesHttpError(409, 'last_rule_set', 'Không thể xóa bộ quy tắc cuối cùng.');
  }
  // spec kpi-date-effective-scoring T9: xóa bộ đang áp dụng sẽ lặng lẽ đổi quy tắc theo ngày,
  // nên chặn — người dùng phải đặt bộ khác làm mặc định (có chọn ngày áp dụng) trước.
  if (collection.activeId === ruleId) {
    throw new KpiRulesHttpError(409, 'active_rule_set', 'Hãy đặt bộ khác làm mặc định trước khi xóa bộ đang áp dụng.');
  }
  assertExpectedVersion(stored, expectedVersion);
}

/** Khôi phục toàn bộ từ file sao lưu: giữ phiên bản theo file; bộ mặc định không có trong file thì dùng bộ đầu tiên. */
export function planRestore(input: { activeId: string; sets: StoredRuleSet[] }): StoredRuleCollection {
  const seen = new Set<string>();
  for (const entry of input.sets) {
    if (seen.has(entry.id)) {
      throw new KpiRulesHttpError(400, 'duplicate_rule_id', `File sao lưu có hai bộ quy tắc trùng mã "${entry.id}".`);
    }
    seen.add(entry.id);
  }
  const activeId = seen.has(input.activeId) ? input.activeId : (input.sets[0]?.id ?? '');
  return { version: 2, activeId, sets: input.sets.map((entry) => ({ ...entry })) };
}