import { describe, expect, it } from "vitest";

import {
  assignOwner,
  changeOwner,
  countMachines,
  displayTransmitTime,
  filterMachines,
  sortMachines,
  suggestedExternalNames,
} from "../src/components/ecus-machines/model/machineModel.js";

describe("machineModel (design 6.1)", () => {
  it("assignOwner([], 'A', '') -> một khoảng mở từ đầu", () => {
    expect(assignOwner([], "A", "")).toEqual([{ staffName: "A", effectiveFrom: "", effectiveTo: "" }]);
  });

  it("changeOwner: A kết thúc 2026-11-30, B từ 2026-12-01 mở", () => {
    expect(changeOwner([{ staffName: "A", effectiveFrom: "", effectiveTo: "" }], "B", "2026-12-01")).toEqual([
      { staffName: "A", effectiveFrom: "", effectiveTo: "2026-11-30" },
      { staffName: "B", effectiveFrom: "2026-12-01", effectiveTo: "" },
    ]);
  });

  it("changeOwner với ngày không sau ngày bắt đầu của người đang phụ trách: báo lỗi", () => {
    const owners = [{ staffName: "A", effectiveFrom: "2026-12-01", effectiveTo: "" }];
    expect(() => changeOwner(owners, "B", "2026-12-01")).toThrow("Ngày đổi phải sau ngày bắt đầu của người đang phụ trách.");
    expect(() => changeOwner(owners, "B", "2026-11-15")).toThrow("Ngày đổi phải sau ngày bắt đầu của người đang phụ trách.");
  });

  it("changeOwner giữ các khoảng đã kết thúc và qua đầu tháng 3 đúng lịch", () => {
    const owners = [
      { staffName: "X", effectiveFrom: "", effectiveTo: "2025-12-31" },
      { staffName: "A", effectiveFrom: "2026-01-01", effectiveTo: "" },
    ];
    expect(changeOwner(owners, "B", "2026-03-01")).toEqual([
      { staffName: "X", effectiveFrom: "", effectiveTo: "2025-12-31" },
      { staffName: "A", effectiveFrom: "2026-01-01", effectiveTo: "2026-02-28" },
      { staffName: "B", effectiveFrom: "2026-03-01", effectiveTo: "" },
    ]);
  });

  it("sortMachines: máy chờ quy đổi trước, rồi nhiều tờ khai 90 ngày trước", () => {
    const sorted = sortMachines([
      { pcName: "MRHOC", kind: "staff", declarations90: 628 },
      { pcName: "PG3-PC", kind: "external", declarations90: 4 },
      { pcName: "NEWPC", kind: "pending", declarations90: 12 },
      { pcName: "ZZ", kind: "pending", declarations90: 30 },
    ]);
    expect(sorted.map((machine) => machine.pcName)).toEqual(["ZZ", "NEWPC", "MRHOC", "PG3-PC"]);
  });

  it("countMachines đếm theo bốn loại", () => {
    expect(
      countMachines([{ kind: "staff" }, { kind: "shared" }, { kind: "external" }, { kind: "external" }, { kind: "pending" }]),
    ).toEqual({ staff: 1, shared: 1, external: 2, pending: 1, total: 5 });
  });

  it("filterMachines theo loại và tìm không dấu theo máy hoặc người", () => {
    const machines = [
      { pcName: "MRHOC", kind: "staff", currentOwner: "Nguyễn Văn Học", owners: [] },
      { pcName: "NEWPC", kind: "pending", suggestion: { kind: "staff", staffName: "Lê Thị Thanh" } },
    ];
    expect(filterMachines(machines, { kind: "pending" }).map((m) => m.pcName)).toEqual(["NEWPC"]);
    expect(filterMachines(machines, { q: "hoc" }).map((m) => m.pcName)).toEqual(["MRHOC"]);
    expect(filterMachines(machines, { q: "thanh" }).map((m) => m.pcName)).toEqual(["NEWPC"]);
  });

  it("suggestedExternalNames: chỉ máy chờ quy đổi được gợi ý là máy ngoài", () => {
    expect(
      suggestedExternalNames([
        { pcName: "A", kind: "pending", suggestion: { kind: "external" } },
        { pcName: "B", kind: "pending", suggestion: { kind: "staff", staffName: "X" } },
        { pcName: "C", kind: "external", suggestion: { kind: "" } },
      ]),
    ).toEqual(["A"]);
  });

  it("displayTransmitTime: dd/mm/yyyy hh:mm, bỏ giờ khi 00:00:00", () => {
    expect(displayTransmitTime("2026-12-01 16:10:33")).toBe("01/12/2026 16:10");
    expect(displayTransmitTime("2026-11-27 00:00:00")).toBe("27/11/2026");
    expect(displayTransmitTime("")).toBe("");
  });
});
