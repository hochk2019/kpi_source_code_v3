// admin-area-upgrade B2 (design 6.3): xuat CSV nhat ky.
// BOM UTF-8, cot 'Thời gian;Người thực hiện;Khu vực;Việc đã làm;Đối tượng',
// ten file nhat-ky-{yyyymmdd-HHmm}.csv (gio Asia/Ho_Chi_Minh).

import type { LogItem } from './logMerge.js';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function vietnamParts(at: string): { hh: string; mm: string; dd: string; mo: string; yyyy: string } {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) {
    return { hh: '00', mm: '00', dd: '01', mo: '01', yyyy: '1970' };
  }
  const vn = new Date(date.getTime() + VN_OFFSET_MS);
  return {
    hh: String(vn.getUTCHours()).padStart(2, '0'),
    mm: String(vn.getUTCMinutes()).padStart(2, '0'),
    dd: String(vn.getUTCDate()).padStart(2, '0'),
    mo: String(vn.getUTCMonth() + 1).padStart(2, '0'),
    yyyy: String(vn.getUTCFullYear()),
  };
}

/** HH:mm dd/mm/yyyy theo gio VN (copy section 10). */
export function csvTimestamp(at: string): string {
  const parts = vietnamParts(at);
  return `${parts.hh}:${parts.mm} ${parts.dd}/${parts.mo}/${parts.yyyy}`;
}

/** yyyymmdd-HHmm theo gio VN cho ten file. */
export function csvFileStamp(now: Date): string {
  const parts = vietnamParts(now.toISOString());
  return `${parts.yyyy}${parts.mo}${parts.dd}-${parts.hh}${parts.mm}`;
}

function csvCell(value: string): string {
  if (/[;"\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export const CSV_HEADER = 'Thời gian;Người thực hiện;Khu vực;Việc đã làm;Đối tượng';

export function buildLogCsv(items: readonly LogItem[]): string {
  const lines = [CSV_HEADER];
  for (const item of items) {
    lines.push(
      [
        csvCell(csvTimestamp(item.at)),
        csvCell(item.actorName),
        csvCell(item.areaLabel),
        csvCell(item.summary),
        csvCell(item.subject?.label ?? ''),
      ].join(';'),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;

}
