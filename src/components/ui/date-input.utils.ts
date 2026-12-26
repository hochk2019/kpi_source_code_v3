const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_SEP_RE = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/;
const DMY_COMPACT_RE = /^(\d{2})(\d{2})(\d{4})$/;

export const DATE_INPUT_MESSAGES = {
  invalidFormat: "Ngày không đúng định dạng. Dùng dd/mm/yyyy.",
  beforeMin: (displayMin: string) => `Ngày phải từ ${displayMin} trở đi.`,
  afterMax: (displayMax: string) => `Ngày phải đến ${displayMax}.`,
} as const;

const pad2 = (n: number): string => String(n).padStart(2, "0");

export function toIsoDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

export function isValidIsoDate(iso: string | null | undefined): boolean {
  if (!iso || typeof iso !== "string") return false;
  const match = ISO_RE.exec(iso.trim());
  if (!match) return false;
  return toIsoDate(Number(match[1]), Number(match[2]), Number(match[3])) !== null;
}

export function isoToDisplayDate(iso: string | null | undefined): string {
  if (!isValidIsoDate(iso)) return "";
  const [year, month, day] = String(iso).trim().split("-");
  return `${day}/${month}/${year}`;
}

export function parseDateTextToIso(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return "";
  const trimmed = String(raw).trim();
  if (!trimmed) return "";

  const isoMatch = ISO_RE.exec(trimmed);
  if (isoMatch) {
    return toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  const dmySep = DMY_SEP_RE.exec(trimmed);
  if (dmySep) {
    return toIsoDate(Number(dmySep[3]), Number(dmySep[2]), Number(dmySep[1]));
  }

  const dmyCompact = DMY_COMPACT_RE.exec(trimmed);
  if (dmyCompact) {
    return toIsoDate(Number(dmyCompact[3]), Number(dmyCompact[2]), Number(dmyCompact[1]));
  }

  return null;
}

export function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function isIsoOutOfRange(iso: string, min?: string, max?: string): boolean {
  if (min && isValidIsoDate(min) && iso < min) return true;
  if (max && isValidIsoDate(max) && iso > max) return true;
  return false;
}

export function isCompleteDateText(raw: string | null | undefined): boolean {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return false;
  return ISO_RE.test(trimmed) || DMY_SEP_RE.test(trimmed) || DMY_COMPACT_RE.test(trimmed);
}

export function describeIsoRangeViolation(iso: string, min?: string, max?: string): string | null {
  if (!isValidIsoDate(iso)) return null;
  if (min && isValidIsoDate(min) && iso < min) {
    return DATE_INPUT_MESSAGES.beforeMin(isoToDisplayDate(min));
  }
  if (max && isValidIsoDate(max) && iso > max) {
    return DATE_INPUT_MESSAGES.afterMax(isoToDisplayDate(max));
  }
  return null;
}

export function evaluateDateInputText(
  raw: string,
  min?: string,
  max?: string,
): { valid: boolean; iso: string; message: string } {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) {
    return { valid: true, iso: "", message: "" };
  }
  const parsed = parseDateTextToIso(raw);
  if (parsed === null) {
    return { valid: false, iso: "", message: DATE_INPUT_MESSAGES.invalidFormat };
  }
  const rangeMessage = describeIsoRangeViolation(parsed, min, max);
  if (rangeMessage) {
    return { valid: false, iso: "", message: rangeMessage };
  }
  return { valid: true, iso: parsed, message: "" };
}

export interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

/**
 * Tạo lưới 42 ngày (6 hàng × 7 cột), bắt đầu từ Thứ 2 (T2 → CN) theo chuẩn lịch Việt Nam.
 */
export function buildCalendarMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const mondayOffset = (firstOfMonth.getDay() + 6) % 7;
  const startDate = new Date(year, monthIndex, 1 - mondayOffset);
  const cells: CalendarCell[] = [];

  for (let i = 0; i < 42; i += 1) {
    const current = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const y = current.getFullYear();
    const m = current.getMonth();
    const d = current.getDate();
    cells.push({
      iso: `${String(y).padStart(4, "0")}-${pad2(m + 1)}-${pad2(d)}`,
      day: d,
      inCurrentMonth: y === year && m === monthIndex,
    });
  }

  return cells;
}
