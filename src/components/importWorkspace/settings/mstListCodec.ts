const SPLIT_RE = /[\s,;]+/;
const MST_RE = /^\d{10}(\d{3})?$/;

export interface ParsedMstList {
  values: string[];
  invalid: string[];
}

/**
 * Tách danh sách MST từ chuỗi nhập tay (dấu phẩy, chấm phẩy, khoảng trắng, xuống dòng).
 * Bỏ ký tự `-`, giữ MST 10 hoặc 13 chữ số, bỏ trùng và giữ thứ tự xuất hiện.
 * Giá trị không hợp lệ được trả ở `invalid` (cũng bỏ trùng).
 */
export function parseMstList(text: string): ParsedMstList {
  const values: string[] = [];
  const invalid: string[] = [];
  const seenValid = new Set<string>();
  const seenInvalid = new Set<string>();
  for (const part of String(text ?? '').split(SPLIT_RE)) {
    const token = part.replace(/-/g, '');
    if (!token) continue;
    if (MST_RE.test(token)) {
      if (!seenValid.has(token)) {
        seenValid.add(token);
        values.push(token);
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
