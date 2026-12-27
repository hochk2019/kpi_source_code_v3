import { formatDisplayDate } from "../../../../packages/domain/src/format.js";
import { stripDiacritics } from "../../../lib/storeCoreHelpers.js";
import { formatPoints, resolveSlipFullLabel } from "./slipView.js";
import { EXCEL, NAMES, RATES, fillCopy } from "../pointSlipsCopy.js";
import { customerRole } from "../../service-customers/customers.js";

// Excel của trang Điểm cộng trừ (design 5.7/6.7). Thuần, không React, không loadXlsx:
// export nhận items đang lọc; import nhận rows array-of-arrays sau sheet_to_json.

const STATUS_TEXT = {
  pending: NAMES.statusPending,
  approved: NAMES.statusApproved,
  rejected: NAMES.statusRejected,
};
const CUSTOMER_KEY = "Mã bên thuê";
const SERVICE_DATE = "Ngày làm dịch vụ";
const BENEFICIARY_TAX_CODE = "MST doanh nghiệp được phục vụ";

const numberOrBlank = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  return Number.isFinite(n) ? n : "";
};

const monthForExcel = (month) => {
  const match = String(month ?? "").match(/^(\d{4})-(\d{1,2})$/);
  if (!match) return String(month ?? "");
  return `${match[2].padStart(2, "0")}/${match[1]}`;
};

/** Rows của sheet "Phiếu điểm" cho Xuất Excel; thứ tự khoá chính là thứ tự cột của design 6.7. */
export function buildExportRows(items, types = []) {
  const rows = Array.isArray(items) ? items : [];
  const hasServices = rows.some((row) => row?.customerId);
  const hasBeneficiaries = rows.some((row) => row?.beneficiaryTaxCode);
  return rows.map((row) => ({
    [EXCEL.colStaff]: row?.staffName ?? "",
    [EXCEL.colType]: resolveSlipFullLabel(row, types),
    [EXCEL.colMonth]: monthForExcel(row?.month),
    [EXCEL.colDeclaration]: (Array.isArray(row?.references) ? row.references : []).join(", "),
    [EXCEL.colQuantity]: row?.kind === "grade" ? "" : numberOrBlank(row?.quantity),
    [EXCEL.colGrade]: row?.kind === "grade" ? numberOrBlank(row?.grade) : "",
    [EXCEL.colExtra]: numberOrBlank(row?.extraQuantity),
    [EXCEL.colNote]: row?.note ?? "",
    [EXCEL.colTeam]: row?.teamName ?? "",
    [EXCEL.colCompany]: row?.companyName ?? "",
    [EXCEL.colPoints]: numberOrBlank(row?.totalPoints),
    [EXCEL.colStatus]: STATUS_TEXT[row?.status] ?? row?.status ?? "",
    [EXCEL.colCreator]: row?.createdBy ?? "",
    [EXCEL.colCreatedAt]: formatDisplayDate(row?.createdAt),
    ...(hasServices ? {
      [CUSTOMER_KEY]: row?.customerId ?? "",
      "Bên thuê dịch vụ": row?.customerName ?? "",
      "MST bên thuê": row?.customerTaxCode ?? "",
      "Vai trò bên thuê": customerRole({ kind: row?.customerKind }),
      [SERVICE_DATE]: row?.serviceDate ? formatDisplayDate(row.serviceDate) : "",
    } : {}),
    ...(hasBeneficiaries ? {
      "Doanh nghiệp được phục vụ": row?.beneficiaryName ?? "",
      [BENEFICIARY_TAX_CODE]: row?.beneficiaryTaxCode ?? "",
    } : {}),
  }));
}

/** Tám cột đầu dùng chung của template/import/export (design 6.7). */
export const IMPORT_HEADERS = Object.freeze([
  EXCEL.colStaff,
  EXCEL.colType,
  EXCEL.colMonth,
  EXCEL.colDeclaration,
  EXCEL.colQuantity,
  EXCEL.colGrade,
  EXCEL.colExtra,
  EXCEL.colNote,
]);

const IMPORT_COLUMNS = Object.freeze([
  { header: EXCEL.colStaff, key: "staff" },
  { header: EXCEL.colType, key: "type" },
  { header: EXCEL.colMonth, key: "month" },
  { header: EXCEL.colDeclaration, key: "declarations" },
  { header: EXCEL.colQuantity, key: "quantity" },
  { header: EXCEL.colGrade, key: "grade" },
  { header: EXCEL.colExtra, key: "extraQuantity" },
  { header: EXCEL.colNote, key: "note" },
]);

const headerKey = (value) => stripDiacritics(value).toLowerCase();
const cellText = (value) => String(value ?? "").trim();
function serviceDay(value) {
  const match = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(value);
  if (!match) return value;
  return [match[3], match[2].padStart(2, "0"), match[1].padStart(2, "0")].join("-");
}

/**
 * Đổi rows array-of-arrays của sheet đầu tiên thành rows JSON của API import.
 * Hàng 1 là tiêu đề; số `row` trả ra là số dòng người dùng nhìn thấy trong Excel.
 */
export function sheetRowsToImportRows(sheetRows) {
  const rows = Array.isArray(sheetRows) ? sheetRows : [];
  const headerRow = Array.isArray(rows[0]) ? rows[0] : [];
  const customerAt = headerRow.findIndex((cell) => headerKey(cell) === headerKey(CUSTOMER_KEY));
  const dateAt = headerRow.findIndex((cell) => headerKey(cell) === headerKey(SERVICE_DATE));
  const beneficiaryAt = headerRow.findIndex((cell) => headerKey(cell) === headerKey(BENEFICIARY_TAX_CODE));
  const columnIndex = new Map();
  for (const column of IMPORT_COLUMNS) {
    const index = headerRow.findIndex((cell) => headerKey(cell) === headerKey(column.header));
    if (index >= 0) columnIndex.set(column.key, index);
  }
  if (!columnIndex.has("staff") || !columnIndex.has("type")) {
    throw new Error(EXCEL.errorNoColumns);
  }

  const imported = [];
  for (let index = 1; index < rows.length; index += 1) {
    const cells = Array.isArray(rows[index]) ? rows[index] : [];
    const record = { row: index + 1 };
    for (const column of IMPORT_COLUMNS) {
      const at = columnIndex.get(column.key);
      record[column.key] = at === undefined ? "" : cellText(cells[at]);
    }
    const customerId = cellText(cells[customerAt]);
    const serviceDate = serviceDay(cellText(cells[dateAt]));
    const beneficiaryTaxCode = cellText(cells[beneficiaryAt]);
    if (customerId || serviceDate) Object.assign(record, { customerId, serviceDate });
    if (beneficiaryTaxCode) record.beneficiaryTaxCode = beneficiaryTaxCode;
    const hasData = customerId || serviceDate || beneficiaryTaxCode || IMPORT_COLUMNS.some((column) => record[column.key] !== "");
    if (hasData) imported.push(record);
  }
  if (imported.length === 0) throw new Error(EXCEL.errorNoRows);
  return imported;
}

const templatePointText = (type) => {
  if (type?.kind === "grade") return RATES.cellGradeRange;
  const unit = fillCopy(RATES.cellEach, { unit: formatPoints(type?.unit) });
  if (!type?.hasExtra) return unit;
  return `${unit}; ${fillCopy(RATES.cellExtra, { unit: formatPoints(type?.extraUnit) })}`;
};

/** Hai sheet của file mẫu import (design 5.7): dữ liệu có hai dòng ví dụ, loại phiếu có điểm (chỉ loại active). */
export function buildTemplateSheets(types) {
  const allTypes = (Array.isArray(types) ? types : []).filter((type) => type?.status !== "archived");
  const quantityType = allTypes.find((type) => type?.optionKey === "correction_customer")
    ?? allTypes.find((type) => type?.kind === "quantity")
    ?? null;
  const gradeType = allTypes.find((type) => type?.optionKey === "teamwork")
    ?? allTypes.find((type) => type?.kind === "grade")
    ?? null;
  return {
    dataRows: [
      [...IMPORT_HEADERS],
      ["Nguyễn Văn A", quantityType?.fullLabel ?? "", "11/2026", "106712345670", "", "", "", ""],
      ["Trần Thị B", gradeType?.fullLabel ?? "", "11/2026", "", "", "5", "", ""],
    ],
    typeRows: [
      [EXCEL.colType, EXCEL.colPoints],
      ...allTypes.map((type) => [type?.fullLabel ?? "", templatePointText(type)]),
    ],
  };
}

/** Mẫu dịch vụ tách riêng để giữ hợp đồng tám cột của mẫu thường. */
export function buildServiceTemplate(types, customers) {
  const { typeRows } = buildTemplateSheets(types);
  return {
    dataRows: [[...IMPORT_HEADERS, CUSTOMER_KEY, SERVICE_DATE, BENEFICIARY_TAX_CODE]],
    typeRows,
    customerRows: [
      [CUSTOMER_KEY, "Bên thuê dịch vụ", "MST bên thuê", "Vai trò"],
      ...customers.filter((row) => row.kind !== "unlisted")
        .map((row) => [row.id, row.name, row.taxCode, customerRole(row)]),
    ],
  };
}
