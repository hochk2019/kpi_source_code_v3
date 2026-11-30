import { applyMstChanges, deleteHQAgencyRow, saveHQAgencyRow } from "@/lib/store.js";
import { splitAgencyList } from "../../../../packages/domain/src/agencyLabel.js";
import { MST_PERIODS_WRITE_SOURCE } from "../model/writeSource.js";

// Ghi tuần tự của unified assign dialog: đại lý HQ trước qua write path hq-agencies đang có,
// rồi các thay đổi giai đoạn qua `applyMstChanges`. Lỗi hai phần được thu thập để retry an toàn.

const text = (value) => String(value ?? "").trim();

const okOutcome = (result, extra = {}) => ({ attempted: true, skipped: false, ok: true, result, error: null, ...extra });
const failedOutcome = (error, extra = {}) => ({ attempted: true, skipped: false, ok: false, result: null, error, ...extra });
const skippedOutcome = () => ({ attempted: false, skipped: true, ok: true, result: null, error: null });

export function normalizeAgenciesInput({ agencies, agency } = {}) {
  if (Array.isArray(agencies)) {
    return Array.from(new Set(agencies.map((item) => text(item)).filter(Boolean)));
  }
  return splitAgencyList(agency);
}

/** Ghi các đại lý đã chọn từ danh mục qua write path hq-agencies sẵn có. */
export async function saveAgencyBinding({
  mst,
  company = "",
  agencies,
  agency,
  actor = "system",
  detail = "",
  saveAgency = saveHQAgencyRow,
} = {}) {
  return saveAgency(
    {
      mst: text(mst),
      company: text(company),
      agents: normalizeAgenciesInput({ agencies, agency }),
    },
    {
      actor,
      detail: detail || `Cập nhật đại lý HQ cho MST ${text(mst)}`,
    },
  );
}

/** Gỡ toàn bộ đại lý khỏi một MST qua cùng write path hq-agencies. */
export async function removeAgencyBinding({
  mst,
  actor = "system",
  detail = "",
  removeAgency = deleteHQAgencyRow,
} = {}) {
  return removeAgency(text(mst), {
    actor,
    detail: detail || `Gỡ đại lý HQ cho MST ${text(mst)}`,
  });
}

/**
 * Lưu unified assign. `skipAgency` dùng khi phần đại lý đã lưu thành công ở lần submit trước
 * nhưng phần giai đoạn bị máy chủ từ chối: submit lại chỉ recompose periods, không ghi trùng đại lý.
 */
export async function saveUnifiedAssignment({
  mst,
  company = "",
  agencies,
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
  const agencyList = normalizeAgenciesInput({ agencies, agency });
  let agencyOutcome = skippedOutcome();

  if (agencyList.length > 0 && !skipAgency) {
    try {
      const result = await saveAgencyBinding({
        mst,
        company,
        agencies: agencyList,
        actor,
        detail,
        saveAgency,
      });
      agencyOutcome = okOutcome(result);
    } catch (error) {
      agencyOutcome = failedOutcome(error);
    }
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
