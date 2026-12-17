export const IMPORT_TEMPLATE_HEADERS = [
  'Số tờ khai',
  'Nhánh',
  'Ngày đăng ký',
  'Mã HQ',
  'Loại hình',
  'Mục hàng',
  'MST',
  'Công ty',
  'Đại lý HQ',
  'Số dòng C/O',
  'Số lượng GP',
  'Phân luồng',
] as const;

export const IMPORT_TEMPLATE_EXAMPLE_ROW: readonly string[] = [
  '105123456780',
  '',
  '15/07/2026',
  '01PR',
  'A11',
  '5',
  '0101234567',
  'Công ty mẫu',
  '',
  '0',
  '2',
  'Xanh',
];

export const IMPORT_TEMPLATE_FILE_NAME = 'mau-nhap-to-khai.xlsx';
export const IMPORT_TEMPLATE_SHEET_NAME = 'To khai';
export const IMPORT_TEMPLATE_GUIDE_SHEET_NAME = 'Huong dan';

export const IMPORT_TEMPLATE_GUIDE_ROWS: readonly string[][] = [
  ['Hướng dẫn nhập file tờ khai'],
  ['Ngày đăng ký: nhập dạng văn bản dd/mm/yyyy (ví dụ 15/07/2026) hoặc dùng ô ngày của Excel.'],
  ['Số tờ khai: nhập đủ 12 chữ số, định dạng ô là Văn bản (Text) để không mất chữ số.'],
  ['Nhánh: để trống nếu tờ khai không có nhánh; tờ khai đồng bộ từ ECUS không có nhánh.'],
];

export async function downloadImportTemplate(): Promise<void> {
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet([[...IMPORT_TEMPLATE_HEADERS], [...IMPORT_TEMPLATE_EXAMPLE_ROW]]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, IMPORT_TEMPLATE_SHEET_NAME);
  const guideSheet = XLSX.utils.aoa_to_sheet(IMPORT_TEMPLATE_GUIDE_ROWS.map((r) => [...r]));
  XLSX.utils.book_append_sheet(workbook, guideSheet, IMPORT_TEMPLATE_GUIDE_SHEET_NAME);
  XLSX.writeFile(workbook, IMPORT_TEMPLATE_FILE_NAME);
}
