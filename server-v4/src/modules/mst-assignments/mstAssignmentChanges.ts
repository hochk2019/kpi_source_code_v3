import { stripDiacritics } from '../../legacy/legacy-normalizers.js';
import type { MstChange, MstRow, MstRowKey } from './mstAssignmentSchemas.js';
import { periodsOverlap } from './mstPeriodRules.js';

// Luật ghi lô thay đổi gán MST dưới dạng hàm thuần (design C.1, C.4): không gọi DB.

export class MstAssignmentsHttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'MstAssignmentsHttpError';
  }
}

export const MST_STATUS_ASSIGNED = 'Đã gán nhân viên';
export const MST_STATUS_PENDING = 'Chưa gán nhân viên';

/** Dòng đang lưu, theo đúng phép chiếu của bộ đọc, kèm mã dòng. */
export type StoredMstRow = MstRow & { id: string };
/** Nhân viên Tổ đội đang hoạt động, theo thứ tự tổ rồi thứ tự thành viên. */
export type ActiveMember = { id: string; team_id: string; team_name: string; full_name: string };

export type MstChangePlan = {
  inserts: Array<{ row: MstRow }>;
  updates: Array<{ id: string; before: MstRow; row: MstRow }>;
  deletes: Array<{ id: string; before: MstRow }>;
};

export type MstHistoryEvent = {
  assignmentId: string;
  taxCode: string;
  eventType: 'create' | 'update' | 'delete';
  payload: { field: string; from: string; to: string; rowKey: string; mst: string };
  actor: string;
  occurredAt: string;
};

const ROW_FIELDS = ['mst', 'company', 'person_import', 'person_export', 'team', 'effective_from', 'effective_to', 'status'] as const;
// Trường ghi lịch sử, giống `diffMSTRows` phía giao diện (tên công ty, tổ, trạng thái không theo dõi).
const TRACKED_FIELDS = ['person_import', 'person_export', 'effective_from', 'effective_to'] as const;

const text = (value: unknown) => `${value ?? ''}`.trim();

export function normalizePersonName(name: unknown): string {
  return stripDiacritics(text(name)).toLowerCase().replace(/\s+/g, ' ').trim();
}

export function makeRowKey(row: MstRowKey): string {
  return `${row.mst}__${row.effective_from}__${row.effective_to}`;
}

const displayDate = (value: string) => (value ? value.split('-').reverse().join('/') : 'không giới hạn');
const rowDetails = (index: number, row: MstRowKey) => ({ index, mst: row.mst, effective_from: row.effective_from, effective_to: row.effective_to });

// Khoảng ngày trong câu báo chồng giai đoạn (design 4.1): dd/mm/yyyy, đầu rỗng là "từ đầu", cuối rỗng là "nay".
const displayBoundary = (value: string, emptyText: string) => (value ? value.split('-').reverse().join('/') : emptyText);
const displayRange = (row: MstRowKey) => `${displayBoundary(row.effective_from, 'từ đầu')}–${displayBoundary(row.effective_to, 'nay')}`;

const conflictError = (index: number, row: MstRowKey) =>
  new MstAssignmentsHttpError(
    409,
    'mst_row_conflict',
    `MST ${row.mst} với ngày áp dụng ${displayDate(row.effective_from)}–${displayDate(row.effective_to)} trùng với dòng khác.`,
    rowDetails(index, row),
  );

/** Kiểm từng thay đổi trước khi đọc DB: ngày kết thúc không trước ngày bắt đầu; không có hai thay đổi cùng khóa đích. */
export function validateChanges(changes: readonly MstChange[]): void {
  const targets = new Set<string>();
  changes.forEach((change, index) => {
    if (change.op === 'delete') return;
    const { row } = change;
    if (row.effective_to && row.effective_from && row.effective_to < row.effective_from) {
      throw new MstAssignmentsHttpError(
        400,
        'invalid_request',
        `Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu (MST ${row.mst}).`,
        rowDetails(index, row),
      );
    }
    const key = makeRowKey(row);
    if (targets.has(key)) throw conflictError(index, row);
    targets.add(key);
  });
}

const sameRow = (a: MstRow, b: MstRow) => ROW_FIELDS.every((field) => text(a[field]) === text(b[field]));
const stripId = ({ id: _id, ...row }: StoredMstRow): MstRow => row;

/**
 * Đối chiếu lô thay đổi với các dòng đang lưu và trả việc cần ghi. Dòng không còn → 404; dòng đã bị người khác
 * sửa (khác `expected`) → 409 `mst_row_stale`; trùng khóa với dòng khác → 409 `mst_row_conflict`.
 */
export function planChanges(currentRows: readonly StoredMstRow[], changes: readonly MstChange[]): MstChangePlan {
  const byKey = new Map(currentRows.map((row) => [makeRowKey(row), row]));
  const plan: MstChangePlan = { inserts: [], updates: [], deletes: [] };

  // Xóa và sửa trước: giải phóng khóa cũ để thay đổi sau trong cùng lô dùng lại được.
  changes.forEach((change, index) => {
    if (change.op === 'create') return;
    const stored = byKey.get(makeRowKey(change.key));
    if (!stored) {
      throw new MstAssignmentsHttpError(
        404,
        'mst_row_not_found',
        `Không tìm thấy bản ghi gốc của MST ${change.key.mst} (${displayDate(change.key.effective_from)}–${displayDate(change.key.effective_to)}). Hãy tải lại trang trước khi cập nhật.`,
        rowDetails(index, change.key),
      );
    }
    if (!sameRow(stripId(stored), change.expected)) {
      throw new MstAssignmentsHttpError(
        409,
        'mst_row_stale',
        `Dòng MST ${change.key.mst} đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại.`,
        rowDetails(index, change.key),
      );
    }
    byKey.delete(makeRowKey(change.key));
    if (change.op === 'delete') plan.deletes.push({ id: stored.id, before: stripId(stored) });
    else plan.updates.push({ id: stored.id, before: stripId(stored), row: change.row });
  });

  // Khóa đích (dòng mới, dòng sửa) không được trùng dòng còn lại.
  changes.forEach((change, index) => {
    if (change.op === 'delete') return;
    if (byKey.has(makeRowKey(change.row))) throw conflictError(index, change.row);
    if (change.op === 'create') plan.inserts.push({ row: change.row });
  });

  // Chồng ngày (design 4.1, R4.1): tập kết quả = dòng lưu không bị xóa/sửa + dòng mới của bản sửa + dòng tạo.
  // Chỉ dòng "bị chạm" (tạo mới, hoặc sửa đổi khóa ngày) bị kiểm: sửa chỉ người phụ trách của giai đoạn
  // đang chồng sẵn trong kho vẫn được lưu (R4.4), nhưng dời ngày mà vẫn chồng thì bị từ chối.
  const resultRows: MstRow[] = [
    ...[...byKey.values()].map(stripId),
    ...plan.updates.map((entry) => entry.row),
    ...plan.inserts.map((entry) => entry.row),
  ];
  changes.forEach((change, index) => {
    if (change.op === 'delete') return;
    if (change.op === 'update' && makeRowKey(change.key) === makeRowKey(change.row)) return;
    const other = resultRows.find(
      (candidate) => candidate !== change.row && candidate.mst === change.row.mst && periodsOverlap(change.row, candidate),
    );
    if (other) {
      throw new MstAssignmentsHttpError(
        409,
        'mst_period_overlap',
        `MST ${change.row.mst}: giai đoạn ${displayRange(change.row)} chồng ngày với giai đoạn ${displayRange(other)}. Sửa ngày hoặc kết thúc giai đoạn kia trước.`,
        rowDetails(index, change.row),
      );
    }
  });
  return plan;
}

/** Khớp tên đã nhập với nhân viên Tổ đội (người đứng trước thắng) và tên tổ; không khớp thì khóa ngoại là null. */
export function resolveMembers(
  row: MstRow,
  activeMembers: readonly ActiveMember[],
): { import_member_id: string | null; export_member_id: string | null; team_id: string | null } {
  const findMember = (name: string) => {
    const key = normalizePersonName(name);
    return key ? (activeMembers.find((member) => normalizePersonName(member.full_name) === key) ?? null) : null;
  };
  const teamKey = normalizePersonName(row.team);
  const team = teamKey ? activeMembers.find((member) => normalizePersonName(member.team_name) === teamKey) : undefined;
  return {
    import_member_id: findMember(row.person_import)?.id ?? null,
    export_member_id: findMember(row.person_export)?.id ?? null,
    team_id: team?.team_id ?? null,
  };
}

/** Trạng thái đã nhập giữ nguyên; rỗng thì tự đặt theo việc đã có đủ người phụ trách nhập và xuất hay chưa. */
export function defaultStatus(row: MstRow): string {
  if (text(row.status)) return text(row.status);
  return text(row.person_import) && text(row.person_export) ? MST_STATUS_ASSIGNED : MST_STATUS_PENDING;
}

/** Sự kiện lịch sử, tính đúng như `diffMSTRows` phía giao diện (so theo khóa dòng). */
export function buildHistoryEvents(plan: MstChangePlan, actor: string, now: string): MstHistoryEvent[] {
  const events: MstHistoryEvent[] = [];
  const push = (assignmentId: string, row: MstRow, eventType: MstHistoryEvent['eventType'], field: string, from: string, to: string) =>
    events.push({ assignmentId, taxCode: row.mst, eventType, payload: { field, from, to, rowKey: makeRowKey(row), mst: row.mst }, actor, occurredAt: now });
  const created = (assignmentId: string, row: MstRow) => {
    for (const field of TRACKED_FIELDS) if (text(row[field])) push(assignmentId, row, 'create', field, '', text(row[field]));
  };
  const removed = (assignmentId: string, row: MstRow) => {
    for (const field of TRACKED_FIELDS) if (text(row[field])) push(assignmentId, row, 'delete', field, text(row[field]), '');
  };

  for (const { row } of plan.inserts) created('', row);
  for (const { id, before, row } of plan.updates) {
    if (makeRowKey(before) !== makeRowKey(row)) {
      removed(id, before);
      created(id, row);
      continue;
    }
    for (const field of TRACKED_FIELDS) {
      if (text(before[field]) !== text(row[field])) push(id, row, 'update', field, text(before[field]), text(row[field]));
    }
  }
  for (const { id, before } of plan.deletes) removed(id, before);
  return events;
}
