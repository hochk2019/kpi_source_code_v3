// Luat "quiet import" (R8, design muc 5): cac ham thuan dung chung cho merge va plan
// de dot dong bo lap lai khong sinh cap nhat gia.
import { DeclarationsHttpError } from './declarationsService.js';

/** Q1: giay phep cua ban ghi da "chot" khi da co ma nguon hoac dau quy tac thu cong. */
export function licenceSettled(existing: Record<string, unknown>): boolean {
  const sourceCodes = existing.licenseSourceCodes;
  if (Array.isArray(sourceCodes) && sourceCodes.length > 0) {
    return true;
  }
  const stamp = existing.licenseRuleStamp;
  return typeof stamp === 'string' && stamp.trim().length > 0;
}

/** Phan du so sau chu so thu 11 cua so to khai; khong co thi 0. */
export function suffixOf(value: unknown): number {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length > 11 ? Number(digits.slice(11)) : 0;
}

/**
 * Q3: chi so cac dong trong batch ma mot dong khac cung key co suffix cao hon.
 * Dong bi "superseded" khong bao gio duoc merge: phien ban moi hon trong cung dot da thay the no.
 */
export function supersededInBatch(
  rows: Array<{ key: string; so_tk_full?: unknown; so_tk?: unknown }>,
): Set<number> {
  const maxSuffixByKey = new Map<string, number>();
  rows.forEach((row) => {
    if (!row || typeof row.key !== 'string' || !row.key) {
      return;
    }
    const suffix = suffixOf(row.so_tk_full ?? row.so_tk);
    const current = maxSuffixByKey.get(row.key);
    if (current === undefined || suffix > current) {
      maxSuffixByKey.set(row.key, suffix);
    }
  });
  const superseded = new Set<number>();
  rows.forEach((row, index) => {
    if (!row || typeof row.key !== 'string' || !row.key) {
      return;
    }
    const suffix = suffixOf(row.so_tk_full ?? row.so_tk);
    if (suffix < (maxSuffixByKey.get(row.key) ?? 0)) {
      superseded.add(index);
    }
  });
  return superseded;
}

/**
 * Q5: khoang ngay dong bo. Thieu mot ngay thi bo qua (mac dinh cu ap dung);
 * co ca hai thi to phai sau hoac bang from va khoang cach khong qua 366 ngay.
 * Nem loi co statusCode/code theo dung chuan DeclarationsHttpError cua controller.
 */
export function validateImportRange(range: { from?: string; to?: string }): void {
  const from = typeof range.from === 'string' ? range.from.trim() : '';
  const to = typeof range.to === 'string' ? range.to.trim() : '';
  if (!from || !to) {
    return;
  }
  const fromTime = Date.parse(`${from}T00:00:00Z`);
  const toTime = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(fromTime) || Number.isNaN(toTime)) {
    return;
  }
  if (toTime < fromTime) {
    throw invalidRange('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
  }
  const dayMs = 24 * 60 * 60 * 1000;
  if ((toTime - fromTime) / dayMs > 366) {
    throw invalidRange('Khoảng ngày tối đa 366 ngày.');
  }
}

function invalidRange(message: string): DeclarationsHttpError {
  return new DeclarationsHttpError(400, 'invalid_range', message);
}
