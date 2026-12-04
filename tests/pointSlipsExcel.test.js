import { describe, expect, it } from "vitest";

import { IMPORT_HEADERS, buildExportRows, buildTemplateSheets, sheetRowsToImportRows } from "@/components/point-slips/model/excel.js";

// Design 6.7: export có 14 cột, tám cột đầu trùng template/import; ngày tạo dd/mm/yyyy.
const EXPORT_HEADERS = [
  "Nhân viên",
  "Loại phiếu",
  "Tháng",
  "Số tờ khai",
  "Số lượng",
  "Mức đánh giá",
  "Số tờ khai bổ sung",
  "Ghi chú",
  "Tổ",
  "Công ty",
  "Điểm",
  "Trạng thái",
  "Người tạo",
  "Ngày tạo",
];

const slip = (over = {}) => ({
  id: "s1",
  month: "2026-01",
  optionKey: "support_fixed",
  category: "support_fixed",
  fullLabel: "Hỗ trợ (thông quan luồng xanh)",
  kind: "quantity",
  staffName: "Trần Văn Minh",
  teamName: "Tổ 1",
  quantity: 2,
  grade: null,
  extraQuantity: null,
  totalPoints: 0.1,
  references: ["106712345670", "106712345681"],
  companyName: "Công ty TNHH ABC",
  note: "hỗ trợ đúng giờ",
  status: "approved",
  createdBy: "admin",
  createdAt: "2026-11-10T08:00:00.000Z",
  ...over,
});

describe("buildExportRows", () => {
  it("trả đúng 14 cột theo thứ tự của design 6.7", () => {
    const [row] = buildExportRows([slip()]);
    expect(Object.keys(row)).toEqual(EXPORT_HEADERS);
  });

  it("phiếu số lượng: đủ giá trị, tờ khai nối bằng dấu phẩy, tháng mm/yyyy, ngày tạo dd/mm/yyyy", () => {
    expect(buildExportRows([slip()])).toEqual([
      {
        "Nhân viên": "Trần Văn Minh",
        "Loại phiếu": "Hỗ trợ (thông quan luồng xanh)",
        "Tháng": "01/2026",
        "Số tờ khai": "106712345670, 106712345681",
        "Số lượng": 2,
        "Mức đánh giá": "",
        "Số tờ khai bổ sung": "",
        "Ghi chú": "hỗ trợ đúng giờ",
        "Tổ": "Tổ 1",
        "Công ty": "Công ty TNHH ABC",
        "Điểm": 0.1,
        "Trạng thái": "Đã duyệt",
        "Người tạo": "admin",
        "Ngày tạo": "10/11/2026",
      },
    ]);
  });

  it("phiếu chấm điểm: cột Số lượng để trống, giữ cả mức 0 và trạng thái tiếng Việt", () => {
    const [row] = buildExportRows([
      slip({
        id: "s2",
        month: "2026-11",
        optionKey: "teamwork",
        category: "teamwork",
        fullLabel: "Tinh thần hoạt động nhóm",
        kind: "grade",
        quantity: 1,
        grade: 0,
        totalPoints: 0,
        references: [],
        companyName: "",
        note: "chấm cả tổ",
        status: "pending",
        createdBy: "lan",
        createdAt: "2026-11-01",
      }),
    ]);

    expect(row["Tháng"]).toBe("11/2026");
    expect(row["Số lượng"]).toBe("");
    expect(row["Mức đánh giá"]).toBe(0);
    expect(row["Điểm"]).toBe(0);
    expect(row["Trạng thái"]).toBe("Chờ duyệt");
    expect(row["Ngày tạo"]).toBe("01/11/2026");
  });

  it("phiếu hoàn thuế giữ cả số tờ khai bổ sung 0", () => {
    const [row] = buildExportRows([
      slip({
        optionKey: "tax_refund_customer",
        category: "tax_refund_customer",
        fullLabel: "Hoàn thuế (theo yêu cầu khách hàng)",
        quantity: 1,
        extraQuantity: 0,
        totalPoints: 2,
        references: [],
      }),
    ]);

    expect(row["Số tờ khai bổ sung"]).toBe(0);
  });

  it("danh sách rỗng cho mảng rỗng", () => {
    expect(buildExportRows([])).toEqual([]);
  });
});

describe("sheetRowsToImportRows", () => {
  it("IMPORT_HEADERS là tám cột đầu của design 6.7", () => {
    expect(IMPORT_HEADERS).toEqual([
      "Nhân viên",
      "Loại phiếu",
      "Tháng",
      "Số tờ khai",
      "Số lượng",
      "Mức đánh giá",
      "Số tờ khai bổ sung",
      "Ghi chú",
    ]);
  });

  it("khớp tên cột không dấu và không phân biệt hoa thường, bỏ qua cột lạ", () => {
    expect(
      sheetRowsToImportRows([
        ["Cột khác", "nhan vien", "LOAI PHIEU", "thang", "so to khai", "so luong", "muc danh gia", "so to khai bo sung", "ghi chu"],
        ["bỏ qua", "Trần Văn Minh", "Hỗ trợ (thông quan luồng xanh)", "11/2026", "106712345670", "2", "", "", "ghi chú thử"],
      ]),
    ).toEqual([
      {
        row: 2,
        staff: "Trần Văn Minh",
        type: "Hỗ trợ (thông quan luồng xanh)",
        month: "11/2026",
        declarations: "106712345670",
        quantity: "2",
        grade: "",
        extraQuantity: "",
        note: "ghi chú thử",
      },
    ]);
  });

  it("bỏ dòng trống kể cả khi chỉ có dữ liệu ở cột lạ, giữ số dòng như trong Excel", () => {
    expect(
      sheetRowsToImportRows([
        ["Nhân viên", "Loại phiếu", "Tháng", "Số tờ khai", "Số lượng", "Mức đánh giá", "Số tờ khai bổ sung", "Ghi chú", "Cột lạ"],
        ["", "", "", "", "", "", "", "", "chỉ cột lạ"],
        ["Trần Văn Minh", "Hỗ trợ (thông quan luồng xanh)", "11/2026", "", "2", "", "", ""],
        ["", "", "", "", "", "", "", "", ""],
        ["Đặng Thu Hà", "Tinh thần hoạt động nhóm", "11/2026", "", "", "5", "", ""],
      ]),
    ).toEqual([
      expect.objectContaining({ row: 3, staff: "Trần Văn Minh" }),
      expect.objectContaining({ row: 5, staff: "Đặng Thu Hà" }),
    ]);
  });

  it("thiếu cột Nhân viên hoặc Loại phiếu là lỗi file đúng copy", () => {
    expect(() =>
      sheetRowsToImportRows([
        ["Nhân viên", "Tháng", "Số lượng"],
        ["Trần Văn Minh", "11/2026", "2"],
      ]),
    ).toThrow('File không có cột "Nhân viên" hoặc "Loại phiếu". Tải file mẫu để xem đúng tên cột.');
  });

  it("không có dòng dữ liệu nào sau tiêu đề là lỗi file đúng copy", () => {
    expect(() =>
      sheetRowsToImportRows([
        ["Nhân viên", "Loại phiếu", "Tháng", "Số tờ khai", "Số lượng", "Mức đánh giá", "Số tờ khai bổ sung", "Ghi chú"],
        ["", "", "", "", "", "", "", ""],
      ]),
    ).toThrow("File không có dòng dữ liệu nào.");
  });
});

describe("buildTemplateSheets", () => {
  const types = [
    { optionKey: "correction_customer", fullLabel: "Sửa tờ khai (do lỗi khách hàng)", kind: "quantity", unit: 1.5, extraUnit: null, hasExtra: false },
    { optionKey: "support_fixed", fullLabel: "Hỗ trợ (thông quan luồng xanh)", kind: "quantity", unit: 0.05, extraUnit: null, hasExtra: false },
    { optionKey: "teamwork", fullLabel: "Tinh thần hoạt động nhóm", kind: "grade", unit: 0, extraUnit: null, hasExtra: false },
  ];

  it("sheet Phiếu điểm có tiêu đề đúng và đúng hai dòng ví dụ", () => {
    const { dataRows } = buildTemplateSheets(types);

    expect(dataRows[0]).toEqual([
      "Nhân viên",
      "Loại phiếu",
      "Tháng",
      "Số tờ khai",
      "Số lượng",
      "Mức đánh giá",
      "Số tờ khai bổ sung",
      "Ghi chú",
    ]);
    expect(dataRows).toHaveLength(3);
    expect(dataRows[1]).toEqual([
      "Nguyễn Văn A",
      "Sửa tờ khai (do lỗi khách hàng)",
      "11/2026",
      "106712345670",
      "",
      "",
      "",
      "",
    ]);
    expect(dataRows[2]).toEqual([
      "Trần Thị B",
      "Tinh thần hoạt động nhóm",
      "11/2026",
      "",
      "",
      "5",
      "",
      "",
    ]);
  });

  it("sheet Loại phiếu liệt kê mọi fullLabel với điểm của loại đó", () => {
    const { typeRows } = buildTemplateSheets(types);

    expect(typeRows).toEqual([
      ["Loại phiếu", "Điểm"],
      ["Sửa tờ khai (do lỗi khách hàng)", "+1,5 mỗi lần"],
      ["Hỗ trợ (thông quan luồng xanh)", "+0,05 mỗi lần"],
      ["Tinh thần hoạt động nhóm", "Từ −10 đến +10"],
    ]);
  });
});
