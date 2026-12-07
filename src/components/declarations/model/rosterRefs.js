// Đọc danh mục nhân viên/tổ từ payload GET /api/v4/teams/overview: nhân viên đang làm nằm trong
// roster.teams[].members (người đã nghỉ ở roster.departed, không đưa vào ô chọn). Dùng chung cho
// form sửa của panel chi tiết và dialog gán hàng loạt — hai nơi phải cùng một danh sách.
export function rosterRefs(payload) {
  const roster = payload?.roster ?? payload?.document?.roster ?? {};
  const teams = Array.isArray(roster.teams) ? roster.teams : [];
  const staffNames = teams.flatMap((team) => (team?.members ?? []).map((member) => member?.name)).filter(Boolean);
  const teamNames = teams.map((team) => team?.name).filter(Boolean);
  return { staffNames: [...new Set(staffNames)], teams: [...new Set(teamNames)] };
}

// Tên đại lý cho ô chọn, từ GET /api/v4/hq-agencies/catalog: trường label là tên ghi trên tờ khai
// (agency_text); fullName/shortName chỉ để hiển thị ở trang danh mục.
export function catalogAgencyLabels(payload) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  return [...new Set(items.map((item) => (typeof item?.label === "string" ? item.label.trim() : "")).filter(Boolean))];
}
