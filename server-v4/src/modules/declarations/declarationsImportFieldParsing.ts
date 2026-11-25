import { toIsoDate } from '../../legacy/legacy-normalizers.js';

/**
 * Quy tắc đọc trường cho luồng nhập tờ khai (ECUS và file Excel), chặt hơn `toIsoDate`.
 * `toIsoDate` giữ nguyên vì còn dùng để đọc dữ liệu đã lưu và quy tắc KPI.
 */
const ISO_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/;
const SLASH_RE = /^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:[ T].*)?$/;
const CALENDAR_ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad2 = (value: number): string => String(value).padStart(2, '0');

/**
 * Ngày nhập → `yyyy-mm-dd`, hoặc `''` khi không dùng được: số serial (kiểu số hoặc chuỗi
 * chỉ có chữ số), ngày không tồn tại (31/02, tháng 13). Nhánh parse dự phòng lấy phần ngày
 * theo giờ địa phương thay cho `toISOString` (tránh lệch −1 ngày trên UTC+7).
 */
export function toImportIsoDate(value: unknown, options?: { preferMonthFirst?: boolean }): string {
  if (typeof value === 'number') return '';
  if (typeof value === 'string') {
    const raw = value.trim();
    if (!raw || /^\d+(?:\.\d+)?$/.test(raw)) return '';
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
