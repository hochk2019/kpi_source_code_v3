// rankModel.js — thay đổi hạng so với kỳ trước (spec report-page-upgrade design 6.2). Thuần.
const UNASSIGNED_STAFF_KEY = "__unassigned_staff__";

/**
 * buildRankMoves(staffList, previousStaff) -> Map<key, number | null>
 * Hạng hiện tại: vị trí trong staffList (thứ tự của máy chủ: điểm giảm dần, tờ khai giảm dần, tên) sau khi bỏ
 * người chỉ đếm số tờ và nhóm "chưa gán nhân viên". move = hạng kỳ trước - hạng hiện tại
 * (dương = lên hạng). null khi người đó không có ở kỳ trước hoặc kỳ trước không phải mảng.
 */
export function buildRankMoves(staffList, previousStaff) {
  const moves = new Map();
  const previousRanks = Array.isArray(previousStaff)
    ? new Map(previousStaff.filter((item) => item && item.key).map((item) => [item.key, Number(item.rank)]))
    : null;

  const ranked = (Array.isArray(staffList) ? staffList : []).filter(
    (staff) => staff && !staff.countOnly && staff.key !== UNASSIGNED_STAFF_KEY,
  );

  ranked.forEach((staff, index) => {
    const previousRank = previousRanks ? previousRanks.get(staff.key) : undefined;
    moves.set(staff.key, Number.isFinite(previousRank) ? previousRank - (index + 1) : null);
  });

  return moves;
}

/**
 * buildDeclsDeltas(staffList, previousStaff) -> Map<key, number | null>
 * Số tờ kỳ này trừ số tờ kỳ trước. Người không có ở kỳ trước tính như 0 tờ.
 * null khi kỳ trước không phải mảng, hoặc nhóm "chưa gán nhân viên" (kỳ trước không có số này).
 */
export function buildDeclsDeltas(staffList, previousStaff) {
  const deltas = new Map();
  const previous = Array.isArray(previousStaff)
    ? new Map(
      previousStaff
        .filter((item) => item && item.key)
        .map((item) => [item.key, Number(item.decls) || 0]),
    )
    : null;

  const people = (Array.isArray(staffList) ? staffList : []).filter((staff) => staff && staff.key);
  for (const staff of people) {
    if (staff.key === UNASSIGNED_STAFF_KEY || !previous) {
      deltas.set(staff.key, null);
      continue;
    }
    const current = Number(staff.stats?.decls) || 0;
    const before = previous.has(staff.key) ? previous.get(staff.key) : 0;
    deltas.set(staff.key, current - before);
  }
  return deltas;
}
