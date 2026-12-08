// Fixture dùng chung cho các test của spec report-page-upgrade (design 3.3 và 3.4).
// M và plainRow chép từ tests/reportTeamTimeline.test.js (không sửa file gốc).

// Sơn ở Tổ 1 tới hết 2026-11-30, sang Ban quản lý (management) từ 2026-12-01; Hà ở Tổ 1.
export const M = {
  version: 1,
  teams: [
    { id: "team-ban-quan-ly", name: "Ban quản lý", kind: "management", members: [{ id: "son", name: "Phạm Văn Sơn" }] },
    { id: "t1", name: "Tổ 1", members: [{ id: "ha", name: "Đặng Thu Hà" }] },
  ],
  formerTeams: [{ id: "t9", name: "Quản lý cũ", kind: "management" }],
  departed: [{ id: "binh", name: "Bình", leftOn: "2026-06-01", lastTeamId: "t9" }],
  memberships: [
    { memberId: "son", teamId: "t1", from: null, to: "2026-11-30" },
    { memberId: "son", teamId: "team-ban-quan-ly", from: "2026-12-01", to: null },
    { memberId: "ha", teamId: "t1", from: null, to: null },
    { memberId: "binh", teamId: "t9", from: null, to: "2026-05-31" },
  ],
};

// 0.4 điểm cho một tờ khai A11 thường (1 hàng hóa, 0 giấy phép) theo luật mặc định.
export function plainRow(soTk, date, staff) {
  return {
    date,
    so_tk: soTk,
    mst: "0100000001",
    cong_ty: "CÔNG TY A",
    loai_hinh: "A11",
    nhan_vien: staff,
    team: "",
    num_items: 1,
    licenses: 0,
  };
}

const HA = "Đặng Thu Hà";
const SON = "Phạm Văn Sơn";

// Fixture T của design 3.3.
export const T = [
  plainRow("r1", "2026-09-10", HA),
  plainRow("r2", "2026-09-11", HA),
  plainRow("r3", "2026-11-15", SON),
  plainRow("r4", "2026-11-16", HA),
  plainRow("r5", "2026-12-02", SON),
  plainRow("r6", "2026-12-03", HA),
  plainRow("r7", "2025-11-20", HA),
];
