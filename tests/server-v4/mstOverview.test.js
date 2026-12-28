import { describe, expect, it } from "vitest";

import { buildOverview } from "../../server-v4/src/modules/mst-assignments/mstOverview.ts";

// mst-assignment-periods A5 (design 4.4): buildOverview là hàm thuần — đầu vào literal, `today` truyền tay.
const TODAY = "2026-11-28";

const periodRow = (overrides = {}) => ({
  mst: "0100000001",
  company: "Công ty A",
  person_import: "Nguyễn Thị Hương",
  person_export: "Trần Văn Minh",
  team: "Tổ 1",
  effective_from: "2026-01-01",
  effective_to: "",
  status: "assigned",
  origin: "manual",
  created_at: "2026-01-01 08:00:00+00",
  agency: null,
  ...overrides,
});

const emptyOverview = (overrides = {}) => ({
  periods: [],
  declarationStats: [],
  lastEvents: [],
  unassignedDeclarations: 0,
  unknownTaxCodes: 0,
  today: TODAY,
  ...overrides,
});

describe("buildOverview (mst-assignment-periods A5)", () => {
  it("hiển thị tên mới và viết tắt cùng MST mà không sửa giai đoạn", () => {
    const period = periodRow({ displayCompany: "Tên mới", shortName: "TM" });
    const result = buildOverview(emptyOverview({ periods: [period] }));
    expect(result.items[0]).toMatchObject({ company: "Tên mới", shortName: "TM" });
    expect(period.company).toBe("Công ty A");
  });
  it("chỉ dịch vụ tách khỏi chờ gán, có tờ thì cảnh báo, giữ nguyên giai đoạn", () => {
    const periods = [
      periodRow({ serviceOnly: true, person_import: "", person_export: "" }),
      periodRow({ mst: "0100000002", serviceOnly: true }),
      periodRow({ mst: "0100000003", person_import: "", person_export: "" }),
      periodRow({ mst: "0100000004", serviceOnly: true, profileOnly: true }),
    ];
    const input = emptyOverview({ periods, declarationStats: [{ mst: "0100000002", total: 1, unassigned: 0 }] });
    const before = structuredClone(input);
    const result = buildOverview(input);
    expect(result.items.map(item => item.state)).toEqual(["not_required", "review", "pending", "not_required"]);
    expect(result.counts).toMatchObject({ total: 4, pending: 1, not_required: 2, review: 1 });
    expect(result.items[1].current.person_import).toBe(periods[1].person_import);
    expect(result.items[3]).toMatchObject({ periodCount: 0, latest: null, current: null });
    expect(input).toEqual(before);
  });
  it("ba MST assigned/pending/expired: đúng state từng MST và counts khớp", () => {
    const result = buildOverview(
      emptyOverview({
        // Cố tình không theo thứ tự MST để kiểm tra sắp xếp.
        periods: [
          periodRow({
            mst: "0100000003",
            company: "Công ty C",
            effective_from: "2026-01-01",
            effective_to: "2026-06-30",
          }),
          periodRow({ mst: "0100000001" }),
          periodRow({
            mst: "0100000002",
            company: "Công ty B",
            person_import: "",
            person_export: "",
            team: "",
            effective_from: "",
            effective_to: "",
            origin: "import",
          }),
        ],
      }),
    );

    expect(result.items.map((item) => item.mst)).toEqual(["0100000001", "0100000002", "0100000003"]);
    expect(result.items.map((item) => item.state)).toEqual(["assigned", "pending", "expired"]);
    expect(result.counts).toEqual({ total: 3, assigned: 1, partial: 0, pending: 1, expired: 1, conflict: 0, not_required: 0, review: 0 });
    expect(result.unassignedDeclarations).toBe(0);
    expect(result.unknownTaxCodes).toBe(0);
    expect(result.today).toBe(TODAY);
  });

  it("item của MST assigned đúng shape design 4.4: current/latest 5 trường, company của giai đoạn mới nhất", () => {
    const result = buildOverview(
      emptyOverview({
        periods: [
          periodRow({
            agency: { agents: ["Đại lý A", "Đại lý B"], company: "Công ty binding khác" },
          }),
        ],
        declarationStats: [
          { mst: "0100000001", total: 12, unassigned: 3, first_date: "2026-01-05", last_date: "2026-11-20" },
        ],
        lastEvents: [{ mst: "0100000001", occurred_at: "2026-11-20T08:00:00.000Z", actor_username: "admin" }],
        unassignedDeclarations: 24,
        unknownTaxCodes: 7,
      }),
    );

    expect(result.items).toEqual([
      {
        mst: "0100000001",
        company: "Công ty A",
        state: "assigned",
        missing: null,
        current: {
          effective_from: "2026-01-01",
          effective_to: "",
          person_import: "Nguyễn Thị Hương",
          person_export: "Trần Văn Minh",
          team: "Tổ 1",
        },
        latest: {
          effective_from: "2026-01-01",
          effective_to: "",
          person_import: "Nguyễn Thị Hương",
          person_export: "Trần Văn Minh",
          team: "Tổ 1",
        },
        periodCount: 1,
        origin: "manual",
        lastChangedAt: "2026-11-20T08:00:00.000Z",
        lastChangedBy: "admin",
        agency: { agents: ["Đại lý A", "Đại lý B"], company: "Công ty binding khác" },
        declarations: { total: 12, unassigned: 3, firstDate: "2026-01-05", lastDate: "2026-11-20" },
      },
    ]);
    expect(result.unassignedDeclarations).toBe(24);
    expect(result.unknownTaxCodes).toBe(7);
  });

  it("MST có hai giai đoạn chồng ngày: state conflict", () => {
    const result = buildOverview(
      emptyOverview({
        periods: [
          periodRow({ effective_from: "2026-01-01", effective_to: "2026-06-30" }),
          periodRow({ effective_from: "2026-06-01", effective_to: "", created_at: "2026-02-01 08:00:00+00" }),
        ],
      }),
    );

    expect(result.items[0].state).toBe("conflict");
    expect(result.items[0].periodCount).toBe(2);
    expect(result.counts.conflict).toBe(1);
  });

  it("MST không có tờ khai: declarations về 0 và ngày null", () => {
    const result = buildOverview(emptyOverview({ periods: [periodRow()] }));

    expect(result.items[0].declarations).toEqual({ total: 0, unassigned: 0, firstDate: null, lastDate: null });
  });

  it("MST không có sự kiện: lastChangedAt và lastChangedBy null", () => {
    const result = buildOverview(emptyOverview({ periods: [periodRow()] }));

    expect(result.items[0].lastChangedAt).toBeNull();
    expect(result.items[0].lastChangedBy).toBeNull();
  });

  it("origin lấy theo giai đoạn có created_at sớm nhất, company theo giai đoạn bắt đầu muộn nhất", () => {
    const result = buildOverview(
      emptyOverview({
        periods: [
          // Giai đoạn bắt đầu sớm nhưng TẠO sau (origin manual).
          periodRow({ effective_from: "2026-01-01", effective_to: "2026-06-30", created_at: "2026-06-01 08:00:00+00", company: "Công ty cũ" }),
          // Giai đoạn bắt đầu muộn nhưng TẠO trước (origin import).
          periodRow({
            effective_from: "2026-07-01",
            effective_to: "",
            created_at: "2026-01-01 08:00:00+00",
            company: "Công ty mới",
            origin: "import",
          }),
        ],
      }),
    );

    expect(result.items[0].origin).toBe("import");
    expect(result.items[0].company).toBe("Công ty mới");
  });

  it("MST hết giai đoạn: current null, latest vẫn có; thiếu một chiều: state partial kèm missing", () => {
    const result = buildOverview(
      emptyOverview({
        periods: [
          periodRow({ mst: "0100000003", effective_from: "2026-01-01", effective_to: "2026-06-30" }),
          periodRow({ mst: "0100000004", person_export: "" }),
        ],
      }),
    );

    const expired = result.items.find((item) => item.mst === "0100000003");
    expect(expired.state).toBe("expired");
    expect(expired.current).toBeNull();
    expect(expired.latest).not.toBeNull();

    const partial = result.items.find((item) => item.mst === "0100000004");
    expect(partial.state).toBe("partial");
    expect(partial.missing).toBe("export");
    expect(result.counts).toEqual({ total: 2, assigned: 0, partial: 1, pending: 0, expired: 1, conflict: 0, not_required: 0, review: 0 });
  });

  it("agency null khi MST không có binding; company của binding không ghi đè company giai đoạn", () => {
    const result = buildOverview(
      emptyOverview({
        periods: [
          periodRow({
            mst: "0100000005",
            company: "Công ty theo giai đoạn",
            agency: { agents: [], company: "Công ty theo binding" },
          }),
        ],
      }),
    );

    expect(result.items[0].company).toBe("Công ty theo giai đoạn");
    expect(result.items[0].agency).toEqual({ agents: [], company: "Công ty theo binding" });
  });

  it("sự kiện của MST khác không lọt vào item; thống kê tờ khai của MST khác không lọt vào item", () => {
    const result = buildOverview(
      emptyOverview({
        periods: [periodRow({ mst: "0100000001" })],
        declarationStats: [{ mst: "0999999999", total: 5, unassigned: 2, first_date: "2026-01-01", last_date: "2026-02-01" }],
        lastEvents: [{ mst: "0999999999", occurred_at: "2026-11-01T00:00:00.000Z", actor_username: "someone" }],
      }),
    );

    expect(result.items[0].declarations).toEqual({ total: 0, unassigned: 0, firstDate: null, lastDate: null });
    expect(result.items[0].lastChangedAt).toBeNull();
    expect(result.items[0].lastChangedBy).toBeNull();
  });

  it("hàm thuần: không thay đổi đầu vào", () => {
    const input = emptyOverview({
      periods: [periodRow({ agency: { agents: ["Đại lý A"], company: "Công ty binding" } })],
    });
    const snapshot = JSON.parse(JSON.stringify(input));

    buildOverview(input);

    expect(input).toEqual(snapshot);
  });
});
