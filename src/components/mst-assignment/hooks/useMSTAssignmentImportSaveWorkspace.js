import { useCallback, useRef, useState } from "react";

import { loadXlsx } from "@/lib/loadXlsx.js";
import { getMSTMap, upsertMSTRows } from "@/lib/store.js";
import {
  MST_SAVE_CONFIRM,
  buildMstSaveConfirmMessage,
  classifyMst,
  collectMstWarnings,
  formatMstImportWarnings,
} from "@/lib/mstValidation.js";
import { normalizeWorkbookCellText } from "@/components/dataImporter/workbookCellText.js";
import { sortMSTRows } from "@/components/mst-assignment/model/displaySelectors.js";

export function appendImportedKeys(prev, keys = []) {
  if (!Array.isArray(keys) || !keys.length) {
    return prev;
  }

  let changed = false;
  const next = new Set(prev);
  keys.forEach((key) => {
    if (key && !next.has(key)) {
      next.add(key);
      changed = true;
    }
  });

  return changed ? next : prev;
}

export function mergeImportedRows(existingRows, importedRows, helpers) {
  const { createRowState, makeRowKey } = helpers;
  const byKey = new Map();
  const newRowKeys = [];

  for (const row of existingRows) {
    byKey.set(makeRowKey(row), { ...row });
  }

  for (const row of importedRows) {
    const key = makeRowKey(row);
    const previous = byKey.get(key);

    if (previous) {
      byKey.set(
        key,
        createRowState(
          { ...previous, ...row },
          {
            originalKey: previous.__originalKey,
            isNew: previous.__isNew,
          }
        )
      );
      continue;
    }

    byKey.set(key, createRowState(row, { isNew: true }));
    newRowKeys.push(key);
  }

  return {
    nextRows: sortMSTRows(Array.from(byKey.values())),
    newRowKeys,
  };
}

/** Cảnh báo MST theo dòng file (QĐ-4): không bỏ dòng, chỉ báo. Số dòng = __rowNum__ + 1 của SheetJS, nếu thiếu thì index + 2 (dòng 1 là header). */
export function collectSheetMstWarnings(jsonRows, findCell) {
  return collectMstWarnings(
    (jsonRows || []).map((row, index) => ({
      where: `Dòng ${Number.isInteger(row?.__rowNum__) ? row.__rowNum__ + 1 : index + 2}`,
      raw: findCell(row, "mst"),
    }))
  );
}

function mapSheetRows(jsonRows, { applyFrom, findCell, normalizeStatusLabel, toISO }) {
  return jsonRows
    .map((row) => {
      const mst = classifyMst(findCell(row, "mst")).normalized;
      if (!mst) return null;

      return {
        mst,
        company: String(findCell(row, "company") ?? "").trim(),
        person_import: String(findCell(row, "person_import") ?? "").trim(),
        person_export: String(findCell(row, "person_export") ?? "").trim(),
        team: String(findCell(row, "team") ?? "").trim(),
        effective_from: toISO(findCell(row, "effective_from")) || applyFrom || "",
        effective_to: toISO(findCell(row, "effective_to")) || "",
        status: normalizeStatusLabel(findCell(row, "status")),
      };
    })
    .filter(Boolean);
}

/** Dòng mới hoặc đã đổi MST so với lúc tải: cần kiểm MST trước khi lưu. */
export function collectRowsMstEntries(rows) {
  return (rows || [])
    .filter((row) => row?.__isNew || !String(row?.__originalKey ?? "").startsWith(`${row?.mst ?? ""}__`))
    .map((row) => ({ where: String(row?.company ?? "").trim() || "(chưa có tên công ty)", raw: row?.mst }));
}

function hasValidDateRange(row) {
  if (!row?.effective_from || !row?.effective_to) {
    return true;
  }
  return row.effective_to >= row.effective_from;
}

const NOOP_ALERT = () => {};

export default function useMSTAssignmentImportSaveWorkspace({
  actor,
  applyFrom,
  helpers,
  isReadOnly,
  refreshHistory,
  rows,
  originalRows,
  setOriginalRows,
  setRecentlyImportedKeys,
  setRows,
  goToFirstPage,
  alertFn = typeof window !== "undefined" && typeof window.alert === "function"
    ? window.alert.bind(window)
    : NOOP_ALERT,
  confirmFn = typeof window !== "undefined" && typeof window.confirm === "function"
    ? (message) => Promise.resolve(window.confirm(message))
    : () => Promise.resolve(true),
  loadRows = getMSTMap,
  persistRows = upsertMSTRows,
  xlsx = null,
  xlsxLoader = loadXlsx,
}) {
  const fileRef = useRef(null);
  const [selectedFileName, setSelectedFileName] = useState("");

  const markRecentlyImported = useCallback(
    (keys = []) => {
      setRecentlyImportedKeys((prev) => appendImportedKeys(prev, keys));
    },
    [setRecentlyImportedKeys]
  );

  const clearSelectedFile = useCallback(() => {
    if (fileRef.current) {
      fileRef.current.value = "";
    }
    setSelectedFileName("");
  }, []);

  const handleFileChange = useCallback((event) => {
    const name = event?.target?.files?.[0]?.name || "";
    setSelectedFileName(name);
  }, []);

  const onImportXLSX = useCallback(async () => {
    if (isReadOnly) {
      alertFn("Bạn không có quyền import bảng MST. Đăng nhập bằng tài khoản được cấp quyền để tiếp tục.");
      return;
    }

    const file = fileRef.current?.files?.[0];
    if (!file) {
      alertFn("Chưa chọn file .xlsx/.xls");
      return;
    }

    try {
      const activeXlsx = xlsx ?? (await xlsxLoader());
      const buffer = await file.arrayBuffer();
      const workbook = activeXlsx.read(buffer, { type: "array", cellNF: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      normalizeWorkbookCellText(sheet, activeXlsx);
      const jsonRows = activeXlsx.utils.sheet_to_json(sheet, {
        defval: "",
        raw: false,
      });
      const mstWarnings = collectSheetMstWarnings(jsonRows, helpers.findCell);

      const mappedRows = mapSheetRows(jsonRows, {
        applyFrom,
        findCell: helpers.findCell,
        normalizeStatusLabel: helpers.normalizeStatusLabel,
        toISO: helpers.toISO,
      });

      if (!mappedRows.length) {
        alertFn("Không thấy dữ liệu hợp lệ trong file.");
        return;
      }

      const sanitizedRows = mappedRows.filter((item) => {
        if (!hasValidDateRange(item)) {
          console.warn("Bỏ qua dòng do ngày kết thúc nhỏ hơn ngày bắt đầu", item);
          return false;
        }
        return true;
      });

      if (!sanitizedRows.length) {
        alertFn("Tất cả dòng trong file bị bỏ qua vì ngày kết thúc nhỏ hơn ngày bắt đầu.");
        return;
      }

      const { nextRows, newRowKeys } = mergeImportedRows(rows, sanitizedRows, helpers);
      setRows(nextRows);
      goToFirstPage();
      markRecentlyImported(newRowKeys);
      alertFn(`Đọc file thành công: ${sanitizedRows.length} dòng. Bấm Lưu để ghi.${mstWarnings.length ? ` Cảnh báo MST (${mstWarnings.length} dòng, vẫn giữ trong bảng): ${formatMstImportWarnings(mstWarnings)}.` : ""}`);
    } catch (error) {
      console.error(error);
      alertFn("Không thể đọc file .xlsx — kiểm tra lại định dạng.");
    } finally {
      clearSelectedFile();
    }
  }, [
    alertFn,
    applyFrom,
    clearSelectedFile,
    goToFirstPage,
    helpers,
    isReadOnly,
    markRecentlyImported,
    rows,
    setRows,
    xlsx,
    xlsxLoader,
  ]);

  const onSave = useCallback(async () => {
    if (isReadOnly) {
      alertFn("Bạn không có quyền lưu bảng MST.");
      return;
    }

    const mstWarning = buildMstSaveConfirmMessage(collectRowsMstEntries(rows));
    if (mstWarning && !(await confirmFn(mstWarning, MST_SAVE_CONFIRM))) return;

    // Chờ máy chủ xác nhận rồi mới nạp lại bảng và báo. `baseline` là dữ liệu lúc tải trang, để dòng người khác vừa
    // thêm không bị coi là đã xóa.
    let result;
    try {
      result = await persistRows(rows, {
        actor,
        detail: "Cập nhật gán MST từ giao diện",
        baseline: originalRows,
      });
    } catch (error) {
      console.error(error);
      alertFn(`Lưu thất bại: ${error?.message || "lỗi không rõ"}`);
      return;
    }

    refreshHistory();

    const synced = sortMSTRows(loadRows()).map((row) =>
      helpers.createRowState(row, {
        originalKey: helpers.makeRowKey(row),
        isNew: false,
      })
    );

    setRows(synced);
    setOriginalRows(synced);
    setRecentlyImportedKeys(new Set());

    const hqFailed = result?.hq?.failed ?? [];
    if (hqFailed.length > 0) {
      const reasons = hqFailed.map((entry) => `${entry.mst} – ${entry.message}`).join("; ");
      alertFn(`Đã lưu gán MST. Chưa lưu được Đại lý HQ cho ${hqFailed.length} MST: ${reasons}. Vui lòng thử lại.`);
      return;
    }
    if (result?.hq?.declarationsError) {
      alertFn(`Đã lưu gán MST và Đại lý HQ. Chưa cập nhật được Đại lý HQ trên tờ khai (${result.hq.declarationsError}). Vui lòng thử lại.`);
      return;
    }
    alertFn("Lưu thành công!");
  }, [
    actor,
    alertFn,
    confirmFn,
    helpers,
    isReadOnly,
    loadRows,
    originalRows,
    persistRows,
    refreshHistory,
    rows,
    setOriginalRows,
    setRecentlyImportedKeys,
    setRows,
  ]);

  return {
    fileRef,
    selectedFileName,
    handleFileChange,
    markRecentlyImported,
    onImportXLSX,
    onSave,
  };
}
