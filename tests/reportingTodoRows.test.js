import { describe, expect, it } from "vitest";

import { buildTodoRows } from "../src/components/reporting/overview/todoRows.js";

const ALL_ALLOWED = { assign: true, reviewAlerts: true, reviewAdjustments: true };
const PERIOD = { from: "2026-11-01", to: "2026-11-30" };
const LIST = "?tab=import&importTab=list&range=custom&from=2026-11-01&to=2026-11-30";

describe("buildTodoRows — design 6.5", () => {
  it("không có dòng nào khi mọi số đều 0", () => {
    expect(
      buildTodoRows({ counts: { noStaff: 0, noTeam: 0, unreviewed: 0, late: 0 }, pendingAdjustments: 0, ...PERIOD, can: ALL_ALLOWED }),
    ).toEqual([]);
  });

  it("năm dòng đúng thứ tự, chữ, màu, nhãn liên kết và địa chỉ", () => {
    const rows = buildTodoRows({
      counts: { noStaff: 24, noTeam: 29, unreviewed: 29, late: 4 },
      pendingAdjustments: 3,
      ...PERIOD,
      can: ALL_ALLOWED,
    });
    expect(rows).toEqual([
      { id: "unassigned-staff", count: 24, tone: "amber", text: "Tờ khai chưa gán nhân viên", linkLabel: "Gán nhân viên", href: `${LIST}&flags=noStaff` },
      { id: "unassigned-team", count: 29, tone: "amber", text: "Tờ khai chưa gán tổ đội", linkLabel: "Gán tổ đội", href: `${LIST}&flags=noTeam` },
      { id: "unreviewed", count: 29, tone: "red", text: "Tờ khai chưa rà soát", linkLabel: "Rà soát", href: `${LIST}&flags=unreviewed` },
      { id: "late", count: 4, tone: "amber", text: "Tờ khai về muộn", linkLabel: "Xem tờ khai", href: `${LIST}&flags=late` },
      { id: "pending-adjustments", count: 3, tone: "blue", text: "Phiếu cộng trừ chờ duyệt", linkLabel: "Duyệt phiếu", href: "?tab=adjustments&month=2026-11&status=pending" },
    ]);
  });

  it("chỉ giữ dòng có số lớn hơn 0", () => {
    const rows = buildTodoRows({ counts: { noStaff: 12 }, ...PERIOD, can: ALL_ALLOWED });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "unassigned-staff", count: 12 });
  });

  it("bỏ hai dòng rà soát/về muộn khi không có quyền reviewAlerts", () => {
    const rows = buildTodoRows({
      counts: { unreviewed: 3, late: 2 },
      ...PERIOD,
      can: { ...ALL_ALLOWED, reviewAlerts: false },
    });
    expect(rows).toEqual([]);
  });

  it("bỏ dòng phiếu chờ duyệt khi không có quyền reviewAdjustments", () => {
    const rows = buildTodoRows({ pendingAdjustments: 2, ...PERIOD, can: { ...ALL_ALLOWED, reviewAdjustments: false } });
    expect(rows).toEqual([]);
  });

  it("khách vẫn thấy hai dòng chưa gán nhưng không có liên kết", () => {
    const rows = buildTodoRows({
      counts: { noStaff: 12, noTeam: 5, unreviewed: 3, late: 2 },
      pendingAdjustments: 2,
      ...PERIOD,
      can: {},
    });
    expect(rows.map((row) => row.id)).toEqual(["unassigned-staff", "unassigned-team"]);
    for (const row of rows) {
      expect(row.linkLabel).toBeNull();
      expect(row.href).toBeNull();
    }
  });

  it("bỏ số âm, NaN và làm tròn xuống số lẻ", () => {
    expect(buildTodoRows({ counts: { noStaff: -4, noTeam: Number.NaN }, ...PERIOD, can: ALL_ALLOWED })).toEqual([]);
    expect(buildTodoRows({ counts: { noStaff: 3.9 }, ...PERIOD, can: ALL_ALLOWED })[0].count).toBe(3);
  });

  it("thiếu tham số thì coi như 0", () => {
    expect(buildTodoRows()).toEqual([]);
  });

  // spec unknown-type-codes R4.1/R4.5: dòng loại hình chưa có trong quy tắc KPI.
  it("có dòng unknown-type-codes với tổng số tờ, mã kèm số lượng và liên kết quy tắc khi có quyền editRules", () => {
    const rows = buildTodoRows({
      ...PERIOD,
      can: { ...ALL_ALLOWED, editRules: true },
      unknownTypeCodes: [
        { code: "X99", count: 3 },
        { code: "E54", count: 1 },
      ],
    });
    const row = rows.find((entry) => entry.id === "unknown-type-codes");
    expect(row).toMatchObject({
      tone: "amber",
      count: 4,
      text: "4 tờ khai có loại hình chưa có trong quy tắc KPI: X99 (3), E54 (1)",
      linkLabel: "Thêm vào quy tắc",
      href: "?tab=rules",
    });
  });

  it("một mã thì không kèm số lượng trong ngoặc", () => {
    const rows = buildTodoRows({
      ...PERIOD,
      can: { editRules: true },
      unknownTypeCodes: [{ code: "E54", count: 1 }],
    });
    const row = rows.find((entry) => entry.id === "unknown-type-codes");
    expect(row.text).toBe("1 tờ khai có loại hình chưa có trong quy tắc KPI: E54");
  });

  it("quá 5 mã thì gom phần còn lại thành và k mã khác", () => {
    const rows = buildTodoRows({
      ...PERIOD,
      can: { editRules: true },
      unknownTypeCodes: [
        { code: "C1", count: 9 },
        { code: "C2", count: 8 },
        { code: "C3", count: 7 },
        { code: "C4", count: 6 },
        { code: "C5", count: 5 },
        { code: "C6", count: 4 },
        { code: "C7", count: 3 },
      ],
    });
    const row = rows.find((entry) => entry.id === "unknown-type-codes");
    expect(row.text).toContain("C5 (5) và 2 mã khác");
    expect(row.text).not.toContain("C6");
  });

  it("không có quyền editRules thì bỏ hẳn dòng", () => {
    const rows = buildTodoRows({
      ...PERIOD,
      can: { ...ALL_ALLOWED, editRules: false },
      unknownTypeCodes: [{ code: "E54", count: 1 }],
    });
    expect(rows.find((entry) => entry.id === "unknown-type-codes")).toBeUndefined();
  });

  it("danh sách rỗng hoặc thiếu thì không có dòng", () => {
    expect(buildTodoRows({ ...PERIOD, can: { editRules: true }, unknownTypeCodes: [] })).toEqual([]);
    expect(buildTodoRows({ ...PERIOD, can: { editRules: true } })).toEqual([]);
  });
});
