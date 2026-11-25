// Cờ nhóm đã sửa cho ba file test khám phá Property 1 (spec v4-save-paths-data-loss-fix, T-01).
// Nhóm chưa sửa: ca chạy dạng `it.fails` (fail trên mã chưa sửa = lỗi còn đó, Vitest báo pass).
// Task xác nhận Property 1 của nhóm chỉ đổi đúng một cờ sang `true` (4.10 D, 5.17 A, 6.17 B, 7.3 C1, 8.28 C2).
import { it } from 'vitest';

export const FIXED_GROUPS = { D: true, A: false, B: false, C1: false, C2: false };

export function bugIt(group) {
  if (!Object.prototype.hasOwnProperty.call(FIXED_GROUPS, group)) {
    throw new Error(`Nhóm không hợp lệ: ${group}`);
  }
  return FIXED_GROUPS[group] ? it : it.fails;
}
