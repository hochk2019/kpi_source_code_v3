import { describe, expect, it } from "vitest";
import * as fc from "fast-check";

import {
  REPORT_EXPORT_EMPTY_MESSAGE,
  buildReportExportDataset,
  buildReportExportFileName,
  describeReportExportScope,
  resolveReportExportBlockReason,
} from "@/components/reporting/reportViewerExportModel.js";

const LAN = {
  key: "lan",
  name: "Lan",
  teamLabel: "Tổ Xanh",
  stats: { decls: 2, kpi: 5.556, import: 1, export: 1, items: 12, licenses: 3, co: 1, coLines: 4 },
  licenseSummary: "GP01, GP02",
  rows: [
    {
      date: "2026-03-05",
      so_tk: "10234567890",
      loai_hinh: "A11",
      isExport: false,
      num_items: 10,
      licenses: 2,
      hasCO: true,
      coLineCount: 3,
      licenseSummary: "GP01",
      kpi: 3.5,
      mst: "0101234567",
      cong_ty: "Công ty A",
    },
    { date: "2026-03-20", so_tk: "30111111111", loai_hinh: "B11", isExport: true, num_items: 2, kpi: 2.055 },
  ],
};
const MINH = {
  key: "minh",
  name: "Minh",
  teamLabel: "Tổ Đỏ",
  stats: { decls: 1, kpi: 1, import: 1, export: 0 },
  rows: [{ date: "2026-03-07", so_tk: "10999999999", kpi: 1 }],
};
const TEAM_XANH = { key: "xanh", name: "Tổ Xanh", stats: { decls: 2, kpi: 5.55 }, rows: [{ ...LAN.rows[0], nhan_vien: "Lan" }] };
const REPORT = { range: { from: "2026-03-01", to: "2026-03-31" }, summary: { decls: 3 } };

describe("buildReportExportDataset", () => {
  it("xuất toàn bộ nhân viên đang lọc kèm cột tiếng Việt và dòng chi tiết", () => {
    const dataset = buildReportExportDataset({ report: REPORT, scope: "staff", staffList: [LAN, MINH] });

    expect(dataset.range).toEqual({ from: "2026-03-01", to: "2026-03-31" });
    expect(dataset.summary.columns.map((c) => c.header)).toEqual([
      "Nhân viên", "Tổ đội", "Tờ khai", "Điểm KPI", "Nhập", "Xuất",
      "Mục hàng", "Số GP", "Tờ khai C/O", "Dòng C/O", "Mã giấy phép",
    ]);
    expect(dataset.summary.rows[0]).toEqual(["Lan", "Tổ Xanh", 2, 5.56, 1, 1, 12, 3, 1, 4, "GP01, GP02"]);
    expect(dataset.summary.rows).toHaveLength(2);
    expect(dataset.detail.rows).toHaveLength(3);
    expect(dataset.detail.columns.find((c) => c.header === "Ngày").type).toBe("date");
    expect(dataset.detail.rows[0].slice(0, 6)).toEqual(["05/03/2026", "10234567890", "Lan", "Tổ Xanh", "A11", "Nhập"]);
    expect(dataset.detail.rows[1][5]).toBe("Xuất");
  });

  it("chỉ xuất nhân viên đang chọn và bỏ cột đang ẩn", () => {
    const dataset = buildReportExportDataset({
      report: REPORT,
      scope: "staff",
      staffList: [LAN, MINH],
      activeStaff: MINH,
      columnVisibility: { items: false, licenses: false, co: false, coLines: false, licenseCodes: false },
    });

    expect(dataset.summary.rows).toEqual([["Minh", "Tổ Đỏ", 1, 1, 1, 0]]);
    expect(dataset.detail.columns.map((c) => c.header)).toEqual([
      "Ngày", "Số tờ khai", "Nhân viên", "Tổ đội", "Loại hình", "Nhập/Xuất", "Điểm KPI", "MST", "Công ty",
    ]);
    expect(dataset.detail.rows).toEqual([["07/03/2026", "10999999999", "Minh", "Tổ Đỏ", "", "Nhập", 1, "", ""]]);
  });

  it("phạm vi tổ đội dùng tên tổ và nhân viên của từng dòng", () => {
    const dataset = buildReportExportDataset({ report: REPORT, scope: "team", teamList: [TEAM_XANH] });

    expect(dataset.summary.columns[0].header).toBe("Tổ đội");
    expect(dataset.summary.rows[0].slice(0, 2)).toEqual(["Tổ Xanh", 2]);
    expect(dataset.detail.rows[0].slice(2, 4)).toEqual(["Lan", "Tổ Xanh"]);
  });
});

describe("buildReportExportFileName", () => {
  it("đặt tên theo kỳ dd-mm-yyyy", () => {
    expect(buildReportExportFileName({ from: "2026-03-01", to: "2026-03-31" }, "xlsx")).toBe(
      "bao-cao-kpi-01-03-2026-31-03-2026.xlsx",
    );
    expect(buildReportExportFileName({ from: "", to: "" }, "csv")).toBe("bao-cao-kpi-tat-ca.csv");
  });

  it("mọi kỳ hợp lệ cho tên file đúng mẫu và giữ đúng ngày (property)", () => {
    const day = fc.date({
      min: new Date(Date.UTC(2000, 0, 1)),
      max: new Date(Date.UTC(2099, 11, 31)),
      noInvalidDate: true,
    });
    const iso = (d) => d.toISOString().slice(0, 10);
    const ddmmyyyy = (d) => iso(d).split("-").reverse().join("-");
    fc.assert(
      fc.property(day, day, fc.constantFrom("xlsx", "csv", "pdf"), (a, b, ext) => {
        const name = buildReportExportFileName({ from: iso(a), to: iso(b) }, ext);
        expect(name).toBe(`bao-cao-kpi-${ddmmyyyy(a)}-${ddmmyyyy(b)}.${ext}`);
        expect(name).toMatch(/^bao-cao-kpi-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}-\d{4}\.(xlsx|csv|pdf)$/);
      }),
    );
  });
});

describe("resolveReportExportBlockReason / describeReportExportScope", () => {
  it("khóa khi rỗng, đang tải hoặc lỗi", () => {
    const empty = buildReportExportDataset({ report: REPORT, staffList: [] });
    const full = buildReportExportDataset({ report: REPORT, staffList: [LAN] });

    expect(resolveReportExportBlockReason({ summary: { decls: 0 }, dataset: empty })).toBe(REPORT_EXPORT_EMPTY_MESSAGE);
    expect(resolveReportExportBlockReason({ summary: { decls: 3 }, dataset: empty })).toBe(REPORT_EXPORT_EMPTY_MESSAGE);
    expect(resolveReportExportBlockReason({ reportLoading: true, summary: {}, dataset: empty })).toMatch(/đang tải/i);
    expect(resolveReportExportBlockReason({ reportError: "boom", summary: { decls: 3 }, dataset: full })).toMatch(/boom/);
    expect(resolveReportExportBlockReason({ summary: { decls: 3 }, dataset: full })).toBe("");
  });

  it("mô tả kỳ và phạm vi cho bản in", () => {
    expect(describeReportExportScope({ range: REPORT.range, scope: "staff", activeStaff: LAN })).toBe(
      "Kỳ báo cáo: 01/03/2026 – 31/03/2026 · Nhân viên: Lan",
    );
    expect(describeReportExportScope({ range: { from: "", to: "" }, scope: "team" })).toBe(
      "Kỳ báo cáo: toàn bộ thời gian · Tất cả tổ đội",
    );
  });
});
