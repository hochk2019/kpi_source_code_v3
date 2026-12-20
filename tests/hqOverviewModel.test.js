import { describe, expect, it } from "vitest";

import { buildHqOverview } from "../src/components/reporting/hq/hqViewModel.js";

// Bảng test design mục 2 (spec hq-view-upgrade) — kỳ vọng tính tay.
function office(maHq, displayName, decls, prevDecls, staff, unassigned) {
  return {
    maHq,
    displayName,
    decls,
    prevDecls,
    unassigned,
    staff: staff.map(([staffName, n]) => ({ staffKey: staffName.toLowerCase(), staffName, decls: n })),
    loaiHinh: [],
  };
}

function fixture() {
  return {
    offices: [
      office("18A3", "HQ Bắc Ninh", 100, 80, [["Mai", 90], ["Lan", 5]], 5),
      office("18ID", "HQ Tiên Sơn", 40, 60, [["Lan", 20], ["Thắng", 20]], 0),
      office("29PF", "HQ Vinh", 27, 14, [["Bảo", 17]], 10),
      office("18BE", "HQ Yên Phong", 18, 0, [], 18),
      office("28PE", "HQ Nam Định", 4, 12, [["Bảo", 4]], 0),
    ],
    previousOnly: [{ maHq: "01M9", displayName: "HQ Hòa Lạc", decls: 3 }],
  };
}

describe("buildHqOverview (spec hq-view-upgrade design 2)", () => {
  it("dải số", () => {
    const { strip } = buildHqOverview(fixture());
    expect(strip).toMatchObject({
      totalDecls: 189,
      officeCount: 5,
      prevTotal: 169,
      unassignedDecls: 33,
      unassignedOffices: 3,
    });
    expect(strip.top3Share).toBeCloseTo(167 / 189, 6);
    expect(strip.top3Names).toEqual(["HQ Bắc Ninh", "HQ Tiên Sơn", "HQ Vinh"]);
  });

  it("phụ thuộc một người và so cùng kỳ từng chi cục", () => {
    const byCode = new Map(buildHqOverview(fixture()).rows.map((row) => [row.maHq, row]));
    expect(byCode.get("18A3")).toMatchObject({ dependent: true, assigned: 95 });
    expect(byCode.get("29PF").dependent).toBe(true);
    expect(byCode.get("18ID").dependent).toBe(false);
    expect(byCode.get("28PE").dependent).toBe(false);
    expect(byCode.get("18A3").change).toBeCloseTo(0.25, 6);
    expect(byCode.get("18BE").change).toBeNull();
  });

  it("nhận định theo thứ tự cố định, câu chữ nguyên văn", () => {
    const { insights } = buildHqOverview(fixture());
    expect(insights.map((item) => item.kind)).toEqual(["up", "down", "dependent", "noStaffAll", "noStaff", "gone"]);
    expect(insights.map((item) => item.text)).toEqual([
      "HQ Bắc Ninh tăng 25% so với kỳ trước (80 → 100 tờ).",
      "HQ Tiên Sơn giảm 33% so với kỳ trước (60 → 40 tờ).",
      "2 chi cục phụ thuộc một người (người đó khai từ 80% số tờ đã gán): HQ Bắc Ninh (Mai), HQ Vinh (Bảo). Nên có người dự phòng khi nghỉ phép.",
      "Chưa ai được gán ở HQ Yên Phong (18 tờ) — các tờ này chưa tính KPI cho nhân viên nào.",
      "HQ Vinh có 10 tờ chưa gán nhân viên (37% số tờ tại chi cục).",
      "Có 1 chi cục có tờ khai kỳ trước nhưng kỳ này chưa có: HQ Hòa Lạc.",
    ]);
    expect(insights[0]).toMatchObject({ maHq: "18A3", action: "select" });
    expect(insights[3]).toMatchObject({ maHq: "18BE", action: "noStaff" });
    expect(insights[4]).toMatchObject({ maHq: "29PF", action: "noStaff" });
  });

  it("không có cùng kỳ trước thì không có nhận định tăng/giảm và prevTotal 0", () => {
    const offices = fixture().offices.map((item) => ({ ...item, prevDecls: 0 }));
    const { strip, insights } = buildHqOverview({ offices, previousOnly: [] });
    expect(strip.prevTotal).toBe(0);
    expect(insights.some((item) => item.kind === "up" || item.kind === "down" || item.kind === "gone")).toBe(false);
  });

  it("liệt kê tối đa 4 chi cục phụ thuộc rồi gộp phần còn lại", () => {
    const offices = Array.from({ length: 6 }, (_, i) => office(`0${i}AA`, `HQ ${i}`, 10, 0, [["Mai", 10]], 0));
    const dependent = buildHqOverview({ offices, previousOnly: [] }).insights.find((item) => item.kind === "dependent");
    expect(dependent.text).toBe(
      "6 chi cục phụ thuộc một người (người đó khai từ 80% số tờ đã gán): HQ 0 (Mai), HQ 1 (Mai), HQ 2 (Mai), HQ 3 (Mai) và 2 chi cục khác. Nên có người dự phòng khi nghỉ phép.",
    );
  });

  it("chi cục chưa ai được gán: liệt kê tối đa 4 rồi gộp phần còn lại", () => {
    const offices = Array.from({ length: 5 }, (_, i) => office(`0${i}BB`, `HQ ${i}`, 5 - i, 0, [], 5 - i));
    const item = buildHqOverview({ offices, previousOnly: [] }).insights.find((entry) => entry.kind === "noStaffAll");
    expect(item.text).toBe(
      "Chưa ai được gán ở HQ 0 (5 tờ), HQ 1 (4 tờ), HQ 2 (3 tờ), HQ 3 (2 tờ) và 1 chi cục khác — các tờ này chưa tính KPI cho nhân viên nào.",
    );
  });

  it("dữ liệu rỗng", () => {
    const result = buildHqOverview({ offices: [], previousOnly: [] });
    expect(result.rows).toEqual([]);
    expect(result.insights).toEqual([]);
    expect(result.strip.totalDecls).toBe(0);
  });
});
