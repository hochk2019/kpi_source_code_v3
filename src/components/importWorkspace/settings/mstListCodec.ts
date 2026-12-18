import { classifyMst } from '@/lib/mstValidation.js';

const SPLIT_RE = /[\s,;]+/;

export interface ParsedMstList {
  values: string[];
  invalid: string[];
}

/**
 * Tách danh sách MST từ chuỗi nhập tay (dấu phẩy, chấm phẩy, khoảng trắng, xuống dòng).
 * Bỏ ký tự `-`, phân loại bằng `classifyMst`: nhận MST 10 chữ số, 12 chữ số (hộ kinh doanh,
 * cá nhân), 13 chữ số (MST chi nhánh) và `9999999999998` (không có MST); 9 chữ số vẫn báo sai
 * vì đây là ô nhập tay. Bỏ trùng theo MST
 * đã chuẩn hóa và giữ thứ tự xuất hiện. Giá trị không hợp lệ được trả ở `invalid` (cũng bỏ trùng).
 */
export function parseMstList(text: string): ParsedMstList {
  const values: string[] = [];
  const invalid: string[] = [];
  const seenValid = new Set<string>();
  const seenInvalid = new Set<string>();
  for (const part of String(text ?? '').split(SPLIT_RE)) {
    const token = part.replace(/-/g, '');
    if (!token) continue;
    const info = classifyMst(token);
    const accepted = (info.kind === 'mst10' && !info.leadingZeroLost) || info.kind === 'mst12' || info.kind === 'branch13' || info.kind === 'no_tax_code';
    if (accepted) {
      if (!seenValid.has(info.normalized)) {
        seenValid.add(info.normalized);
        values.push(info.normalized);
      }
    } else if (!seenInvalid.has(token)) {
      seenInvalid.add(token);
      invalid.push(token);
    }
  }
  return { values, invalid };
}

export function formatMstList(values: string[]): string {
  return values.join('\n');
}
