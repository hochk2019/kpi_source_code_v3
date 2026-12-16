import { excelSerialToIsoDate } from '../../../../packages/domain/src/excelSerialDate.js';
import { formatDisplayDate } from '../../../../packages/domain/src/format.js';
import { toIsoDate } from '../../legacy/legacy-normalizers.js';

/**
 * Quy tắc đọc trường cho luồng nhập tờ khai (ECUS và file Excel), chặt hơn `toIsoDate`.
 * `toIsoDate` giữ nguyên vì còn dùng để đọc dữ liệu đã lưu và quy tắc KPI.
 */
const ISO_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/;
const SLASH_RE = /^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:[ T].*)?$/;
const CALENDAR_ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const SERIAL_TEXT_RE = /^\d+(?:\.\d+)?$/;

const pad2 = (value: number): string => String(value).padStart(2, '0');

export type ImportDateOptions = { preferMonthFirst?: boolean; acceptExcelSerial?: boolean };

/**
 * Ngày nhập → `yyyy-mm-dd`, hoặc `''` khi không dùng được: ngày không tồn tại (31/02, tháng 13),
 * số serial (kiểu số hoặc chuỗi chỉ có chữ số) khi không bật `acceptExcelSerial`. Bật `acceptExcelSerial`
 * (Nguồn Excel, cng-q2t): serial 01/01/2000..31/12/2099 được hiểu là ngày Excel, ngoài khoảng vẫn `''`.
 * Nhánh parse dự phòng lấy phần ngày theo giờ địa phương thay cho `toISOString` (tránh lệch −1 ngày trên UTC+7).
 */
export function toImportIsoDate(value: unknown, options?: ImportDateOptions): string {
  if (typeof value === 'number') return options?.acceptExcelSerial ? excelSerialToIsoDate(value) : '';
  if (typeof value === 'string') {
    const raw = value.trim();
    if (!raw) return '';
    if (SERIAL_TEXT_RE.test(raw)) return options?.acceptExcelSerial ? excelSerialToIsoDate(raw) : '';
    if (!ISO_RE.test(raw) && !SLASH_RE.test(raw)) {
      const parsed = new Date(raw);
      if (Number.isNaN(parsed.getTime())) return '';
      return toCalendarIso(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
    }
  }
  const iso = toIsoDate(value, options);
  return isRealCalendarIso(iso) ? iso : '';
}

function toCalendarIso(year: number, month: number, day: number): string {
  if (![year, month, day].every(Number.isInteger) || year < 1) return '';
  const iso = `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
  return isRealCalendarIso(iso) ? iso : '';
}

function isRealCalendarIso(iso: string): boolean {
  const match = CALENDAR_ISO_RE.exec(iso);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const SO_TK_ALLOWED_RE = /^[\d\s.-]+$/;
const MESSAGE_RAW_LIMIT = 40;

export type ImportDeclarationNumberCheck =
  | { ok: true; value: string; normalized: boolean }
  | { ok: false };

/**
 * Số tờ khai Nguồn Excel (QĐ-5): chỉ nhận chữ số, khoảng trắng, dấu chấm, dấu gạch và phải còn
 * đúng 11 hoặc 12 chữ số. Không tự thêm số 0 đầu (số tờ khai thật bắt đầu `10`/`30`).
 * `normalized = true` khi chuỗi chữ số khác chuỗi gốc đã bỏ khoảng trắng hai đầu.
 */
export function checkImportDeclarationNumber(raw: unknown): ImportDeclarationNumberCheck {
  const text = String(raw ?? '').trim();
  if (!text || !SO_TK_ALLOWED_RE.test(text)) return { ok: false };
  const digits = text.replace(/\D/g, '');
  if (digits.length !== 11 && digits.length !== 12) return { ok: false };
  return { ok: true, value: digits, normalized: digits !== text };
}

const clip = (raw: string): string =>
  raw.length > MESSAGE_RAW_LIMIT ? `${raw.slice(0, MESSAGE_RAW_LIMIT)}…` : raw;

export function formatInvalidSoTkMessage(raw: string): string {
  return `Số tờ khai "${clip(raw)}" không hợp lệ (cần 11 hoặc 12 chữ số, không có chữ hoặc dạng số mũ).`;
}

export function formatSoTkNormalizedMessage(raw: string, value: string): string {
  return `Số tờ khai "${clip(raw)}" đã được chuyển thành ${value}.`;
}

export function formatInvalidDateMessage(rawDate: string): string {
  const trimmed = rawDate.trim();
  if (trimmed) {
    return `Ngày tờ khai sai định dạng (dd/mm/yyyy): "${clip(trimmed)}".`;
  }
  return 'Ngày tờ khai trống hoặc sai định dạng (dd/mm/yyyy).';
}

/** Cảnh báo số tờ khai 11–12 chữ số nhưng không bắt đầu 10/30; `null` khi không cần cảnh báo. */
export function describeDeclarationPrefixWarning(soTk: unknown): string | null {
  const digits = String(soTk ?? '').replace(/\D/g, '');
  if (digits.length !== 11 && digits.length !== 12) {
    return null;
  }
  if (digits.startsWith('10') || digits.startsWith('30')) {
    return null;
  }
  return `Số tờ khai ${digits} không bắt đầu bằng 10 (nhập) hoặc 30 (xuất) — kiểm tra lại.`;
}

/**
 * Thông điệp cảnh báo `date_serial_converted` khi ngày gốc là số serial Excel đã được hiểu là `iso`
 * (ví dụ `Ô ngày dạng số 46208 đã được hiểu là 05/07/2026.`); `null` khi ngày gốc không phải serial đó.
 */
export function describeDateSerialConversion(rawDate: unknown, iso: string): string | null {
  const converted = excelSerialToIsoDate(rawDate);
  if (!converted || converted !== iso) return null;
  return `Ô ngày dạng số ${clip(String(rawDate).trim())} đã được hiểu là ${formatDisplayDate(iso)}.`;
}
