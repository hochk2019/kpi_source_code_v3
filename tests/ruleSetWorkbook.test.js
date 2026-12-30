// @vitest-environment node
import ExcelJS from "exceljs";
import { describe, expect, it, vi } from "vitest";
import { buildRuleSetWorkbook, downloadRuleSetWorkbook } from "@/components/rules-editor/ruleSetWorkbook.js";
import { triggerDownload } from "@/lib/reportExport/core.js";

vi.mock("@/lib/reportExport/core.js", () => ({ triggerDownload: vi.fn() }));

const entry = {
  snapshot: {
    id: "rule-kho",
    name: "Điều chỉnh / 2027",
    description: "Quy tắc cho kỳ tiếp theo",
    version: 7,
    applyFrom: "2026-01-01",
    groups: {
      linear: {
        title: "Nhóm theo mục",
        codes: ["001", "E11"],
        base: 0.2,
        perItem: 0.125,
        tiers: [{ from: 21, to: 25, add: 6 }],
      },
      highest: {
        title: "Nhóm theo bậc",
        codes: ["A11"],
        base: 1,
        perItem: 0,
        tierMode: "highest",
        tiers: [{ from: 1, to: 10, add: 0.5 }, { from: 11, to: Infinity, add: 1 }],
      },
      cumulative: {
        title: "Nhóm cộng dồn",
        codes: ["E51"],
        base: 2,
        perItem: 0,
        tierMode: "cumulative",
        tiers: [{ from: 1, to: 10, add: 2 }, { from: 11, to: null, add: 3 }],
      },
    },
    license: {
      defaultPoints: 0,
      codePoints: [{ code: "0007", points: 0.175 }],
      exclude: { codes: ["ZN02"], agencies: [{ agency: "G&B", codes: ["0007"] }] },
    },
    bonuses: {
      co: { enabled: false, points: 0.3, perLine: 0.05 },
      channel: { enabled: true, xanh: 0.2, vang: 0.5, do: 1 },
    },
  },
  effectiveFrom: "2027-01-01",
  status: "Chờ đến ngày áp dụng",
  isDefault: false,
};

function valuesAt(sheet, key) {
  const row = sheet.getRows(1, sheet.rowCount).find(item => item.getCell(1).value === key);
  expect(row, key).toBeDefined();
  return [1, 2, 3, 4, 5, 6].map(column => row.getCell(column).value);
}

describe("Mẫu Excel bộ quy tắc KPI", () => {
  it("ghi đúng bộ đã chọn, một sheet, A4 dọc, lặp tiêu đề và bao trọn vùng in", async () => {
    const book = await buildRuleSetWorkbook(entry);
    const reopened = await new ExcelJS.Workbook().xlsx.load(await book.xlsx.writeBuffer());
    const [sheet] = reopened.worksheets;
    expect(reopened.worksheets.map(item => item.name)).toEqual(["Bộ quy tắc KPI"]);
    expect(sheet.getCell("A2").value).toBe("Điều chỉnh / 2027");
    expect(sheet.getCell("A3").value).toBe("Phiên bản đã lưu 7  ·  Hiệu lực từ 01/01/2027  ·  Chờ đến ngày áp dụng");
    expect(sheet.pageSetup).toMatchObject({
      paperSize: 9, orientation: "portrait", fitToWidth: 1, fitToHeight: 0,
      printTitlesRow: "1:3", printArea: `A1:F${sheet.rowCount}`,
    });
    expect(valuesAt(sheet, "Nhóm theo mục")[1]).toBe("001, E11");
    expect(valuesAt(sheet, "Nhóm theo mục")[4]).toBe(0.125);
    expect(valuesAt(sheet, "Nhóm theo mục · Bậc lưu")[1]).toBe("21–25 · không áp dụng");
    expect(valuesAt(sheet, "Nhóm theo bậc · Bậc 2")[1]).toBe("Từ 11 trở lên");
    expect(valuesAt(sheet, "Nhóm cộng dồn · Bậc 1")[1]).toBe("Từ 1 trở lên");
    expect(valuesAt(sheet, "Điểm mặc định")[5]).toBe(0);
    expect(valuesAt(sheet, "Điểm riêng theo mã").slice(3)).toEqual(["0007", "0007", 0.175]);
    expect(valuesAt(sheet, "Loại trừ theo đại lý").slice(1, 5)).toEqual(["G&B", "G&B", "0007", "0007"]);
    expect(valuesAt(sheet, "Có C/O").slice(3)).toEqual(["Tắt", "Tắt", 0.3]);
    expect(valuesAt(sheet, "Luồng đỏ")[5]).toBe(1);
  });

  it("tải workbook .xlsx bằng tên bộ đã lưu và giữ phiên bản 0", async () => {
    await downloadRuleSetWorkbook({
      snapshot: { ...entry.snapshot, version: 0 },
      isDefault: true,
      effectiveFrom: null,
      status: null,
    });
    expect(triggerDownload).toHaveBeenCalledOnce();
    const [file, filename] = triggerDownload.mock.calls[0];
    expect(file.type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(filename).toBe("bo-quy-tac-kpi-dieu-chinh-2027-v0.xlsx");
    const book = await new ExcelJS.Workbook().xlsx.load(await file.arrayBuffer());
    expect(book.worksheets[0].getCell("A3").value).toBe("Phiên bản đã lưu 0");
  });
});
