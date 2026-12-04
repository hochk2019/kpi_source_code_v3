import { formatDisplayDate } from "../../../../packages/domain/src/format.js";
import { EXCEL, NAMES } from "../pointSlipsCopy.js";

// Xuất Excel của trang Điểm cộng trừ (design 5.7/6.7). Thuần, không React, không loadXlsx:
// nhận items đang lọc và trả rows có đúng 14 khoá theo thứ tự cột.

const STATUS_TEXT = {
  pending: NAMES.statusPending,
  approved: NAMES.statusApproved,
  rejected: NAMES.statusRejected,
};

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
export function buildExportRows(items) {
  return (Array.isArray(items) ? items : []).map((row) => ({
    [EXCEL.colStaff]: row?.staffName ?? "",
    [EXCEL.colType]: row?.fullLabel ?? "",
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
  }));
}
