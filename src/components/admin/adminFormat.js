// admin-area-upgrade D1 (design 10): ngay gio `HH:mm dd/mm/yyyy` theo gio Viet Nam (hom nay co
// the doc `HH:mm hôm nay`), dung luong `4,2 MB` / `812 KB`, thoi gian tuong doi cho lastSeenAt.

const TIME_ZONE = 'Asia/Ho_Chi_Minh';

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const numberFormatter = new Intl.NumberFormat('vi-VN');

function toDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function vnParts(date) {
  const parts = Object.fromEntries(partsFormatter.formatToParts(date).map((part) => [part.type, part.value]));
  return { day: parts.day, month: parts.month, year: parts.year, time: `${parts.hour}:${parts.minute}` };
}

export function formatDateTime(value, now = null) {
  const date = toDate(value);
  if (!date) return '';
  const parts = vnParts(date);
  const today = toDate(now);
  if (today) {
    const t = vnParts(today);
    if (t.day === parts.day && t.month === parts.month && t.year === parts.year) {
      return `${parts.time} hôm nay`;
    }
  }
  return `${parts.time} ${parts.day}/${parts.month}/${parts.year}`;
}

export function formatRelative(value, now = new Date()) {
  const date = toDate(value);
  if (!date) return '';
  const seconds = Math.max(0, Math.floor((toDate(now).getTime() - date.getTime()) / 1000));
  if (seconds < 60) return 'Vừa xong';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} phút trước`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} giờ trước`;
  return formatDateTime(date);
}

export function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '0 KB';
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function formatNumber(value) {
  return numberFormatter.format(Number(value) || 0);
}

/** Ngay theo gio Viet Nam dang yyyy-mm-dd (cho tham so from/to cua API nhat ky). */
export function vietnamDateString(value = new Date()) {
  const date = toDate(value);
  if (!date) return '';
  const parts = vnParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Cong/tru so ngay tren mot chuoi yyyy-mm-dd (so hoc UTC, khong phu thuoc mui gio may). */
export function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  date.setUTCDate(date.getUTCDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Khoang [from, to] yyyy-mm-dd cua mot range id theo design 2.4 (today/7d/30d/custom). */
export function rangeDates(range, { from = '', to = '', today = vietnamDateString() } = {}) {
  if (range === 'today') return { from: today, to: today };
  if (range === '30d') return { from: addDays(today, -29), to: today };
  if (range === 'custom') return { from: from || undefined, to: to || undefined };
  return { from: addDays(today, -6), to: today };
}
