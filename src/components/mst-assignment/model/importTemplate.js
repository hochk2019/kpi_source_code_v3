// File mẫu cho "Nhập danh sách từ Excel" của tab Gán MST. Tiêu đề cột trùng file xuất
// (exportDataset.js) nên file xuất ra cũng nhập lại được. Sheet nhập chỉ có dòng tiêu đề:
// ví dụ nằm ở sheet hướng dẫn để tải về rồi nhập ngay không tạo MST giả.
export const MST_IMPORT_TEMPLATE_FILE_NAME = "mau-nhap-gan-mst.xlsx";

export const MST_IMPORT_TEMPLATE_COLUMNS = Object.freeze([
  { key: "mst", header: "MST", required: true, guide: "Mã số thuế khách hàng: 10 chữ số, 12 chữ số (hộ kinh doanh, cá nhân) hoặc 13 chữ số (chi nhánh).", example: "0101234567" },
  { key: "company", header: "Công ty", required: false, guide: "Tên công ty khách hàng.", example: "Công ty TNHH ABC" },
  {
    key: "agency",
    header: "Đại lý",
    required: false,
    guide:
      "Mã số thuế hoặc tên viết tắt trong danh mục HQ của tab Đối tác dịch vụ. Nhiều đại lý cách nhau bằng dấu phẩy. Để trống thì giữ nguyên đại lý hiện tại.",
    example: "FCL, 0100000001",
  },
  {
    key: "person_import",
    header: "Người phụ trách Nhập",
    required: false,
    guide: "Họ tên nhân viên phụ trách tờ khai nhập, đúng như trong Tổ đội.",
    example: "Nguyễn Thị Hương",
  },
  {
    key: "person_export",
    header: "Người phụ trách Xuất",
    required: false,
    guide: "Họ tên nhân viên phụ trách tờ khai xuất, đúng như trong Tổ đội.",
    example: "Trần Văn Minh",
  },
  { key: "team", header: "Tổ đội", required: false, guide: "Tên tổ đội của người phụ trách.", example: "Tổ 1" },
  {
    key: "effective_from",
    header: "Áp dụng từ ngày",
    required: false,
    guide: "Ngày bắt đầu giai đoạn, dạng dd/mm/yyyy. Để trống thì dùng ngày ở ô \"Áp dụng từ\" của hộp thoại nhập.",
    example: "01/01/2026",
  },
  {
    key: "effective_to",
    header: "Đến hết ngày",
    required: false,
    guide: "Ngày kết thúc giai đoạn, dạng dd/mm/yyyy. Để trống nghĩa là đến nay.",
    example: "",
  },
]);

export function buildMstImportTemplateSheets() {
  return {
    dataRows: [MST_IMPORT_TEMPLATE_COLUMNS.map((column) => column.header)],
    guideRows: [
      ["Cột", "Bắt buộc", "Cách điền", "Ví dụ"],
      ...MST_IMPORT_TEMPLATE_COLUMNS.map((column) => [
        column.header,
        column.required ? "Có" : "Không",
        column.guide,
        column.example,
      ]),
    ],
  };
}
