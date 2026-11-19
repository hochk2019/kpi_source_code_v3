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
] as const;

export const IMPORT_TEMPLATE_EXAMPLE_ROW: readonly string[] = [
  '10512345678',
  '1',
  '07/05/2026',
  '01PR',
  'A11',
  '5',
  '0101234567',
  'Công ty mẫu',
  '',
  '0',
  '2',
];

export const IMPORT_TEMPLATE_FILE_NAME = 'mau-nhap-to-khai.xlsx';
export const IMPORT_TEMPLATE_SHEET_NAME = 'To khai';

export async function downloadImportTemplate(): Promise<void> {
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet([[...IMPORT_TEMPLATE_HEADERS], [...IMPORT_TEMPLATE_EXAMPLE_ROW]]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, IMPORT_TEMPLATE_SHEET_NAME);
  XLSX.writeFile(workbook, IMPORT_TEMPLATE_FILE_NAME);
}
