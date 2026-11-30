import { describe, expect, it } from "vitest";

import { findCell, toISO } from "@/components/mst-assignment/model/importSheet.js";
import {
  MST_IMPORT_TEMPLATE_COLUMNS,
  MST_IMPORT_TEMPLATE_FILE_NAME,
  buildMstImportTemplateSheets,
} from "@/components/mst-assignment/model/importTemplate.js";

describe("file mẫu nhập danh sách Gán MST", () => {
  it("mọi cột của file mẫu đều được trình nhập đọc đúng trường", () => {
    const row = Object.fromEntries(MST_IMPORT_TEMPLATE_COLUMNS.map((column) => [column.header, 'giá trị ' + column.key]));
    for (const column of MST_IMPORT_TEMPLATE_COLUMNS) {
      expect(findCell(row, column.key)).toBe('giá trị ' + column.key);
    }
    expect(MST_IMPORT_TEMPLATE_COLUMNS.map((column) => column.key)).toEqual([
      "mst",
      "company",
      "agency",
      "person_import",
      "person_export",
      "team",
      "effective_from",
      "effective_to",
    ]);
  });

  it("sheet nhập chỉ có dòng tiêu đề — tải về rồi nhập ngay không tạo MST giả", () => {
    const { dataRows } = buildMstImportTemplateSheets();
    expect(dataRows).toEqual([
      ["MST", "Công ty", "Đại lý", "Người phụ trách Nhập", "Người phụ trách Xuất", "Tổ đội", "Áp dụng từ ngày", "Đến hết ngày"],
    ]);
  });

  it("sheet hướng dẫn có một dòng cho mỗi cột, ví dụ ngày đọc được theo dd/mm/yyyy", () => {
    const { guideRows } = buildMstImportTemplateSheets();
    expect(guideRows[0]).toEqual(["Cột", "Bắt buộc", "Cách điền", "Ví dụ"]);
    expect(guideRows.slice(1).map((row) => row[0])).toEqual(MST_IMPORT_TEMPLATE_COLUMNS.map((column) => column.header));
    const byHeader = new Map(guideRows.slice(1).map((row) => [row[0], row]));
    expect(byHeader.get("MST")[1]).toBe("Có");
    expect(byHeader.get("Đại lý")[1]).toBe("Không");
    expect(toISO(byHeader.get("Áp dụng từ ngày")[3])).toBe("2026-01-01");
  });

  it("tên file tải về", () => {
    expect(MST_IMPORT_TEMPLATE_FILE_NAME).toBe("mau-nhap-gan-mst.xlsx");
  });
});
