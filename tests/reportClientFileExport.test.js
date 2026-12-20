// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

import { buildReportExportDataset } from "@/components/reporting/reportViewerExportModel.js";
import {
  REPORT_PRINT_CLASS,
  XLSX_MIME,
  buildReportCsv,
  buildReportWorkbook,
  downloadReportCsv,
  downloadReportXlsx,
  printReport,
  toExcelDateSerial,
} from "@/lib/reportExport/clientFileExport.js";

// Dataset tối thiểu qua seam buildReportExportDataset (rows:1 model) — một nhân viên, hai tờ khai.
const STAFF = {
  key: "lan",
  name: "Lan",
  teamLabel: "Tổ Xanh",
  stats: { decls: 2, kpi: 5.5, import: 1, export: 1, items: 1234, licenses: 0, co: 0, coLines: 0 },
  licenseSummary: "",
  rows: [
    { date: "2026-03-05", so_tk: "10234567890", loai_hinh: "A11", kpi: 3.5, cong_ty: 'Công ty "A", chi nhánh 1' },
    { date: "2026-03-20", so_tk: "30111111111", isExport: true, kpi: -1.5, cong_ty: "=HYPERLINK(1)" },
  ],
};
const REPORT = {
  range: { from: "2026-03-01", to: "2026-03-31" },
  rules: { name: "Bộ quy tắc 2026" },
  summary: { decls: 3, kpi: 5.5, import: 1, export: 2 },
  staff: { list: [STAFF] },
  teams: { list: [] },
};
const DATASET = buildReportExportDataset({
  report: REPORT,
  view: "staff",
  staffRows: [
    { key: "lan", name: "Lan", team: "Tổ Xanh", teamNames: ["Tổ Xanh"], decls: 2, items: 1234, kpi: 5, adjust: 0.5, total: 5.5, companies: 1, rank: 1, move: null, vsTeam: null },
  ],
  exportedAt: "09/12/2026 10:30",
});

function readBlobBytes(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

function roundTrip(workbook) {
  return XLSX.read(XLSX.write(workbook, { bookType: "xlsx", type: "array" }), { type: "array" });
}

describe("toExcelDateSerial", () => {
  it("đổi dd/mm/yyyy sang số ngày Excel, bỏ qua ngày không hợp lệ", () => {
    expect(XLSX.SSF.format("dd/mm/yyyy", toExcelDateSerial("05/03/2026"))).toBe("05/03/2026");
    expect(toExcelDateSerial("31/02/2026")).toBeNull();
    expect(toExcelDateSerial("2026-03")).toBeNull();
  });
});

describe("buildReportWorkbook", () => {
  it("workbook có các sheet của dataset đúng thứ tự", () => {
    const workbook = roundTrip(buildReportWorkbook(XLSX, DATASET));
    expect(workbook.SheetNames).toEqual(DATASET.sheets.map((sheet) => sheet.name));
    expect(workbook.SheetNames[0]).toBe("Tổng quan");
    expect(workbook.SheetNames).toContain("Theo nhân viên");
    expect(workbook.SheetNames).toContain("Tờ khai");
  });

  it('hàng tiêu đề của "Tổng quan" nằm ở hàng thứ sáu (4 preface + 1 trống)', () => {
    const workbook = roundTrip(buildReportWorkbook(XLSX, DATASET));
    const overview = workbook.Sheets["Tổng quan"];
    const rows = XLSX.utils.sheet_to_json(overview, { header: 1, raw: false });
    expect(rows[0][0]).toBe("Báo cáo KPI");
    expect(rows[1][0]).toBe("Kỳ báo cáo");
    expect(rows[2][0]).toBe("Bộ quy tắc");
    expect(rows[3][0]).toBe("Xuất lúc");
    // Hàng 6 (index 5) là header của bảng.
    expect(rows[5].slice(0, 2)).toEqual(["Chỉ tiêu", "Giá trị"]);
    expect(rows[6][0]).toBe("Tổng tờ khai");
  });

  it("auto-filter chỉ phủ vùng bảng, không phủ preface", () => {
    const workbook = roundTrip(buildReportWorkbook(XLSX, DATASET));
    const overview = workbook.Sheets["Tổng quan"];
    expect(overview["!autofilter"].ref).toMatch(/^A6:/);
  });

  it("ô số và ô ngày giữ đúng kiểu trong sheet dữ liệu", () => {
    const workbook = roundTrip(buildReportWorkbook(XLSX, DATASET));
    const decls = workbook.Sheets["Tờ khai"];
    const rows = XLSX.utils.sheet_to_json(decls, { header: 1, raw: false });
    expect(rows[0][0]).toBe("Ngày");
    // Sheet không preface: header ở hàng 1, dữ liệu từ hàng 2.
    expect(decls.A2).toMatchObject({ t: "n", w: "05/03/2026" });
    expect(rows[2]).toContain("=HYPERLINK(1)");
  });
});

describe("buildReportCsv", () => {
  it("CSV bắt đầu bằng BOM và header của bảng theo view", () => {
    const csv = buildReportCsv(DATASET.csv.table);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const firstLine = csv.slice(1).split("\r\n")[0];
    // view staff -> bảng "Theo nhân viên" với cột đầu là Hạng.
    expect(firstLine.startsWith("Hạng,")).toBe(true);
  });

  it("escape dấu phẩy, ngoặc kép và chặn CSV injection", () => {
    const table = {
      columns: [
        { header: "Tên", type: "text" },
        { header: "Ghi chú", type: "text" },
      ],
      rows: [
        ['Công ty "A", chi nhánh 1', "bình thường"],
        ["=HYPERLINK(1)", "+cmd"],
      ],
    };
    const csv = buildReportCsv(table);
    expect(csv).toContain('"Công ty ""A"", chi nhánh 1"');
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain("'+cmd");
  });
});

describe("downloadReportCsv", () => {
  it("tải bảng csv của view đang xem (dataset.csv.table)", async () => {
    const download = vi.fn();
    downloadReportCsv(DATASET, "bao-cao-kpi-nhan-vien.csv", { download });
    expect(download).toHaveBeenCalledTimes(1);
    const [blob, fileName] = download.mock.calls[0];
    expect(fileName).toBe("bao-cao-kpi-nhan-vien.csv");
    const bytes = await readBlobBytes(blob);
    // BOM UTF-8 là 3 byte EF BB BF đầu file (TextDecoder tự loại BOM khi decode nên kiểm byte thô).
    expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder("utf-8").decode(bytes);
    expect(text.split("\r\n")[0].startsWith("Hạng,")).toBe(true);
  });
});

describe("downloadReportXlsx", () => {
  it("ghi workbook nhiều sheet và tải đúng tên file", async () => {
    const download = vi.fn();
    await downloadReportXlsx(DATASET, "bao-cao-kpi-test.xlsx", { download });
    expect(download).toHaveBeenCalledTimes(1);
    const [blob, fileName] = download.mock.calls[0];
    expect(fileName).toBe("bao-cao-kpi-test.xlsx");
    expect(blob.type).toBe(XLSX_MIME);
    const bytes = await readBlobBytes(blob);
    const workbook = XLSX.read(bytes, { type: "array" });
    expect(workbook.SheetNames).toEqual(DATASET.sheets.map((sheet) => sheet.name));
  });
});

describe("printReport", () => {
  it("bật class in trên <html>, đổi tiêu đề và khôi phục sau afterprint", () => {
    const listeners = {};
    const fakeWin = {
      document: {
        title: "KPI",
        documentElement: { classList: { add: vi.fn(), remove: vi.fn() } },
      },
      print: vi.fn(),
      addEventListener: (event, handler) => {
        listeners[event] = handler;
      },
      removeEventListener: vi.fn(),
    };
    printReport("bao-cao-kpi-test", { win: fakeWin });
    expect(fakeWin.document.documentElement.classList.add).toHaveBeenCalledWith(REPORT_PRINT_CLASS);
    expect(fakeWin.document.title).toBe("bao-cao-kpi-test");
    expect(fakeWin.print).toHaveBeenCalledTimes(1);
    listeners.afterprint();
    expect(fakeWin.document.documentElement.classList.remove).toHaveBeenCalledWith(REPORT_PRINT_CLASS);
    expect(fakeWin.document.title).toBe("KPI");
  });
});
