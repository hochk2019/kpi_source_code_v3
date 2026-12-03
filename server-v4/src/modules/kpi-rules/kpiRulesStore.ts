import type { AuthPermissionMap } from '../auth/authTypes.js';
import type { KpiRuleCollection } from './kpiRuleDefaults.js';
import type { RuleTimelineEntry } from '../../../../packages/domain/src/ruleTimeline.js';

export type { RuleTimelineEntry } from '../../../../packages/domain/src/ruleTimeline.js';

export type KpiRulesActor = {
  username: string;
  role: string;
  name: string;
  permissions: AuthPermissionMap;
  memberId: string | null;
  memberName: string | null;
  teamId: string | null;
  teamName: string | null;
};

// Bộ quy tắc lưu nguyên văn như giao diện gửi (KT-03): chỉ `id`, `name`, `version` có kiểu cố định.
export type StoredRuleSet = Record<string, unknown> & { id: string; name: string; version?: number };
export type StoredRuleCollection = { version: 2; activeId: string; sets: StoredRuleSet[]; timeline?: RuleTimelineEntry[] };
export type RuleHistoryAction = 'save' | 'import' | 'restore' | 'restore_collection';
export type RuleHistoryEntry = {
  id: string;
  ruleId: string;
  version: number;
  name: string;
  action: RuleHistoryAction;
  actor: string;
  savedAt: string;
  rules: StoredRuleSet;
};

/** Các thao tác ghi trong một giao dịch; mỗi thao tác là một câu lệnh, lỗi giữa chừng thì hoàn tác toàn bộ. */
export interface KpiRulesUnitOfWork {
  /** Tập đang lưu lúc bắt đầu giao dịch (đã chèn bộ mặc định nếu bảng rỗng). */
  readonly collection: StoredRuleCollection;
  insertRuleSet(ruleSet: StoredRuleSet): Promise<void>;
  updateRuleSet(ruleSet: StoredRuleSet): Promise<void>;
  deleteRuleSet(ruleId: string): Promise<void>;
  setActive(ruleId: string): Promise<void>;
  replaceAll(collection: StoredRuleCollection): Promise<void>;
  appendHistory(entry: Omit<RuleHistoryEntry, 'id' | 'savedAt'>): Promise<void>;
  /** Lịch áp dụng đang hiệu lực (chưa bị thay), đã chuẩn hoá; chế độ dự phòng trả []. */
  readTimeline(): Promise<RuleTimelineEntry[]>;
  /** Đóng các mốc bị thay rồi chèn mốc mới, trong cùng giao dịch; chế độ dự phòng không làm gì. */
  appendTimelineEntry(entry: Omit<RuleTimelineEntry, 'id' | 'savedAt'>, supersededIds: string[]): Promise<void>;
  /** Đọc lại tập sau khi áp thay đổi, trong cùng giao dịch. */
  readCollection(): Promise<StoredRuleCollection>;
}

export interface KpiRulesStore {
  writeRuleCollection(collection: KpiRuleCollection): Promise<KpiRuleCollection>;
  runInTransaction<T>(work: (uow: KpiRulesUnitOfWork) => Promise<T>): Promise<T>;
  /** Không có ở chế độ SQLite dự phòng: route lịch sử trả 501. */
  listHistory?(query: { limit: number; ruleId?: string }): Promise<RuleHistoryEntry[]>;
}

export function cloneKpiRuleCollection(collection: KpiRuleCollection): KpiRuleCollection {
  return JSON.parse(JSON.stringify(collection)) as KpiRuleCollection;
}
