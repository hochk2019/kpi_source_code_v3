import { describe, expect, it } from "vitest";

import {
  buildAdjustmentRows,
  buildAdjustmentStrip,
  filterAdjustmentRows,
  parseAdjustmentsParams,
  writeAdjustmentsParams,
} from "@/components/reporting/adjustmentsViewModel.js";
import { sortRows } from "@/components/reporting/sortRows.js";

const BASE_ITEM = {
  id: "adj-positive",
  category: "support_misc",
  categoryLabel: "Hỗ trợ khách hàng",
  month: "2026-11",
  status: "approved",
  staffName: "Đào Lan",
  teamName: "Tổ 1",
  totalPoints: 2.5,
  quantity: 1,
  companyName: "Công ty Ánh Dương",
  taxCode: "0101234567",
  note: "Hỗ trợ thông quan đêm",
  createdAt: "2026-11-05T10:30:00.000Z",
  updatedAt: "2026-11-05T11:00:00.000Z",
  approvedBy: "tp.minh",
};

describe("adjustmentsViewModel — buildAdjustmentRows", () => {
  it("chuẩn hoá ngày dd/mm/yyyy, lý do, người duyệt và giữ dateRaw để sort", () => {
    const rows = buildAdjustmentRows([
      BASE_ITEM,
      {
        ...BASE_ITEM,
        id: "adj-fallback",
        note: "",
        createdAt: "",
        month: "2026-10",
        approvedBy: "",
        rejectedBy: "tp.hoa",
        status: "rejected",
        totalPoints: -1.25,
      },
    ]);

    expect(rows[0]).toMatchObject({
      id: "adj-positive",
      date: "05/11/2026",
      dateRaw: Date.parse("2026-11-05T10:30:00.000Z"),
      staffName: "Đào Lan",
      teamName: "Tổ 1",
      reason: "Hỗ trợ thông quan đêm",
      points: 2.5,
      status: "approved",
      approver: "tp.minh",
      categoryLabel: "Hỗ trợ khách hàng",
      companyName: "Công ty Ánh Dương",
    });

    expect(rows[1]).toMatchObject({
      id: "adj-fallback",
      date: "10/2026",
      dateRaw: Date.UTC(2026, 9, 1),
      reason: "Hỗ trợ khách hàng",
      approver: "tp.hoa",
    });
  });

  it("dateRaw sort được theo ngày thật qua sortRows dùng chung", () => {
    const rows = buildAdjustmentRows([
      { ...BASE_ITEM, id: "day-03", createdAt: "2026-11-03T10:30:00.000Z" },
      { ...BASE_ITEM, id: "day-05", createdAt: "2026-11-05T10:30:00.000Z" },
      { ...BASE_ITEM, id: "month-10", createdAt: "", month: "2026-10" },
    ]);

    expect(sortRows(rows, { key: "dateRaw", direction: "desc" }).map((row) => row.id)).toEqual([
      "day-05",
      "day-03",
      "month-10",
    ]);
    expect(sortRows(rows, { key: "dateRaw", direction: "asc" }).map((row) => row.id)).toEqual([
      "month-10",
      "day-03",
      "day-05",
    ]);
  });

  it("nhận cả tên field người duyệt camelCase/snake_case còn sống sót từ raw row", () => {
    const rows = buildAdjustmentRows([
      { ...BASE_ITEM, id: "snake-approved", approvedBy: "", approved_by: "tp.snake" },
      { ...BASE_ITEM, id: "reviewed", approvedBy: "", approved_by: "", reviewedBy: "tp.review" },
      { ...BASE_ITEM, id: "snake-rejected", status: "rejected", approvedBy: "", rejected_by: "tp.reject" },
    ]);

    expect(rows.map((row) => row.approver)).toEqual(["tp.snake", "tp.review", "tp.reject"]);
  });
});

describe("adjustmentsViewModel — buildAdjustmentStrip", () => {
  it("tính tổng cộng/trừ chỉ trên phiếu approved và đếm approved/pending từ rows thật", () => {
    const strip = buildAdjustmentStrip([
      { id: "positive", status: "approved", points: 2.5 },
      { id: "negative", status: "approved", points: -1.25 },
      { id: "zero", status: "approved", points: 0 },
      { id: "pending", status: "pending", points: 4 },
      { id: "rejected", status: "rejected", points: -3 },
    ]);

    expect(strip).toEqual({
      totalPositive: 2.5,
      totalNegative: 1.25,
      approvedCount: 3,
      pendingCount: 1,
    });
  });
});

describe("adjustmentsViewModel — filterAdjustmentRows", () => {
  const rows = [
    {
      id: "lan",
      staffName: "Đào Lan",
      teamName: "Tổ 1",
      reason: "Hỗ trợ thông quan đêm",
      companyName: "Công ty Ánh Dương",
      categoryLabel: "Hỗ trợ khách hàng",
      status: "approved",
    },
    {
      id: "binh",
      staffName: "Trần Bình",
      teamName: "Tổ 2",
      reason: "Khiếu nại cước",
      companyName: "Công ty Bình Minh",
      categoryLabel: "Khiếu nại",
      status: "pending",
    },
    {
      id: "hoa",
      staffName: "Hoa",
      teamName: "Tổ 1",
      reason: "Điều chỉnh sai số",
      companyName: "Công ty Ánh Dương",
      categoryLabel: "Sai sót",
      status: "rejected",
    },
  ];

  it("search không dấu, không phân biệt hoa thường trên nhân viên/lý do/công ty/hạng mục", () => {
    expect(filterAdjustmentRows(rows, { query: "dao" }).map((row) => row.id)).toEqual(["lan"]);
    expect(filterAdjustmentRows(rows, { query: "THONG QUAN DEM" }).map((row) => row.id)).toEqual(["lan"]);
    expect(filterAdjustmentRows(rows, { query: "anh duong" }).map((row) => row.id)).toEqual(["lan", "hoa"]);
    expect(filterAdjustmentRows(rows, { query: "sai sot" }).map((row) => row.id)).toEqual(["hoa"]);
  });

  it("lọc trạng thái, tổ đội và kết hợp được với search", () => {
    expect(filterAdjustmentRows(rows, { status: "pending" }).map((row) => row.id)).toEqual(["binh"]);
    expect(filterAdjustmentRows(rows, { team: "Tổ 1" }).map((row) => row.id)).toEqual(["lan", "hoa"]);
    expect(
      filterAdjustmentRows(rows, { query: "dieu chinh", status: "rejected", team: "Tổ 1" }).map((row) => row.id),
    ).toEqual(["hoa"]);
  });
});

describe("adjustmentsViewModel — URL params", () => {
  it("đọc q/status/team/sort hợp lệ từ query string", () => {
    expect(
      parseAdjustmentsParams("?tab=reports&view=adjustments&q=lan&status=pending&team=T%E1%BB%95%201&sort=points:asc"),
    ).toEqual({
      query: "lan",
      status: "pending",
      team: "Tổ 1",
      sort: { key: "points", direction: "asc" },
      errBy: "staff",
    });
  });

  it("param sai hoặc thiếu rơi về mặc định an toàn", () => {
    expect(parseAdjustmentsParams("?q=&status=unknown&team=&sort=unknown:up&errBy=bad")).toEqual({
      query: "",
      status: "all",
      team: "all",
      sort: { key: "dateRaw", direction: "desc" },
      errBy: "staff",
    });
  });

  it("đọc errBy=team từ query string (spec report-adjustments-stats)", () => {
    expect(parseAdjustmentsParams("?errBy=team").errBy).toBe("team");
  });

  it("ghi params giữ các param khác và xoá giá trị mặc định để URL sạch", () => {
    const written = writeAdjustmentsParams("?tab=reports&view=adjustments&q=old", {
      query: "lan",
      status: "pending",
      team: "Tổ 1",
      sort: { key: "points", direction: "asc" },
    });
    const params = new URLSearchParams(written);

    expect(params.get("tab")).toBe("reports");
    expect(params.get("view")).toBe("adjustments");
    expect(params.get("q")).toBe("lan");
    expect(params.get("status")).toBe("pending");
    expect(params.get("team")).toBe("Tổ 1");
    expect(params.get("sort")).toBe("points:asc");

    const clean = writeAdjustmentsParams(written, {
      query: "",
      status: "all",
      team: "all",
      sort: { key: "dateRaw", direction: "desc" },
    });
    const cleanParams = new URLSearchParams(clean);
    expect(cleanParams.get("q")).toBeNull();
    expect(cleanParams.get("status")).toBeNull();
    expect(cleanParams.get("team")).toBeNull();
    expect(cleanParams.get("sort")).toBeNull();
    expect(cleanParams.get("view")).toBe("adjustments");
  });
});
