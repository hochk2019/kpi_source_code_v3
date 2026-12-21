// Hàm thuần cho khối "Phân loại máy" của tab Máy tính (spec agency-machine-triage L2, L3).
// Dữ liệu từ GET /api/v4/ecus-operators/machines/triage.

const BUCKETS = ["agency", "customer", "name", "review", "empty"];

export function groupTriage(machines) {
  const groups = Object.fromEntries(BUCKETS.map((bucket) => [bucket, []]));
  let declarations = 0;
  for (const machine of Array.isArray(machines) ? machines : []) {
    (groups[machine.bucket] ?? groups.review).push(machine);
    declarations += Number(machine.declarations) || 0;
  }
  const sure = [...groups.agency, ...groups.customer];
  groups.totals = {
    machines: BUCKETS.reduce((sum, bucket) => sum + groups[bucket].length, 0),
    declarations,
    sure: sure.length,
    sureDeclarations: sure.reduce((sum, machine) => sum + (Number(machine.declarations) || 0), 0),
    review: groups.name.length + groups.review.length,
    empty: groups.empty.length,
  };
  return groups;
}

export const gapFixable = (gap) => (gap?.fix === "extend" || gap?.fix === "previous") && Boolean(gap?.ownerFrom);

const plain = (row) => ({ staffName: row.staffName, effectiveFrom: row.effectiveFrom || "", effectiveTo: row.effectiveTo || "" });

/**
 * Danh sách người phụ trách mới của máy sau khi nối giai đoạn đầu; null khi không nối được
 * (cần người xem, hoặc người/ngày sớm nhất đã khác lúc máy chủ tính — tải lại rồi xem).
 */
export function ownersAfterGapFix(owners, gap) {
  if (!gapFixable(gap)) return null;
  const rows = (Array.isArray(owners) ? owners : []).map(plain).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const first = rows[0];
  if (!first || !first.effectiveFrom || first.effectiveFrom !== gap.ownerFrom || first.staffName !== gap.owner) return null;
  if (gap.fix === "extend") return [{ ...first, effectiveFrom: "" }, ...rows.slice(1)];
  if (!gap.topName || !gap.previousTo) return null;
  return [{ staffName: gap.topName, effectiveFrom: "", effectiveTo: gap.previousTo }, ...rows];
}
