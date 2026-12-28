import { describe, expect, it } from "vitest";

import { buildDetail } from "../../server-v4/src/modules/mst-assignments/mstDetail.ts";

// mst-assignment-periods A6 (design 4.5): buildDetail là hàm thuần — đầu vào literal, `today` truyền tay.
const TODAY = "2026-11-28";
const MST = "0101234567";

const periodRow = (overrides = {}) => ({
  mst: MST,
  company: "Công ty A",
  person_import: "Hương",
  person_export: "Minh",
  team: "Tổ 1",
  effective_from: "2026-01-01",
  effective_to: "2026-06-30",
  status: "assigned",
  origin: "manual",
  created_at: "2026-01-01 08:00:00+00",
  agency: null,
  ...overrides,
});

const P1 = periodRow();
const P2 = periodRow({
  company: "Công ty A",
  person_import: "Mai",
  person_export: "",
  team: "Tổ 2",
  effective_from: "2026-07-15",
  effective_to: "",
  status: "partial",
  created_at: "2026-07-15 08:00:00+00",
});

const declarationRow = (overrides = {}) => ({
  declared_at: "2026-02-01",
  is_export: false,
  staff: "Hương",
  agency: "",
  company: "",
  ...overrides,
});

const detailInput = (overrides = {}) => ({
  periods: [P1, P2],
  declarations: [],
  history: [],
  roster: [
    { full_name: "Hương", team_name: "Tổ 1" },
    { full_name: "Minh", team_name: "Tổ 1" },
    { full_name: "Mai", team_name: "Tổ 2" },
  ],
  today: TODAY,
  ...overrides,
});

describe("buildDetail (mst-assignment-periods A6)", () => {
  it("đổi tên hiển thị vẫn giữ tên gốc khi đối chiếu trước khi sửa phân công", () => {
    const detail = buildDetail(detailInput({ periods: [{ ...P2, displayCompany: "Tên mới" }] }));
    expect(detail.company).toBe("Tên mới");
    expect(detail.periods[0].company).toBe(P2.company);
  });
  it("chỉ dịch vụ đổi cảnh báo theo tờ còn hiệu lực, không tạo giai đoạn giả", () => {
    const profile = { ...P1, profileOnly: true, serviceOnly: true };
    const input = detailInput({ periods: [profile] });
    expect(buildDetail(input)).toMatchObject({ state: "not_required", periods: [], mst: P1.mst });
    expect(buildDetail({ ...input, declarations: [declarationRow()] })).toMatchObject({ state: "review", periods: [] });
    const assigned = detailInput({ periods: [{ ...P1, serviceOnly: true }], declarations: [declarationRow()] });
    expect(buildDetail(assigned)).toMatchObject({ state: "review", periods: [{ person_import: P1.person_import }] });
  });
  it("đếm total, unassigned và mismatch của tờ khai import trong P1", () => {
    const result = buildDetail(
      detailInput({
        declarations: [
          declarationRow({ declared_at: "2026-02-01", staff: "Hương" }),
          declarationRow({ declared_at: "2026-02-02", staff: "" }),
          declarationRow({ declared_at: "2026-02-03", staff: "Lê Thị Mai" }),
        ],
      }),
    );

    const p1 = result.periods.find((period) => period.effective_from === "2026-01-01");
    expect(p1.declarations).toEqual({ total: 3, unassigned: 1, mismatch: 1 });
  });

  it("tờ khai export trong giai đoạn không có người export không tính mismatch", () => {
    const result = buildDetail(
      detailInput({
        declarations: [declarationRow({ declared_at: "2026-08-01", is_export: true, staff: "Ai đó" })],
      }),
    );

    const p2 = result.periods.find((period) => period.effective_from === "2026-07-15");
    expect(p2.declarations).toEqual({ total: 1, unassigned: 0, mismatch: 0 });
  });

  it("liệt kê khoảng trống giữa hai giai đoạn khi khoảng đó có tờ khai", () => {
    const result = buildDetail(
      detailInput({
        declarations: [declarationRow({ declared_at: "2026-07-05", staff: "Ai đó" })],
      }),
    );

    expect(result.gaps).toEqual([{ from: "2026-07-01", to: "2026-07-14", declarations: 1 }]);
  });

  it("liệt kê khoảng trống trước giai đoạn đầu tiên với biên from rỗng", () => {
    const result = buildDetail(
      detailInput({
        declarations: [declarationRow({ declared_at: "2025-11-11", staff: "Ai đó" })],
      }),
    );

    expect(result.gaps).toEqual([{ from: "", to: "2025-12-31", declarations: 1 }]);
  });

  it("không liệt kê khoảng trống khi khoảng đó không có tờ khai", () => {
    const result = buildDetail(detailInput());

    expect(result.gaps).toEqual([]);
  });

  it("liệt kê khoảng trống sau giai đoạn cuối đã kết thúc với biên to rỗng", () => {
    const endedP2 = periodRow({
      person_import: "Mai",
      person_export: "",
      team: "Tổ 2",
      effective_from: "2026-07-15",
      effective_to: "2026-08-31",
      status: "partial",
    });
    const result = buildDetail(
      detailInput({
        periods: [P1, endedP2],
        declarations: [declarationRow({ declared_at: "2026-09-20", staff: "Ai đó" })],
      }),
    );

    expect(result.gaps).toEqual([{ from: "2026-09-01", to: "", declarations: 1 }]);
  });

  it("trả đúng shape design 4.5: giai đoạn mới nhất trước, agency, suggested và history", () => {
    const historyEntry = {
      id: "mst-evt-1", mst: MST, field: "person_import", from: "", to: "Mai",
      actor: "admin", timestamp: "2026-11-24T03:10:00.000Z", type: "update", rowKey: "0101234567__2026-07-15__",
    };
    const boundP2 = {
      ...P2,
      company: "Công ty mới",
      agency: { agents: ["Đại lý A"], company: "Công ty binding" },
    };
    const result = buildDetail(
      detailInput({
        periods: [P1, boundP2],
        declarations: [
          declarationRow({ declared_at: "2026-07-05", agency: " Đại lý A ", company: " Công ty Playwright " }),
          declarationRow({ declared_at: "2026-07-06", agency: "Đại lý A", company: "Công ty Playwright" }),
          declarationRow({ declared_at: "2026-07-07", agency: "Đại lý B", company: "Công ty Khác" }),
          declarationRow({ declared_at: "2026-07-08", agency: " ", company: " " }),
        ],
        history: [historyEntry],
      }),
    );

    expect(result.mst).toBe(MST);
    expect(result.company).toBe("Công ty mới");
    expect(result.state).toBe("partial");
    expect(result.missing).toBe("export");
    expect(result.periods.map((period) => period.effective_from)).toEqual(["2026-07-15", "2026-01-01"]);
    expect(result.periods[0]).toEqual({
      mst: MST,
      company: "Công ty mới",
      person_import: "Mai",
      person_export: "",
      team: "Tổ 2",
      effective_from: "2026-07-15",
      effective_to: "",
      status: "partial",
      origin: "manual",
      declarations: { total: 0, unassigned: 0, mismatch: 0 },
    });
    expect(result.agency).toEqual({ agents: ["Đại lý A"], company: "Công ty binding" });
    expect(result.suggested).toEqual({ agency: "Đại lý A", company: "Công ty Playwright" });
    expect(result.history).toEqual([historyEntry]);
  });
});
