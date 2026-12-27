// Chấm điểm cả tổ và nhập từ Excel (spec kpi-adjustments-upgrade, design 4.5 va 4.6).
// Thuần: không đọc đồng hồ, không I/O — service truyền rows sống, settings, timeline, today.

import { GRADE_CATEGORIES } from '../../../../packages/domain/src/slipPoints.js';
import { effectiveSlipCatalog, importOptionsFromCatalog, resolveSlipUnitsResolved } from './slipCatalogBridge.js';
import { lastDayOfMonth, resolveTeamMember, type TeamTimeline } from '../../../../packages/domain/src/teamTimeline.js';
import { normalizeName } from '../../../../packages/domain/src/reportingLegacySupport.js';

import type { KpiAdjustmentActor } from './kpiAdjustmentsStore.js';
import { sameServiceSlip, type ServiceCustomer } from './serviceCustomers.js';

type GradeEntry = { staffName?: unknown; category?: unknown; grade?: unknown };

export type GradeAction =
  | { type: 'skip' }
  | { type: 'create'; staffName: string; teamName: string; category: string; month: string; grade: number }
  | { type: 'update'; id: string; grade: number; wasPending: boolean }
  | { type: 'delete'; id: string };

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

// design 4.5 muc 1: month theo kiem tra 3 va 4 cua 3.2; moi dong kiem tieu chi, nhan vien,
// muc chấm, trùng nhau — loi dau tien thang, tra { ok: false, message }.
export function planGradeEntries(input: {
  month: unknown;
  entries: GradeEntry[];
  rows: Record<string, unknown>[];
  settings: unknown;
  catalog?: Record<string, unknown> | null;
  timeline: TeamTimeline;
  today: string;
  actor: KpiAdjustmentActor;
}): { ok: false; message: string } | { ok: true; actions: GradeAction[] } {
  const month = str(input.month);
  if (!MONTH_RE.test(month)) return { ok: false, message: 'Tháng tính điểm phải có dạng yyyy-mm.' };
  if (month > input.today.slice(0, 7)) return { ok: false, message: 'Tháng tính điểm không được sau tháng hiện tại.' };

  const lastDay = lastDayOfMonth(month);
  const rows = Array.isArray(input.rows) ? input.rows : [];
  const entries = Array.isArray(input.entries) ? input.entries : [];

  // Kiểm toàn bộ trước: một dòng hỏng thì không viết gì (design 4.5 muc 1).
  const seen = new Map<string, number>();
  const resolvedEntries: { staffName: string; teamName: string; category: string; grade: number | null }[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const n = index + 1;
    const entry = entries[index] ?? {};
    const category = str(entry.category);
    if (!GRADE_CATEGORIES.includes(category)) {
      return { ok: false, message: `Dòng ${n}: tiêu chí không hợp lệ.` };
    }
    const typed = str(entry.staffName);
    const resolved = resolveTeamMember(input.timeline, typed, lastDay);
    if (!resolved.known) {
      return { ok: false, message: `Dòng ${n}: không tìm thấy nhân viên "${typed}" ở trang Tổ đội.` };
    }
    const grade = entry.grade;
    const units = resolveSlipUnitsResolved(category, effectiveSlipCatalog(input.catalog, input.settings as Record<string, unknown>), input.settings as Record<string, unknown>);
    const gradeList = Array.isArray(units?.grades) ? units.grades : [];
    const validGrade = typeof grade === 'number' && gradeList.some((g: { value: number }) => g.value === grade);
    if (grade !== null && !validGrade) {
      return { ok: false, message: `Dòng ${n}: mức đánh giá không hợp lệ.` };
    }
    const key = `${normalizeName(resolved.name)}|${category}`;
    const earlier = seen.get(key);
    if (earlier !== undefined) {
      return { ok: false, message: `Dòng ${n}: trùng với dòng ${earlier}.` };
    }
    seen.set(key, n);
    resolvedEntries.push({ staffName: resolved.name, teamName: resolved.team ?? '', category, grade: grade === null ? null : (grade as number) });
  }

  // Bang hanh dong cua design 4.5 muc 2. Phiếu bị từ chối không tính là sống — khớp luật
  // trùng phiếu chấm điểm ở 3.5 buoc 3 (status khac rejected moi chan tao moi).
  const actions: GradeAction[] = resolvedEntries.map((entry) => {
    const live = rows.find(
      (row) =>
        row.category === entry.category &&
        row.month === month &&
        row.status !== 'rejected' &&
        normalizeName(typeof row.staffName === 'string' ? row.staffName : '') === normalizeName(entry.staffName),
    );
    if (!live) {
      if (entry.grade === null) return { type: 'skip' };
      return { type: 'create', staffName: entry.staffName, teamName: entry.teamName, category: entry.category, month, grade: entry.grade };
    }
    if (entry.grade === null) return { type: 'delete', id: String(live.id) };
    const sameApproved = live.status === 'approved' && live.totalPoints === entry.grade;
    if (sameApproved) return { type: 'skip' };
    return { type: 'update', id: String(live.id), grade: entry.grade, wasPending: live.status === 'pending' };
  });

  return { ok: true, actions };
}

// ---- Nhap tu Excel (design 4.6) ----

import { SLIP_GROUPS } from '../../../../packages/domain/src/slipPoints.js';
import { stripDiacritics } from '../../legacy/legacy-normalizers.js';
import { resolveSlipFields, sameDeclaration, type SlipRuleContext } from './slipRules.js';

export type ImportPlanRow = {
  row: number;
  ok: boolean;
  message: string;
  staffName: string | null;
  fullLabel: string | null;
  totalPoints: number | null;
  fields: Record<string, unknown> | null;
};

// Luat 1: viet thuong, bo dau, khoang trang don — so voi fullLabel va optionKey cua moi loai.
const typeKeyOf = (value: unknown): string =>
  stripDiacritics(String(value ?? '')).toLowerCase().replace(/\s+/g, ' ').trim();

function matchImportOption(
  typedType: string,
  catalog: ReturnType<typeof effectiveSlipCatalog> | null,
  settings: Record<string, unknown> | undefined,
) {
  const wanted = typeKeyOf(typedType);
  const entries = importOptionsFromCatalog(catalog, settings);
  for (const entry of entries) {
    if (typeKeyOf(entry.matchKey) === wanted) return entry.option;
  }
  const fallback = SLIP_GROUPS.flatMap((group) => group.options).find(
    (candidate) => typeKeyOf(candidate.fullLabel) === wanted || typeKeyOf(candidate.optionKey) === wanted,
  );
  return fallback ?? null;
}

// Luat 2: mm/yyyy, m/yyyy hoac yyyy-mm — chuan hoa ve yyyy-mm.
const parseImportMonth = (raw: unknown): string | null => {
  const value = String(raw ?? '').trim();
  const slash = value.match(/^(\d{1,2})\/(\d{4})$/);
  if (slash) {
    const mm = Number(slash[1]);
    if (mm < 1 || mm > 12) return null;
    return `${slash[2]}-${String(mm).padStart(2, '0')}`;
  }
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return value;
  return null;
};

// Luat 3: tach tren dau phay, cham phay, khoang trang va xuong dong.
const splitDeclarations = (raw: unknown): string[] =>
  String(raw ?? '').split(/[,;\s]+/).map((piece) => piece.trim()).filter(Boolean);

const declarationDigits = (value: unknown): string => String(value ?? '').replace(/\D+/g, '');

const duplicateReferencesInCellNotice = (raw: unknown): string | null => {
  const pieces = splitDeclarations(raw);
  if (pieces.length === 0) return null;
  const seen = new Set<string>();
  const duplicateLabels: string[] = [];
  for (const piece of pieces) {
    const normalized = declarationDigits(piece);
    if (normalized.length < 11) continue;
    const key = normalized.slice(0, 11);
    if (seen.has(key)) {
      const label = String(piece).trim() || normalized;
      if (!duplicateLabels.includes(label)) duplicateLabels.push(label);
    } else {
      seen.add(key);
    }
  }
  if (duplicateLabels.length === 0) return null;
  return `Số tờ khai lặp trong ô (chỉ tính một lần): ${duplicateLabels.join(', ')}.`;
};

// Luat 4: trong nghia la khong dua vao; nguoc lai Number(sau khi doi dau phay thanh cham).
const parseImportNumber = (raw: unknown): number | undefined => {
  const value = String(raw ?? '').trim();
  if (!value) return undefined;
  return Number(value.replace(',', '.'));
};

const mmYyyyOf = (month: string): string => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

const refsOf = (row: Record<string, unknown>): string[] =>
  Array.isArray(row.references) ? (row.references as unknown[]).map((ref) => String(ref)) : [];

export function planImportRows(input: {
  customers?: ServiceCustomer[];
  rows: Record<string, unknown>[];
  existing: Record<string, unknown>[];
  settings: unknown;
  catalog?: Record<string, unknown> | null;
  timeline: TeamTimeline;
  today: string;
  actor: KpiAdjustmentActor;
  declarationPointsFor?: (optionKey: string, references: string[]) => number | null;
}): { rows: ImportPlanRow[]; valid: number; invalid: number } {
  const catalog = effectiveSlipCatalog(input.catalog, input.settings as Record<string, unknown>);
  const ctx: SlipRuleContext = {
    actor: input.actor,
    customers: input.customers,
    settings: input.settings as SlipRuleContext['settings'],
    timeline: input.timeline,
    today: input.today,
    catalog,
  };
  // existing la cac phieu song do service truyen vao; chi con cho duyet hoac da duyet moi chan trung.
  const live = (Array.isArray(input.existing) ? input.existing : []).filter((row) => row.status !== 'rejected');
  const validRows: { row: number; fields: Record<string, unknown>; kind: string; category: string }[] = [];
  const planned: ImportPlanRow[] = [];

  for (const raw of Array.isArray(input.rows) ? input.rows : []) {
    const rowNumber = typeof raw.row === 'number' ? raw.row : Number(raw.row) || 0;
    const fail = (message: string, fullLabel: string | null = null): void => {
      planned.push({ row: rowNumber, ok: false, message, staffName: null, fullLabel, totalPoints: null, fields: null });
    };

    // Luat 1: nhan dien loai phieu.
    const typedType = String(raw.type ?? '').trim();
    const option = matchImportOption(typedType, catalog, input.settings as Record<string, unknown>);
    if (!option) {
      fail(`Không nhận ra loại phiếu "${typedType}".`);
      continue;
    }

    // Luat 2: thang.
    const month = parseImportMonth(raw.month);
    if (!month) {
      fail('Tháng phải có dạng mm/yyyy.', option.fullLabel);
      continue;
    }

    // Luat 3-6: dung y dinh roi de resolveSlipFields quyet — loi nghiep vu thanh message cua dong.
    const intent = {
      optionKey: option.optionKey,
      customerId: String(raw.customerId ?? '').trim(),
      beneficiaryTaxCode: String(raw.beneficiaryTaxCode ?? '').trim(),
      serviceDate: String(raw.serviceDate ?? '').trim(),
      month,
      staffName: String(raw.staff ?? '').trim(),
      quantity: parseImportNumber(raw.quantity),
      grade: parseImportNumber(raw.grade),
      extraQuantity: parseImportNumber(raw.extraQuantity),
      references: splitDeclarations(raw.declarations),
      note: String(raw.note ?? '').trim(),
    };
    let fields: Record<string, unknown>;
    try {
      const refs = splitDeclarations(raw.declarations);
      const rowCtx: SlipRuleContext = {
        ...ctx,
        declarationPoints: input.declarationPointsFor?.(option.optionKey, refs) ?? null,
      };
      fields = resolveSlipFields(intent, rowCtx) as unknown as Record<string, unknown>;
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error), option.fullLabel);
      continue;
    }

    // Luat 7: trung voi phieu song va voi cac dong hop le truoc do trong chinh file.
    const staffKey = normalizeName(String(fields.staffName ?? ''));
    const kind = option.kind;
    const category = String(fields.category ?? option.category);
    let duplicateMessage: string | null = null;
    if (kind === 'grade') {
      const hit = live.find(
        (row) =>
          row.category === category &&
          row.month === month &&
          normalizeName(typeof row.staffName === 'string' ? row.staffName : '') === staffKey,
      );
      if (hit) {
        duplicateMessage = `${String(fields.staffName)} đã có phiếu "${option.fullLabel}" của tháng ${mmYyyyOf(month)}.`;
      } else {
        const earlier = validRows.find(
          (row) =>
            row.kind === 'grade' &&
            row.category === category &&
            row.fields.month === month &&
            normalizeName(String(row.fields.staffName ?? '')) === staffKey,
        );
        if (earlier) duplicateMessage = `Trùng với dòng ${earlier.row} trong file.`;
      }
    } else {
      const references = refsOf(fields);
      if (fields.customerId && references.length === 0) {
        if (live.some(row => sameServiceSlip(row, fields))) {
          duplicateMessage = 'Đã có phiếu dịch vụ này. Kiểm tra ngày hoặc ghi mã công việc khác vào ghi chú.';
        }
        const earlier = validRows.find(row => sameServiceSlip(row.fields, fields));
        if (earlier) duplicateMessage = `Trùng với dòng ${earlier.row} trong file.`;
      }
      for (const reference of references) {
        const hit = live.find(
          (row) => row.category === category && refsOf(row).some((ref) => sameDeclaration(ref, reference)),
        );
        if (hit) {
          const statusLabel = hit.status === 'approved' ? 'đã duyệt' : 'chờ duyệt';
          duplicateMessage = `Tờ khai ${reference} đã có phiếu cùng loại (${statusLabel}).`;
          break;
        }
        const earlier = validRows.find(
          (row) =>
            row.kind === 'quantity' &&
            row.category === category &&
            refsOf(row.fields).some((ref) => sameDeclaration(ref, reference)),
        );
        if (earlier) {
          duplicateMessage = `Trùng với dòng ${earlier.row} trong file.`;
          break;
        }
      }
    }
    if (duplicateMessage) {
      fail(duplicateMessage, option.fullLabel);
      continue;
    }

    // Luat 8: dong hop le — ten bi danh thi bao ten chinh.
    validRows.push({ row: rowNumber, fields, kind, category });
    const typed = String(raw.staff ?? '').trim();
    const canonical = String(fields.staffName ?? '');
    let message = typed && normalizeName(typed) !== normalizeName(canonical)
      ? `Tên "${typed}" được nhận là ${canonical}.`
      : 'Hợp lệ';
    const dupNotice = option.needsDeclaration ? duplicateReferencesInCellNotice(raw.declarations) : null;
    if (dupNotice) {
      message = message === 'Hợp lệ' ? dupNotice : `${message} ${dupNotice}`;
    }
    planned.push({
      row: rowNumber,
      ok: true,
      message,
      staffName: canonical,
      fullLabel: option.fullLabel,
      totalPoints: typeof fields.totalPoints === 'number' ? fields.totalPoints : null,
      fields,
    });
  }

  const valid = planned.filter((row) => row.ok).length;
  return { rows: planned, valid, invalid: planned.length - valid };
}
