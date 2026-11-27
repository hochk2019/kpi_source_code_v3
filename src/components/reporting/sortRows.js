// Sắp xếp thuần cho các bảng báo cáo (spec ui-refresh-2026 task 2.7).
// Không import React — input truyền vào, output trả ra, không mutate.
// Dùng chung cho view tổ đội (2.7) và nhân viên (2.8).

const collator = new Intl.Collator("vi");

function isMissing(value) {
  return value === null || value === undefined || (typeof value === "number" && !Number.isFinite(value));
}

function compareValues(a, b) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return collator.compare(String(a), String(b));
}

// rows: mảng object; sort: { key, direction: "asc" | "desc" }.
// - Cột số so sánh numeric, cột chữ so sánh localeCompare("vi").
// - null/undefined/NaN luôn xuống cuối ở cả hai chiều.
// - Stable: giá trị bằng nhau giữ nguyên thứ tự gốc (index tiebreak).
export function sortRows(rows, sort) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const key = sort?.key;
  const sign = sort?.direction === "desc" ? -1 : 1;

  return rows
    .map((row, index) => ({ row, index }))
    .sort((left, right) => {
      const a = left.row?.[key];
      const b = right.row?.[key];
      const aMissing = isMissing(a);
      const bMissing = isMissing(b);
      if (aMissing && bMissing) return left.index - right.index;
      if (aMissing) return 1;
      if (bMissing) return -1;
      const compared = compareValues(a, b);
      return compared !== 0 ? compared * sign : left.index - right.index;
    })
    .map((entry) => entry.row);
}

export default sortRows;
