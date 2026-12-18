import { normalizePersonName } from './mstAssignmentChanges.js';

// Luật giai đoạn gán MST dạng hàm thuần (design mục 3): không gọi DB, không đọc đồng hồ —
// `today` luôn là tham số. Mọi nơi cần quyết định người phụ trách đều gọi module này.

export type Period = {
  mst: string;
  effective_from: string; // 'yyyy-mm-dd' hoặc '' (từ đầu)
  effective_to: string; // 'yyyy-mm-dd' hoặc '' (còn đang chạy)
  person_import: string;
  person_export: string;
  team: string;
};
export type RosterMember = { full_name: string; team_name: string };
export type AssigneeReason = 'ok' | 'unknown_mst' | 'no_date' | 'no_period' | 'no_person';
export type Assignee = { staff: string; team: string; reason: AssigneeReason };
export type MstState = 'conflict' | 'pending' | 'expired' | 'partial' | 'assigned';

// So ngày dạng chuỗi: biên dưới rỗng nghĩa là từ đầu, biên trên rỗng nghĩa là không giới hạn.
const lowerBound = (period: Period): string => period.effective_from || '0000-00-00';
const upperBound = (period: Period): string => period.effective_to || '9999-12-31';

export function containsDate(period: Period, isoDate: string): boolean {
  return lowerBound(period) <= isoDate && isoDate <= upperBound(period);
}

export function periodsOverlap(a: Period, b: Period): boolean {
  return lowerBound(a) <= upperBound(b) && lowerBound(b) <= upperBound(a);
}

/** Mọi cặp (i < j theo thứ tự đầu vào) chồng lấn nhau. */
export function findOverlappingPairs(periods: readonly Period[]): Array<[Period, Period]> {
  const pairs: Array<[Period, Period]> = [];
  for (let i = 0; i < periods.length; i += 1) {
    for (let j = i + 1; j < periods.length; j += 1) {
      if (periodsOverlap(periods[i], periods[j])) pairs.push([periods[i], periods[j]]);
    }
  }
  return pairs;
}

const DAY_MS = 86400000;

// Cộng trừ ngày theo UTC tuyệt đối (Date.UTC), không bao giờ theo giờ địa phương.
const shiftDay = (isoDate: string, deltaDays: number): string => {
  const [year, month, day] = isoDate.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day) + deltaDays * DAY_MS);
  const yyyy = `${shifted.getUTCFullYear()}`.padStart(4, '0');
  const mm = `${shifted.getUTCMonth() + 1}`.padStart(2, '0');
  const dd = `${shifted.getUTCDate()}`.padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export function dayBefore(isoDate: string): string {
  return shiftDay(isoDate, -1);
}

export function dayAfter(isoDate: string): string {
  return shiftDay(isoDate, 1);
}

// Hình dạng yyyy-mm-dd với tháng 01–12, ngày 01–31 (không kiểm lịch thực sâu hơn, design mục 3).
const DATE_SHAPE = /^\d{4}-(\d{2})-(\d{2})$/;

const isDateShape = (value: string): boolean => {
  const match = DATE_SHAPE.exec(value);
  if (!match) return false;
  const month = Number(match[1]);
  const day = Number(match[2]);
  return month >= 1 && month <= 12 && day >= 1 && day <= 31;
};

/** Giai đoạn bắt đầu muộn nhất trong danh sách (đầu vào đã lọc sẵn, không rỗng). */
const latestStartOf = (periods: readonly Period[]): Period =>
  periods.reduce((a, b) => (lowerBound(a) >= lowerBound(b) ? a : b));

/**
 * Quyết định người phụ trách một tờ khai từ các giai đoạn của MỘT MST (R1). Giai đoạn chứa ngày khai
 * mà bắt đầu muộn nhất thắng (R1.4); tên trả về theo đúng cách viết trên giai đoạn, còn tổ ưu tiên
 * khớp với danh sách Tổ đội qua `normalizePersonName`, không khớp thì dùng tổ ghi trên giai đoạn.
 */
export function resolveAssignee(
  periods: readonly Period[],
  roster: readonly RosterMember[],
  input: { declaredAt: string; isExport: boolean },
): Assignee {
  const empty = (reason: AssigneeReason): Assignee => ({ staff: '', team: '', reason });
  if (periods.length === 0) return empty('unknown_mst');
  const declaredAt = input.declaredAt.slice(0, 10);
  if (!isDateShape(declaredAt)) return empty('no_date');
  const containing = periods.filter((period) => containsDate(period, declaredAt));
  if (containing.length === 0) return empty('no_period');
  const current = latestStartOf(containing);
  const person = (input.isExport ? current.person_export : current.person_import).trim();
  if (!person) return empty('no_person');
  const key = normalizePersonName(person);
  const member = roster.find((candidate) => normalizePersonName(candidate.full_name) === key);
  return { staff: person, team: member ? member.team_name : current.team, reason: 'ok' };
}

/**
 * Tóm tắt tình trạng gán người của một MST tại ngày `today` (R7.3): luật nào khớp trước thắng
 * theo thứ tự conflict → pending → expired → partial → assigned. `current` (giai đoạn chứa
 * `today`, bắt đầu muộn nhất thắng) và `latest` (giai đoạn bắt đầu muộn nhất) tính độc lập với trạng thái.
 */
export function summarizeTaxCode(
  periods: readonly Period[],
  today: string,
): { state: MstState; missing: 'import' | 'export' | null; current: Period | null; latest: Period | null } {
  const latest = periods.length > 0 ? latestStartOf(periods) : null;
  const containing = periods.filter((period) => containsDate(period, today));
  const current = containing.length > 0 ? latestStartOf(containing) : null;

  if (findOverlappingPairs(periods).length > 0) {
    return { state: 'conflict', missing: null, current, latest };
  }
  const noPersons = (period: Period) => !period.person_import.trim() && !period.person_export.trim();
  if (periods.length === 0 || periods.every(noPersons)) {
    return { state: 'pending', missing: null, current, latest };
  }
  if (!current) {
    return { state: 'expired', missing: null, current, latest };
  }
  if (!current.person_import.trim() || !current.person_export.trim()) {
    return { state: 'partial', missing: current.person_import.trim() ? 'export' : 'import', current, latest };
  }
  return { state: 'assigned', missing: null, current, latest };
}

/** MST đủ điều kiện đăng ký: chỉ chữ số, dài 10 (doanh nghiệp), 12 (hộ kinh doanh, cá nhân) hoặc 13 (chi nhánh). Không nhận mã dùng thử 9999999999998. */
export function isRegistrableTaxCode(mst: string): boolean {
  if (!/^\d+$/.test(mst)) return false;
  if (mst.length !== 10 && mst.length !== 12 && mst.length !== 13) return false;
  return mst !== '9999999999998';
}
