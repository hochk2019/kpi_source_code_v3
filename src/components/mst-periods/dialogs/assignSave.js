import { applyMstChanges, saveHQAgencyRow } from "@/lib/store.js";
import { MST_PERIODS_WRITE_SOURCE } from "../model/writeSource.js";

// Ghi tuần tự của unified assign dialog (design 6.2/T10): đại lý HQ trước qua write path
// hq-agencies đang có (`saveHQAgencyRow`), rồi các thay đổi giai đoạn qua `applyMstChanges`.
// Hàm không ném lỗi của hai phần; cả hai outcome được thu thập để dialog xử lý retry an toàn.

const text = (value) => String(value ?? "").trim();

const okOutcome = (result, extra = {}) => ({ attempted: true, skipped: false, ok: true, result, error: null, ...extra });
const failedOutcome = (error, extra = {}) => ({ attempted: true, skipped: false, ok: false, result: null, error, ...extra });
const skippedOutcome = () => ({ attempted: false, skipped: true, ok: true, result: null, error: null });

const agencyNames = (value) =>
  Array.from(new Set(text(value).split(/[;,\n]/).map((item) => text(item)).filter(Boolean)));

/** Ghi tên đại lý free-text qua write path hq-agencies sẵn có; dấu phẩy/chấm phẩy tách nhiều agent như bảng Đại lý HQ. */
export async function saveAgencyBinding({
  mst,
  company = "",
  agency,
  actor = "system",
  detail = "",
  saveAgency = saveHQAgencyRow,
} = {}) {
  return saveAgency(
    {
      mst: text(mst),
      company: text(company),
      agents: agencyNames(agency),
    },
    {
      actor,
      detail: detail || `Cập nhật đại lý HQ cho MST ${text(mst)}`,
    },
  );
}

/**
 * Lưu unified assign. `skipAgency` dùng khi phần đại lý đã lưu thành công ở lần submit trước
 * nhưng phần giai đoạn bị máy chủ từ chối: submit lại chỉ recompose periods, không ghi trùng đại lý.
 */
export async function saveUnifiedAssignment({
  mst,
  company = "",
  agency = "",
  skipAgency = false,
  skipPersons = false,
  changes = [],
  actor = "system",
  source = MST_PERIODS_WRITE_SOURCE,
  detail = "",
  saveAgency = saveHQAgencyRow,
  applyChanges = applyMstChanges,
} = {}) {
  const agencyName = text(agency);
  let agencyOutcome = skippedOutcome();

  if (agencyName && !skipAgency) {
    try {
      const result = await saveAgencyBinding({
        mst,
        company,
        agency: agencyName,
        actor,
        detail,
        saveAgency,
      });
      agencyOutcome = okOutcome(result);
    } catch (error) {
      agencyOutcome = failedOutcome(error);
    }
  } else if (agencyName && skipAgency) {
    agencyOutcome = { ...skippedOutcome(), skipped: true };
  }

  let personsOutcome = skippedOutcome();
  if (!skipPersons) {
    try {
      const result = await applyChanges(changes, { source, detail: detail || undefined });
      personsOutcome = okOutcome(result);
    } catch (error) {
      personsOutcome = failedOutcome(error);
    }
  }

  return { agency: agencyOutcome, persons: personsOutcome };
}

const PERIOD_REFUSAL_CODES = new Set([
  "mst_period_overlap",
  "mst_row_stale",
  "mst_row_conflict",
  "mst_row_not_found",
]);

/** Lỗi 409 theo dòng/giai đoạn máy chủ trả về: dialog hiện inline và tải lại dữ liệu thay vì toast. */
export function isPeriodServerRefusal(error) {
  return PERIOD_REFUSAL_CODES.has(error?.code);
}
