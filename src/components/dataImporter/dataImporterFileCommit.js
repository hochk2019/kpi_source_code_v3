// Chuẩn hóa hàng import từ file Excel thành shape pipeline server (`POST /imports/file-commit`).
// Module thuần (không phụ thuộc React). Việc gửi lô nay do importWorkspaceApi đảm nhiệm.

function toCodeList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => (entry === null || entry === undefined ? "" : String(entry).trim()))
    .filter(Boolean);
}

/**
 * Chuẩn hóa hàng đã qua `mapRow` của importer thành shape pipeline server đọc được.
 * - `so_tk` gửi số đầy đủ (`so_tk_full`) để server giữ hậu tố và gộp đúng khóa 11 số.
 * - `license_codes` gửi toàn bộ mã nguồn (`licenseSourceCodes`), kèm danh sách mã bị loại,
 *   vì server coi `license_codes` là mã nguồn rồi tự trừ `license_excluded_codes`.
 * - Không gửi nhãn `co` ("Có"): server sẽ suy ra mã C/O giả "C" từ nhãn này.
 * - `raw_date` là chữ gốc của ô ngày: server cảnh báo `date_serial_converted` khi đó là số serial Excel.
 */
export function toFileImportRow(row) {
  const source = row && typeof row === "object" ? row : {};
  const sourceCodes = toCodeList(source.licenseSourceCodes);
  const visibleCodes = toCodeList(source.licenseCodes ?? source.license_codes);

  return {
    so_tk: String(source.so_tk_full || source.so_tk || "").trim(),
    nhanh: source.nhanh ?? "",
    date: source.date ?? "",
    raw_date: source.raw_date ?? "",
    mst: source.mst ?? "",
    cong_ty: source.cong_ty ?? "",
    loai_hinh: source.loai_hinh ?? "",
    num_items: source.num_items ?? source.muc_hang ?? 0,
    licenses: source.licenses ?? source.so_luong_gp ?? 0,
    license_codes: sourceCodes.length > 0 ? sourceCodes : visibleCodes,
    license_excluded_codes: toCodeList(source.licenseExcludedCodes ?? source.license_excluded_codes),
    agency: source.agency ?? source.dai_ly ?? "",
    nhan_vien: source.nhan_vien ?? "",
    team: source.team ?? "",
    co_line_count: source.co_line_count ?? 0,
    has_co: source.has_co === true,
    co_codes: toCodeList(source.co_codes),
    phan_luong: source.phan_luong ?? "",
  };
}
