// Test logic xuất Excel danh sách tờ khai (task C8, design 7.7 + câu 7.8).
// Hàm thuần, không React: phân trang 200, giới hạn 20.000 biết trước từ total của trang,
// workbook đúng hàng tiêu đề, tên file to-khai-<from>-<to>.xlsx.
import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import {
  EXPORT_HEADERS,
  EXPORT_PAGE_SIZE,
  ExportCountError,
  ExportDuplicateError,
  ExportLimitError,
  buildExportWorkbook,
  collectExportRows,
  exportDeclarations,
  exportFileName,
  rowToExportCells,
} from "../src/components/declarations/exportDeclarations.js";

const makeRows = (count, start = 1) =>
  Array.from({ length: count }, (_, index) => {
    const n = start + index;
    return {
      key: `100${n}_HCM`,
      so_tk: `100${n}`,
      so_tk_full: `100${n}HQ`,
      branch: "HCM",
      declared_at: "2026-11-05",
      mst: "0301234567",
      company_name: "Công ty ABC",
      customs_type_code: "A11",
      is_export: false,
      item_count: 3,
      license_count: 1,
      licenseSourceCodes: ["B123"],
      co_line_count: 0,
      staff_name_snapshot: "An",
      team_name_snapshot: "Tổ 1",
      agency: "HQ",
      reviewed: true,
      late: false,
    };
  });

const makeFetchPage = (total) => {
  const all = makeRows(total);
  return vi.fn(async ({ page, size }) => {
    const start = (page - 1) * size;
    return { rows: all.slice(start, Math.min(start + size, total)), total };
  });
};

describe("collectExportRows", () => {
  it("450 hàng → đúng 3 lượt gọi trang 200 theo sort hiện tại, trả đủ 450 hàng", async () => {
    const fetchPage = makeFetchPage(450);
    const progress = [];
    const rows = await collectExportRows(fetchPage, { range: "month", month: "2026-11", sort: "date_desc" }, 450, {
      onProgress: (text) => progress.push(text),
    });
    expect(rows).toHaveLength(450);
    expect(fetchPage).toHaveBeenCalledTimes(3);
    for (const call of fetchPage.mock.calls) {
      expect(call[0].size).toBe(EXPORT_PAGE_SIZE);
      expect(call[0].size).toBe(200);
      expect(call[0].sort).toBe("date_desc");
    }
    expect(fetchPage.mock.calls.map((c) => c[0].page)).toEqual([1, 2, 3]);
    expect(progress).toContain("Đang xuất 200/450…");
    expect(progress[progress.length - 1]).toBe("Đang xuất 450/450…");
  });

  it("total 20.001 → ném ExportLimitError với câu giới hạn và KHÔNG gọi lượt nào", async () => {
    const fetchPage = makeFetchPage(0);
    await expect(
      collectExportRows(fetchPage, { range: "month" }, 20001, {}),
    ).rejects.toMatchObject({
      name: "ExportLimitError",
      message: "Danh sách có 20.001 tờ khai, vượt giới hạn 20.000 tờ mỗi lần xuất. Hãy chọn kỳ ngắn hơn.",
    });
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it("total từ trang đầu thay hint cũ — 501 tờ dù hint 10", async () => {
    const fetchPage = makeFetchPage(501);
    const rows = await collectExportRows(fetchPage, { range: "month" }, 10, {});
    expect(rows).toHaveLength(501);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it("thiếu hàng so với total trang đầu → ExportCountError", async () => {
    const fetchPage = vi.fn(async () => ({ rows: makeRows(10), total: 501 }));
    await expect(collectExportRows(fetchPage, {}, 501, {})).rejects.toBeInstanceOf(ExportCountError);
  });

  it("trùng key trong các lượt → ExportDuplicateError", async () => {
    const dup = makeRows(1)[0];
    const fetchPage = vi.fn(async ({ page }) => ({
      rows: page === 1 ? [dup, { ...dup }] : [],
      total: 2,
    }));
    await expect(collectExportRows(fetchPage, {}, 2, {})).rejects.toBeInstanceOf(ExportDuplicateError);
  });

  it("đúng 20.000 thì vẫn xuất", async () => {
    const fetchPage = makeFetchPage(20000);
    const rows = await collectExportRows(fetchPage, {}, 20000, {});
    expect(rows).toHaveLength(20000);
  });
});

describe("buildExportWorkbook", () => {
  it("workbook có hàng tiêu đề theo design 7.7 và đúng số hàng dữ liệu", () => {
    const rows = makeRows(450);
    const wb = buildExportWorkbook(rows);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
    expect(aoa[0]).toEqual(EXPORT_HEADERS);
    expect(EXPORT_HEADERS).toEqual([
      "Ngày", "Số tờ khai", "MST", "Công ty", "Loại hình", "Nhập/Xuất", "Luồng", "Mục hàng",
      "Giấy phép", "Mã giấy phép", "C/O", "Nhân viên", "Tổ", "Đại lý", "Điểm",
      "Đã rà soát", "Về muộn", "Đối chiếu",
    ]);
    expect(aoa).toHaveLength(451);
    expect(aoa[1][1]).toBe("1001HQ");
    expect(aoa[1][0]).toBe("05/11/2026");
  });
});

describe("rowToExportCells", () => {
  it("mã giấy phép bị quy tắc loại trừ không xuất ra cạnh số giấy phép 0 (khớp bảng và panel)", () => {
    const [row] = makeRows(1);
    const cells = rowToExportCells({
      ...row,
      license_count: 0,
      licenseCodes: [],
      licenseSourceCodes: ["HDGC"],
      licenseExcludedCodes: ["HDGC"],
    });
    expect(cells[8]).toBe(0);
    expect(cells[9]).toBe("");
  });

  it("mã giấy phép còn hiệu lực vẫn xuất đủ", () => {
    const [row] = makeRows(1);
    const cells = rowToExportCells(row);
    expect(cells[8]).toBe(1);
    expect(cells[9]).toBe("B123");
  });

  it("K2: cột Luồng xuất Xanh/Vàng/Đỏ/rỗng", () => {
    const [row] = makeRows(1);
    const channelIdx = EXPORT_HEADERS.indexOf("Luồng");
    expect(channelIdx).toBeGreaterThan(-1);
    expect(rowToExportCells({ ...row, customs_channel: "xanh" })[channelIdx]).toBe("Xanh");
    expect(rowToExportCells({ ...row, customs_channel: "vang" })[channelIdx]).toBe("Vàng");
    expect(rowToExportCells({ ...row, customs_channel: "do" })[channelIdx]).toBe("Đỏ");
    expect(rowToExportCells({ ...row, customs_channel: "" })[channelIdx]).toBe("");
  });
});

describe("exportFileName", () => {
  it("có from/to trong query", () => {
    expect(exportFileName({ from: "2026-11-01", to: "2026-11-30" })).toBe("to-khai-2026-11-01-2026-11-30.xlsx");
  });
  it("chỉ có month thì dùng biên tháng", () => {
    expect(exportFileName({ month: "2026-11" })).toBe("to-khai-2026-11-01-2026-11-30.xlsx");
  });
  it("không có mốc nào thì tat-ca", () => {
    expect(exportFileName({ range: "all" })).toBe("to-khai-tat-ca.xlsx");
  });
});

describe("exportDeclarations", () => {
  it("chạy trọn: phân trang, build workbook, gọi writeFile với tên đúng", async () => {
    const fetchPage = makeFetchPage(450);
    const writeFile = vi.fn();
    await exportDeclarations({
      fetchPage,
      query: { from: "2026-11-01", to: "2026-11-30", sort: "date_desc" },
      total: 450,
      writeFile,
    });
    expect(writeFile).toHaveBeenCalledTimes(1);
    const [wb, filename] = writeFile.mock.calls[0];
    expect(filename).toBe("to-khai-2026-11-01-2026-11-30.xlsx");
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
    expect(aoa).toHaveLength(451);
  });

  it("quá giới hạn thì ném lỗi và không ghi file", async () => {
    const fetchPage = makeFetchPage(0);
    const writeFile = vi.fn();
    await expect(
      exportDeclarations({ fetchPage, query: {}, total: 25000, writeFile }),
    ).rejects.toBeInstanceOf(ExportLimitError);
    expect(writeFile).not.toHaveBeenCalled();
  });
});
