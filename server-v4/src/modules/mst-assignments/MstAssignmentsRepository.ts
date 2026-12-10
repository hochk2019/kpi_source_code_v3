import type { MstAssignmentAsyncReader } from './mstAssignmentAsyncReader.js';
import { containsDate, resolveAssignee, type Assignee } from './mstPeriodRules.js';
import { normalizeMst, normalizeStr, toIsoDate } from '../../legacy/legacy-normalizers.js';

export type MstAssignment = {
  mst: string;
  company: string;
  person_import: string;
  person_export: string;
  team: string;
  effective_from: string;
  effective_to: string;
  status: string;
};

const EMPTY_ASSIGNMENTS: MstAssignment[] = [];

export class MstAssignmentsRepository {
  constructor(private readonly reader: MstAssignmentAsyncReader) {}

  async listAssignments(filters: { mst?: string } = {}): Promise<MstAssignment[]> {
    const raw = await this.reader.readMstAssignmentRows();
    const sanitized = Array.isArray(raw)
      ? raw.map((row) => sanitizeAssignment(row)).filter((row): row is MstAssignment => Boolean(row))
      : [];

    sanitized.sort(compareAssignments);

    if (!filters.mst) {
      return sanitized;
    }

    const targetMst = normalizeMst(filters.mst);
    return sanitized.filter((row) => row.mst === targetMst);
  }

  /**
   * Giai đoạn phụ trách một MST tại ngày khai theo luật giai đoạn (design 4.2): `assignment` là giai đoạn
   * chứa ngày đó (bắt đầu muộn nhất thắng khi chồng lấn, R1.4) hoặc null; `assignee` do `resolveAssignee`
   * quyết định. Roster chưa có trong module này nên truyền rỗng — tổ lấy theo giai đoạn.
   */
  async resolveAssignment(
    mst: string,
    date?: string,
    isExport = false,
  ): Promise<{ assignment: MstAssignment | null; assignee: Assignee }> {
    const targetMst = normalizeMst(mst);
    const rows = targetMst ? await this.listAssignments({ mst: targetMst }) : [];
    const declaredAt = (date ?? '').slice(0, 10);
    const assignee = resolveAssignee(rows, [], { declaredAt, isExport });
    // `resolveAssignee` chỉ tìm thấy giai đoạn chứa ngày ở hai reason này; các reason khác (no_date,
    // no_period, unknown_mst) bảo đảm không có giai đoạn nào chứa ngày nên assignment phải là null.
    const assignment = assignee.reason === 'ok' || assignee.reason === 'no_person' ? pickContainingPeriod(rows, declaredAt) : null;
    return { assignment, assignee };
  }
}

// Giai đoạn chứa `isoDate` mà bắt đầu muộn nhất — cùng luật chọn bên trong `resolveAssignee` (R1.4);
// chỉ gọi khi ngày đã hợp lệ và chắc chắn có giai đoạn chứa.
function pickContainingPeriod(rows: readonly MstAssignment[], isoDate: string): MstAssignment | null {
  const containing = rows.filter((row) => containsDate(row, isoDate));
  if (containing.length === 0) {
    return null;
  }
  const lowerBoundOf = (row: MstAssignment): string => row.effective_from || '0000-00-00';
  return containing.reduce((latest, row) => (lowerBoundOf(latest) >= lowerBoundOf(row) ? latest : row));
}

function sanitizeAssignment(input: unknown): MstAssignment | null {
  if (!input || typeof input !== 'object') {
    return null;
  }

  const row = input as Record<string, unknown>;
  const mst = normalizeMst(row.mst);
  if (!mst) {
    return null;
  }

  const assignment: MstAssignment = {
    mst,
    company: pickNormalizedValue(row, ['company', 'company_name', 'companyName', 'tenCongTy']),
    person_import: pickNormalizedValue(row, [
      'person_import',
      'personImport',
      'nguoi_phu_trach_nhap',
      'nguoiPhuTrachNhap',
      'import_person',
      'importPerson',
    ]),
    person_export: pickNormalizedValue(row, [
      'person_export',
      'personExport',
      'nguoi_phu_trach_xuat',
      'nguoiPhuTrachXuat',
      'export_person',
      'exportPerson',
    ]),
    team: pickNormalizedValue(row, ['team', 'team_name', 'teamName']),
    effective_from: pickDateValue(row, ['effective_from', 'effectiveFrom', 'from', 'start', 'valid_from']),
    effective_to: pickDateValue(row, ['effective_to', 'effectiveTo', 'to', 'end', 'valid_to']),
    status: '',
  };

  assignment.status = resolveStatus(row.status);

  return assignment;
}

function pickNormalizedValue(source: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    if (key in source && source[key] !== undefined) {
      return normalizeStr(source[key]);
    }
  }

  return '';
}

function pickDateValue(source: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    if (key in source && source[key] !== undefined) {
      return toIsoDate(source[key]);
    }
  }

  return '';
}

// Trạng thái trả nguyên văn như kho đang giữ (chỉ trim hai đầu): client dùng dữ liệu GET để ghi ngược
// lại qua /batch, mà planChanges so khớp tuyệt đối với bản lưu — viết thường hay suy diễn thay giá trị
// đều phá vỡ đối chiếu và gây 409 mst_row_stale giả (cng-dezs). Trạng thái rỗng là dữ liệu hợp lệ
// (dòng legacy); giao diện tự suy ra nhãn hiển thị mặc định.
function resolveStatus(rawStatus: unknown): string {
  return normalizeStr(rawStatus);
}

function compareAssignments(left: MstAssignment, right: MstAssignment): number {
  const byMst = left.mst.localeCompare(right.mst);
  if (byMst !== 0) {
    return byMst;
  }

  if (left.effective_from !== right.effective_from) {
    return left.effective_from.localeCompare(right.effective_from);
  }

  const leftTo = left.effective_to || '9999-12-31';
  const rightTo = right.effective_to || '9999-12-31';
  return leftTo.localeCompare(rightTo);
}
