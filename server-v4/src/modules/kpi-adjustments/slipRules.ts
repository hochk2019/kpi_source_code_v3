// Luật ghi phiếu điểm (spec kpi-adjustments-upgrade, design mục 3). Thuần: không store,
// không đồng hồ — caller truyền today. Máy chủ là nơi duy nhất tính điểm, tổ và trạng thái;
// client chỉ gửi ý định (SlipIntent).

import { slipTypeOf } from '../../../../packages/domain/src/slipCatalog.js';
import { roundSlipPoint, slipOptionKeyOf } from '../../../../packages/domain/src/slipPoints.js';
import {
  computeSlipPointsResolved,
  effectiveSlipCatalog,
  findResolvedSlipOption,
} from './slipCatalogBridge.js';
import {
  lastDayOfMonth,
  resolveTeamMember,
  type TeamTimeline,
} from '../../../../packages/domain/src/teamTimeline.js';
import { normalizeName } from '../../../../packages/domain/src/reportingLegacySupport.js';
import { toUsernameKey } from '../auth/authShared.js';
import { KpiAdjustmentsHttpError } from './kpiAdjustmentsHttpError.js';
import type { KpiAdjustmentActor, KpiAdjustmentSettingsDocument } from './kpiAdjustmentsStore.js';
import { resolveCustomerSnapshot, sameServiceSlip, type CustomerSnapshot, type ServiceCustomer } from './serviceCustomers.js';

export function conflictsWithServiceSlip(existing: Record<string, unknown>, next: Record<string, unknown>): boolean {
  if (existing.status === 'rejected' || existing.category !== next.category) return false;
  if (sameServiceSlip(existing, next)) return true;
  const references = Array.isArray(next.references) ? next.references : [];
  return Array.isArray(existing.references) &&
    existing.references.some(ref => references.some(number => sameDeclaration(ref, number)));
}

export function duplicateServiceSlipError() {
  return new KpiAdjustmentsHttpError(409, 'duplicate_service',
    'Đã có phiếu cho công việc này. Kiểm tra số tờ, ngày thực hiện hoặc ghi mã công việc khác vào ghi chú.');
}

export type SlipViewerKind = 'approver' | 'submitter' | 'reader' | 'guest';

export function viewerKindOf(actor: KpiAdjustmentActor | null): SlipViewerKind {
  if (!actor) return 'guest';
  const permissions = (actor as { permissions?: Record<string, unknown> }).permissions ?? {};
  if (permissions.adjustApprove) return 'approver';
  if (permissions.adjustSubmit) return 'submitter';
  return 'reader';
}

export type SlipIntent = {
  customerId?: string;
  beneficiaryTaxCode?: string;
  serviceDate?: string;
  optionKey?: string;
  category?: string;
  licenseCode?: string;
  month?: string;
  staffName?: string;
  quantity?: number;
  grade?: number;
  extraQuantity?: number;
  references?: string[];
  note?: string;
  totalPoints?: number;
};

export type SlipRuleContext = {
  customers?: ServiceCustomer[];
  current?: CustomerSnapshot;
  actor: KpiAdjustmentActor;
  settings: KpiAdjustmentSettingsDocument;
  timeline: TeamTimeline;
  today: string;
  /** Tổng điểm KPI tờ tham chiếu — service tính bất đồng bộ trước khi gọi resolveSlipFields (§11.2). */
  declarationPoints?: number | null;
  catalog?: Record<string, unknown> | null;
};

export type SlipFields = CustomerSnapshot & {
  optionKey: string;
  category: string;
  licenseCode?: string;
  mode?: string;
  month: string;
  staffName: string;
  teamName: string;
  quantity: number;
  unitPoints: number;
  extraQuantity?: number;
  extraUnitPoints?: number;
  declarationPoints?: number | null;
  totalPoints: number;
  references: string[];
  note: string;
};

function fail(statusCode: number, code: string, message: string): never {
  throw new KpiAdjustmentsHttpError(statusCode, code, message);
}

const digits = (value: unknown): string => (value ?? '').toString().replace(/\D+/g, '');
const trimStr = (value: unknown): string => (value ?? '').toString().trim();

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Cùng thứ tự ưu tiên cho kiểm tra, tính điểm và preserveArchivedType khi sửa phiếu. */
export function resolveSlipOptionKey(intent: SlipIntent): string {
  const rawKey = trimStr(intent.optionKey);
  const categoryHint = trimStr(intent.category);
  return rawKey || slipOptionKeyOf(categoryHint, intent.licenseCode) || categoryHint;
}

// Các kiểm tra của design 3.2, đúng thứ tự: lỗi đầu tiên thắng.
export function resolveSlipFields(intent: SlipIntent, ctx: SlipRuleContext): SlipFields {
  const kind = viewerKindOf(ctx.actor);
  if (kind !== 'approver' && kind !== 'submitter') {
    fail(403, 'forbidden', 'Bạn không có quyền thêm hoặc sửa phiếu điểm.');
  }

  const optionKey = resolveSlipOptionKey(intent);
  const catalog = effectiveSlipCatalog(ctx.catalog, ctx.settings as Record<string, unknown>);
  const option = optionKey ? findResolvedSlipOption(optionKey, catalog, ctx.settings as Record<string, unknown>) : null;
  if (!option) fail(400, 'invalid_type', 'Loại phiếu không hợp lệ.');
  const catalogType = slipTypeOf(catalog, optionKey);
  const keepArchived =
    Boolean((intent as { preserveArchivedType?: boolean }).preserveArchivedType) && catalogType?.status === 'archived';
  if (catalogType?.status === 'archived' && !keepArchived) {
    fail(400, 'type_archived', 'Loại phiếu đã ngừng dùng.');
  }

  const month = trimStr(intent.month);
  if (!MONTH_RE.test(month)) fail(400, 'invalid_month', 'Tháng tính điểm phải có dạng yyyy-mm.');
  if (month > ctx.today.slice(0, 7)) {
    fail(400, 'future_month', 'Tháng tính điểm không được sau tháng hiện tại.');
  }

  const customer = resolveCustomerSnapshot(intent, {
    month, today: ctx.today, grade: option.kind === 'grade', customers: ctx.customers, current: ctx.current,
  });
  const assignmentDay = customer.serviceDate ?? lastDayOfMonth(month);
  let staffName = '';
  let teamName = '';
  if (kind === 'submitter') {
    const memberName = trimStr((ctx.actor as { memberName?: string | null }).memberName);
    const self = memberName ? resolveTeamMember(ctx.timeline, memberName, assignmentDay) : { known: false, name: '', team: '' };
    if (!memberName || !self.known) {
      fail(403, 'no_linked_member', 'Tài khoản của bạn chưa gắn với nhân viên nào ở trang Tổ đội. Nhờ quản trị viên gắn tài khoản rồi thử lại.');
    }
    const given = trimStr(intent.staffName);
    if (!given) {
      staffName = self.name;
      teamName = self.team;
    } else {
      const resolved = resolveTeamMember(ctx.timeline, given, assignmentDay);
      if (!resolved.known || normalizeName(resolved.name) !== normalizeName(self.name)) {
        fail(403, 'staff_forbidden', 'Bạn chỉ được đề xuất phiếu cho chính mình.');
      }
      staffName = resolved.name;
      teamName = resolved.team;
    }
  } else {
    const given = trimStr(intent.staffName);
    if (!given) fail(400, 'staff_required', 'Chọn nhân viên được cộng hoặc trừ điểm.');
    const resolved = resolveTeamMember(ctx.timeline, given, assignmentDay);
    if (!resolved.known) {
      fail(400, 'unknown_staff', `Không tìm thấy nhân viên "${given}" ở trang Tổ đội.`);
    }
    staffName = resolved.name;
    teamName = resolved.team;
  }

  const rawRefs = Array.isArray(intent.references) ? intent.references : [];
  const references: string[] = [];
  for (const raw of rawRefs) {
    const normalized = digits(raw);
    if (!normalized) continue;
    if (normalized.length !== 11 && normalized.length !== 12) {
      fail(400, 'invalid_reference', `Số tờ khai "${trimStr(raw) || raw}" không hợp lệ: cần 11 hoặc 12 chữ số.`);
    }
    if (!references.some((ref) => sameDeclaration(ref, normalized))) references.push(normalized);
  }
  if (references.length > 50) fail(400, 'too_many_references', 'Mỗi phiếu gắn tối đa 50 tờ khai.');
  if (option.needsDeclaration && references.length === 0) {
    fail(400, 'reference_required', 'Chọn ít nhất một tờ khai liên quan.');
  }

  const finalReferences = option.kind === 'grade' ? [] : references;
  const quantity = finalReferences.length > 0 ? finalReferences.length : (intent.quantity as number);
  const computed = computeSlipPointsResolved({
    optionKey: option.optionKey,
    quantity,
    grade: intent.grade,
    extraQuantity: intent.extraQuantity,
    settings: ctx.settings as Record<string, unknown>,
    catalog,
    mode: trimStr((intent as { mode?: string }).mode),
  });
  if (!computed.ok) {
    const err = (computed as { error?: string }).error;
    if (err === 'invalid_quantity') {
      fail(400, 'invalid_quantity', 'Số lượng phải là số nguyên từ 1 đến 1000.');
    }
    if (err === 'invalid_grade') fail(400, 'invalid_grade', 'Mức đánh giá không hợp lệ.');
    if (err === 'invalid_extra') {
      fail(400, 'invalid_extra', 'Số tờ khai bổ sung phải là số nguyên từ 0 đến 1000.');
    }
    fail(400, 'invalid_type', 'Loại phiếu không hợp lệ.');
  }
  const points = computed as {
    quantity: number;
    unitPoints: number;
    totalPoints: number;
    extraQuantity?: number | null;
    extraUnitPoints?: number | null;
    mode?: string;
  };

  let declarationPoints: number | null = option.optionKey === 'cancel_staff'
    ? roundSlipPoint(typeof ctx.declarationPoints === 'number' && Number.isFinite(ctx.declarationPoints) ? ctx.declarationPoints : 0)
    : null;
  let totalPoints = option.optionKey === 'cancel_staff'
    ? roundSlipPoint(points.quantity * points.unitPoints - (declarationPoints ?? 0))
    : points.totalPoints;
  const permissions = (ctx.actor as { permissions?: Record<string, unknown> }).permissions ?? {};
  if (permissions.adjustOverridePoints && typeof intent.totalPoints === 'number' && Number.isFinite(intent.totalPoints)) {
    const override = roundSlipPoint(intent.totalPoints);
    if (override < -10000 || override > 10000) {
      fail(400, 'invalid_total', 'Tổng điểm phải trong khoảng -10000 đến 10000.');
    }
    totalPoints = override;
  }

  const note = trimStr(intent.note);
  if (note.length > 1000) fail(400, 'note_too_long', 'Ghi chú tối đa 1000 ký tự.');
  if (!note && (totalPoints < 0 || option.noteAlways)) {
    fail(400, 'note_required', 'Nhập ghi chú: phiếu trừ điểm và Hỗ trợ khác cần ghi rõ lý do.');
  }

  const fields: SlipFields = {
    ...customer,
    optionKey: option.optionKey,
    category: option.category,
    month,
    staffName,
    teamName,
    quantity: points.quantity,
    unitPoints: points.unitPoints,
    totalPoints,
    references: finalReferences,
    note,
  };
  if (option.licenseCode) fields.licenseCode = option.licenseCode;
  if (option.optionKey === 'support_misc') {
    fields.mode = typeof points.mode === 'string' ? points.mode : 'dynamic';
  }
  if (points.extraQuantity !== null && points.extraQuantity !== undefined) fields.extraQuantity = points.extraQuantity;
  if (points.extraUnitPoints !== null && points.extraUnitPoints !== undefined) fields.extraUnitPoints = points.extraUnitPoints;
  if (option.optionKey === 'cancel_staff') fields.declarationPoints = declarationPoints;
  else fields.declarationPoints = null;
  return fields;
}

export type SlipStatusDecision = {
  status: 'pending' | 'approved' | 'rejected';
  changed: boolean;
  statusActor: string;
  statusDetail: string;
};

const autoDetail = (note: string | null | undefined): string => {
  const trimmed = trimStr(note);
  return trimmed ? `Duyệt tự động: ${trimmed}` : 'Duyệt tự động';
};

// Bảng trạng thái của design 3.3.
export function decideSlipStatus(input: {
  kind: 'approver' | 'submitter';
  isCreate: boolean;
  currentStatus: 'pending' | 'approved' | 'rejected' | null;
  actorUsername: string;
  autoApprove: { enabled: boolean; updatedBy: string | null; note: string | null };
}): SlipStatusDecision {
  const { kind, isCreate, currentStatus, actorUsername, autoApprove } = input;
  const autoActor = () => trimStr(autoApprove.updatedBy) || 'auto-approve';
  if (isCreate) {
    if (kind === 'approver') {
      return { status: 'approved', changed: true, statusActor: actorUsername, statusDetail: 'Người duyệt nhập, có hiệu lực ngay' };
    }
    if (autoApprove.enabled) {
      return { status: 'approved', changed: true, statusActor: autoActor(), statusDetail: autoDetail(autoApprove.note) };
    }
    return { status: 'pending', changed: true, statusActor: actorUsername, statusDetail: '' };
  }
  if (kind === 'approver') {
    if (currentStatus === 'rejected') {
      return { status: 'approved', changed: true, statusActor: actorUsername, statusDetail: 'Người duyệt sửa, có hiệu lực ngay' };
    }
    return { status: currentStatus ?? 'pending', changed: false, statusActor: '', statusDetail: '' };
  }
  // submitter edit
  if (currentStatus === 'rejected') {
    if (autoApprove.enabled) {
      return { status: 'approved', changed: true, statusActor: autoActor(), statusDetail: autoDetail(autoApprove.note) };
    }
    return { status: 'pending', changed: true, statusActor: actorUsername, statusDetail: 'Gửi lại sau khi bị từ chối' };
  }
  return { status: currentStatus ?? 'pending', changed: false, statusActor: '', statusDetail: '' };
}

// Bảng quyền của design 3.4.
export function slipCapabilities(
  slip: { status: string; createdBy?: string },
  actor: KpiAdjustmentActor | null,
): { edit: boolean; delete: boolean; decide: boolean } {
  const none = { edit: false, delete: false, decide: false };
  if (!actor) return none;
  const kind = viewerKindOf(actor);
  const own = toUsernameKey(actor.username) === toUsernameKey(slip.createdBy);
  if (kind === 'approver') {
    return {
      edit: slip.status === 'approved' || slip.status === 'rejected',
      delete: true,
      decide: slip.status === 'pending' && !own,
    };
  }
  if (kind === 'submitter') {
    const writable = own && (slip.status === 'pending' || slip.status === 'rejected');
    return { edit: writable, delete: writable, decide: false };
  }
  return none;
}

// Hai số là cùng một tờ khai khi cả hai có ít nhất 11 chữ số và 11 chữ số đầu giống nhau
// (design 4.3): hệ thống giữ 11 số đầu làm so_tk, chữ số thứ 12 của so_tk_full là hậu tố.
export function sameDeclaration(a: unknown, b: unknown): boolean {
  const da = digits(a);
  const db = digits(b);
  if (da.length < 11 || db.length < 11) return false;
  return da.slice(0, 11) === db.slice(0, 11);
}

/** Gộp cùng một tờ (11 số đầu giống nhau); giữ dạng số đầu tiên người dùng nhập. */
export function dedupeDeclarationReferences(references: string[]): string[] {
  const unique: string[] = [];
  for (const ref of references) {
    if (!unique.some((existing) => sameDeclaration(existing, ref))) {
      unique.push(ref);
    }
  }
  return unique;
}

const firstNonEmpty = (values: unknown[]): string => {
  for (const value of values) {
    const text = trimStr(value);
    if (text) return text;
  }
  return '';
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Trường chuẩn của một dòng tờ khai (design 4.3), chịu nhiều tên cột khác nhau.
export function declarationFacts(row: Record<string, unknown>): {
  soTk: string;
  company: string;
  mst: string;
  staffRaw: string;
  date: string;
  deleted: boolean;
} {
  const soTk = digits(row.so_tk_full ?? row.so_tk);
  const company = firstNonEmpty([row.cong_ty, row.company, row.ten_cong_ty, row.doanh_nghiep]);
  const mst = digits(row.mst ?? row.ma_so_thue);
  const staffRaw = trimStr(row.nhan_vien ?? row.staff);
  const rawDate = trimStr(row.date);
  return {
    soTk,
    company,
    mst,
    staffRaw,
    date: DATE_RE.test(rawDate) ? rawDate : '',
    deleted: Boolean(row.deleted_at),
  };
}
