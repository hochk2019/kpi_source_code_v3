import type { ImportPreviewIssue } from './importWorkspaceTypes';

const LOCALE = 'vi-VN';

export function formatCount(n: number): string {
  return Number.isFinite(n) ? n.toLocaleString(LOCALE) : '—';
}

/** Thay `{name}` bằng giá trị; số được định dạng vi-VN; biến thiếu giữ nguyên placeholder. */
export function formatCopy(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, key)) return match;
    const value = vars[key];
    return typeof value === 'number' ? formatCount(value) : String(value);
  });
}

export function formatBytes(n: number): string {
  const bytes = Number.isFinite(n) && n > 0 ? n : 0;
  if (bytes < 1024) return `${formatCount(bytes)} B`;
  if (bytes < 1024 * 1024) return `${formatCount(Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toLocaleString(LOCALE, { maximumFractionDigits: 1 })} MB`;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** "HH:mm dd/MM/yyyy" theo giờ địa phương; null hoặc ngày sai → "—". */
export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())} ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** "mm:ss" hoặc "h:mm:ss" khi từ 1 giờ trở lên. */
export function formatDuration(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV UTF-8 có BOM, cột `Dòng,Mã lỗi,Mô tả`. */
export function buildIssuesCsv(issues: ImportPreviewIssue[]): string {
  const lines = ['Dòng,Mã lỗi,Mô tả'];
  for (const issue of issues) {
    lines.push([issue.rowNumber, issue.code, issue.message].map(escapeCsvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
