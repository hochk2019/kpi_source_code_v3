import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

import { buildReportExportDataset } from "@/components/reporting/reportViewerExportModel.js";
import {
  DETAIL_SHEET_NAME,
  REPORT_PRINT_CLASS,
  SUMMARY_SHEET_NAME,
  XLSX_MIME,
  buildReportCsv,
  buildReportWorkbook,
  downloadReportCsv,
  downloadReportXlsx,
  printReport,
  toExcelDateSerial,
} from "@/lib/reportExport/clientFileExport.js";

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
const DATASET = buildReportExportDataset({
  report: { range: { from: "2026-03-01", to: "2026-03-31" } },
  staffList: [STAFF],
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
  it("tạo sheet Tổng hợp + Chi tiết với tiêu đề tiếng Việt, ô ngày và ô số", () => {
    const workbook = roundTrip(buildReportWorkbook(XLSX, DATASET));
    expect(workbook.SheetNames).toEqual([SUMMARY_SHEET_NAME, DETAIL_SHEET_NAME]);

    const summary = workbook.Sheets[SUMMARY_SHEET_NAME];
    expect(XLSX.utils.sheet_to_json(summary, { header: 1 })[0].slice(0, 4)).toEqual([
      "Nhân viên", "Tổ đội", "Tờ khai", "Điểm KPI",
    ]);
    expect(summary.C2).toMatchObject({ t: "n", v: 2 });
    expect(summary.D2).toMatchObject({ t: "n", v: 5.5, w: "5.50" });
    expect(summary.G2).toMatchObject({ t: "n", v: 1234, w: "1,234" });

    const detail = workbook.Sheets[DETAIL_SHEET_NAME];
    expect(detail.A1.v).toBe("Ngày");
    expect(detail.A2).toMatchObject({ t: "n", w: "05/03/2026" });
    expect(detail.A3.w).toBe("20/03/2026");
    expect(XLSX.utils.sheet_to_json(detail, { header: 1, raw: false })[2]).toContain("=HYPERLINK(1)");
  });

  it("bỏ sheet Chi tiết khi không có dòng tờ khai", () => {
    const dataset = buildReportExportDataset({ report: {}, staffList: [{ ...STAFF, rows: [] }] });
    expect(roundTrip(buildReportWorkbook(XLSX, dataset)).SheetNames).toEqual([SUMMARY_SHEET_NAME]);
  });
});

describe("buildReportCsv", () => {
  it("có BOM UTF-8, CRLF, thoát dấu phẩy/ngoặc kép và chặn công thức ở ô chữ", () => {
    const csv = buildReportCsv(DATASET.detail);
    const lines = csv.slice(1).split("\r\n");

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(lines[0].startsWith("Ngày,Số tờ khai,Nhân viên,Tổ đội")).toBe(true);
    expect(lines[1]).toContain('"Công ty ""A"", chi nhánh 1"');
    expect(lines[1].startsWith("05/03/2026,10234567890,Lan,Tổ Xanh,A11,Nhập")).toBe(true);
    expect(lines[2]).toContain(",-1.5,");
    expect(lines[2].endsWith(",'=HYPERLINK(1)")).toBe(true);
    expect(lines.at(-1)).toBe("");
  });
});

describe("download helpers", () => {
  it("downloadReportXlsx gửi Blob xlsx đúng tên file", async () => {
    const download = vi.fn();
    await downloadReportXlsx(DATASET, "bao-cao-kpi-01-03-2026-31-03-2026.xlsx", { download });

    const [blob, name] = download.mock.calls[0];
    expect(name).toBe("bao-cao-kpi-01-03-2026-31-03-2026.xlsx");
    expect(blob.type).toBe(XLSX_MIME);
    const workbook = XLSX.read(await readBlobBytes(blob), { type: "array" });
    expect(workbook.SheetNames).toEqual([SUMMARY_SHEET_NAME, DETAIL_SHEET_NAME]);
  });

  it("downloadReportCsv xuất bảng Tổng hợp, file bắt đầu bằng BOM EF BB BF", async () => {
    const download = vi.fn();
    downloadReportCsv(DATASET, "bao-cao-kpi.csv", { download });

    const [blob, name] = download.mock.calls[0];
    expect(name).toBe("bao-cao-kpi.csv");
    expect(blob.type).toBe("text/csv;charset=utf-8");
    const bytes = await readBlobBytes(blob);
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes)).toContain("Nhân viên,Tổ đội,Tờ khai,Điểm KPI");
  });
});

describe("printReport", () => {
  it("bật class in + tiêu đề tên file trong lúc in, khôi phục sau afterprint", () => {
    const events = new EventTarget();
    document.title = "KPI Command";
    const seen = {};
    const win = {
      document,
      print: vi.fn(() => {
        seen.printing = document.documentElement.classList.contains(REPORT_PRINT_CLASS);
        seen.title = document.title;
      }),
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
    };

    printReport("bao-cao-kpi-01-03-2026-31-03-2026", { win });
    expect(seen).toEqual({ printing: true, title: "bao-cao-kpi-01-03-2026-31-03-2026" });

    events.dispatchEvent(new Event("afterprint"));
    expect(document.documentElement.classList.contains(REPORT_PRINT_CLASS)).toBe(false);
    expect(document.title).toBe("KPI Command");
  });
});
