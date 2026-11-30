import React, { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { loadXlsx } from "@/lib/loadXlsx.js";
import { applyMstChanges, getMSTMap, MST_KEY } from "@/lib/store.js";
import { refreshSharedKeys } from "@/lib/storageClient.js";
import { classifyMst } from "@/lib/mstValidation.js";
import { toast } from "@/shared/toast";
import { normalizeWorkbookCellText } from "@/components/dataImporter/workbookCellText.js";
import { findCell, toISO } from "@/components/mst-assignment/model/importSheet.js";
import { buildHandoverChanges } from "../model/periodChanges.js";
import { MST_PERIODS_COPY, fillCopyTemplate } from "../mstPeriodsCopy.js";

const copy = MST_PERIODS_COPY;
const errorText = (error) => error?.message || String(error || "");

// Dialog "Nhập danh sách từ Excel" (R10, design 6.7). Phân tích file đúng cách hook import cũ
// làm (loadXlsx + normalizeWorkbookCellText + sheet_to_json raw:false + findCell/toISO của
// importSheet.js) NHƯNG không thừa hưởng thay thế lặng lẽ: ô ngày không rỗng mà không đọc được
// là lỗi dòng, không bao giờ rơi về ngày "Áp dụng từ" đã chọn hay cuối rỗng. Ngày của chính
// dòng (nếu có) được dùng; ô trống mới dùng ngày chọn trong dialog. Ngày kết thúc chỉ kiểm
// hợp lệ (giai đoạn chuyển giao luôn mở đầu cuối theo buildHandoverChanges).

const text = (value) => String(value ?? "").trim();

const displayDate = (isoDate) => (isoDate ? isoDate.split("-").reverse().join("/") : "");

/** Dùng cùng ngữ nghĩa chứa-ngày như getMSTFor: đầu rỗng là vô cực trái, cuối rỗng là vô cực phải. */
const containsDate = (period, date) => {
  const target = date || "0000-00-00";
  const lower = text(period?.effective_from) || "0000-00-00";
  const upper = text(period?.effective_to) || "9999-12-31";
  return lower <= target && target <= upper;
};

const samePersons = (period, input) =>
  text(period?.person_import) === text(input.person_import) &&
  text(period?.person_export) === text(input.person_export) &&
  text(period?.team) === text(input.team);

/** Tách các dòng sheet thành bản ghi thô: trường chữ + ngày đã phân tích + cờ lỗi ngày/MST. */
function parseImportSheetRows(jsonRows) {
  return (Array.isArray(jsonRows) ? jsonRows : [])
    .map((row, index) => {
      const line = Number.isInteger(row?.__rowNum__) ? row.__rowNum__ + 1 : index + 2;
      const mstCell = findCell(row, "mst");
      const mstInfo = classifyMst(mstCell);
      const company = text(findCell(row, "company"));
      const personImport = text(findCell(row, "person_import"));
      const personExport = text(findCell(row, "person_export"));
      const team = text(findCell(row, "team"));
      const fromCell = findCell(row, "effective_from");
      const toCell = findCell(row, "effective_to");
      const fromText = text(fromCell);
      const toText = text(toCell);
      const blank =
        !text(mstCell) && !company && !personImport && !personExport && !team && !fromText && !toText;
      return {
        line,
        blank,
        mst: mstInfo.normalized,
        mstKind: mstInfo.kind,
        mstText: text(mstCell),
        company,
        person_import: personImport,
        person_export: personExport,
        team,
        fromText,
        toText,
        fromISO: toISO(fromCell),
        toISO: toISO(toCell),
      };
    })
    .filter((row) => !row.blank);
}

/**
 * Phân loại dòng nhập (design 6.7): hợp lệ (mới/chuyển giao/không đổi) hay không nhập được.
 * `fallbackFrom` là ngày "Áp dụng từ" chọn trong dialog — chỉ dùng cho dòng có ô ngày TRỐNG.
 * Dòng bằng giai đoạn chứa ngày áp dụng (cùng người nhập/xuất/tổ) là không đổi, không gửi gì.
 */
function classifyImportRows(rawRows, { fallbackFrom = "", periodsByMst = new Map() } = {}) {
  const valid = [];
  const invalid = [];

  for (const row of Array.isArray(rawRows) ? rawRows : []) {
    if (!row.mst) {
      invalid.push({ line: row.line, text: fillCopyTemplate(copy.importErrors.missingMst, { line: row.line }) });
      continue;
    }
    // Cùng chuẩn T4 của hệ thống mới (isRegistrableTaxCode, AssignDialog): chỉ MST 10/13 chữ số
    // được đăng ký; mã "Không có MST" và mã sai định dạng là lỗi dòng, không bao giờ ghi.
    if (row.mstKind === "no_tax_code") {
      invalid.push({
        line: row.line,
        text: fillCopyTemplate(copy.importErrors.noTaxCodeMst, { line: row.line, text: row.mstText }),
      });
      continue;
    }
    if (row.mstKind !== "mst10" && row.mstKind !== "branch13") {
      invalid.push({
        line: row.line,
        text: fillCopyTemplate(copy.importErrors.invalidMst, { line: row.line, text: row.mstText }),
      });
      continue;
    }
    if (row.fromText && !row.fromISO) {
      invalid.push({
        line: row.line,
        text: fillCopyTemplate(copy.importErrors.badDate, { line: row.line, text: row.fromText }),
      });
      continue;
    }
    if (row.toText && !row.toISO) {
      invalid.push({
        line: row.line,
        text: fillCopyTemplate(copy.importErrors.badDate, { line: row.line, text: row.toText }),
      });
      continue;
    }

    const from = row.fromISO || fallbackFrom || "";
    if (row.toISO && from && row.toISO < from) {
      invalid.push({ line: row.line, text: fillCopyTemplate(copy.importErrors.endBeforeStart, { line: row.line }) });
      continue;
    }

    const input = {
      mst: row.mst,
      company: row.company,
      person_import: row.person_import,
      person_export: row.person_export,
      team: row.team,
      from,
    };
    const periods = periodsByMst.get(row.mst) || [];
    const container = periods.find((period) => containsDate(period, from));
    if (container && samePersons(container, input)) {
      valid.push({ ...row, from, resolution: "unchanged", changes: [] });
      continue;
    }

    const result = buildHandoverChanges(periods, input);
    if (!result.ok) {
      invalid.push({
        line: row.line,
        text: fillCopyTemplate(copy.importErrors.refused, { line: row.line, reason: result.message }),
      });
      continue;
    }
    valid.push({ ...row, from, resolution: periods.length > 0 ? "handover" : "new", changes: result.changes });
  }

  return { valid, invalid };
}

const groupPeriodsByMst = (rows) => {
  const map = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row?.mst) continue;
    if (!map.has(row.mst)) map.set(row.mst, []);
    map.get(row.mst).push(row);
  }
  return map;
};

const personsText = (row) => [row.person_import, row.person_export].filter(Boolean).join(" / ") || copy.panel.periodLines.empty;

const SERVER_ROW_ERROR_CODES = new Set(["mst_row_stale", "mst_row_conflict", "mst_row_not_found", "mst_period_overlap"]);

export default function ImportListDialog({ open, onClose, onSaved }) {
  const [rawRows, setRawRows] = useState(null);
  const [applyFrom, setApplyFrom] = useState("");
  const [parseError, setParseError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  // Snapshot giai đoạn trong cache lúc phân tích file; nạp lại sau khi server từ chối vì dữ liệu
  // đổi (design 6.2: dữ liệu phía sau tải lại, dialog giữ nguyên giá trị) rồi phân loại lại.
  const [periodsByMst, setPeriodsByMst] = useState(() => new Map());

  const { valid, invalid } = useMemo(() => {
    if (!rawRows) return { valid: [], invalid: [] };
    return classifyImportRows(rawRows, { fallbackFrom: applyFrom, periodsByMst });
  }, [rawRows, applyFrom, periodsByMst]);

  const counts = useMemo(() => {
    const result = { new: 0, handover: 0, unchanged: 0 };
    for (const row of valid) result[row.resolution] += 1;
    return result;
  }, [valid]);

  const handleFileChange = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setParseError("");
    setSaveError("");
    try {
      const xlsx = await loadXlsx();
      const buffer = await file.arrayBuffer();
      const workbook = xlsx.read(buffer, { type: "array", cellNF: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      normalizeWorkbookCellText(sheet, xlsx);
      const jsonRows = xlsx.utils.sheet_to_json(sheet, { defval: "", raw: false });
      setPeriodsByMst(groupPeriodsByMst(getMSTMap()));
      setRawRows(parseImportSheetRows(jsonRows));
    } catch (error) {
      console.error(error);
      setRawRows(null);
      setParseError(copy.importDialog.readError);
    } finally {
      input.value = "";
    }
  };

  const writtenRows = valid.filter((row) => row.resolution !== "unchanged");

  const handleSave = async () => {
    if (saving || valid.length === 0) return;
    const changes = valid.flatMap((row) => row.changes);
    if (changes.length === 0) {
      toast.info(copy.importDialog.allUnchanged, { prefix: false });
      onClose?.();
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      await applyMstChanges(changes, { source: "import", detail: "Nhập danh sách MST từ Excel" });
      toast.success(fillCopyTemplate(copy.importDialog.toast, { n: writtenRows.length }), { prefix: false });
      onSaved?.({ msts: writtenRows.map((row) => row.mst) });
      onClose?.();
    } catch (error) {
      if (SERVER_ROW_ERROR_CODES.has(error?.code)) {
        // Lô ghi là nguyên tử: chưa có gì được lưu. Lỗi dòng của server nghĩa là cache đã cũ —
        // nạp lại rồi phân loại lại (design 6.2: dialog giữ nguyên giá trị, dữ liệu phía sau tải lại).
        setSaveError(errorText(error));
        refreshSharedKeys([MST_KEY])
          .catch((refreshError) => console.warn("Không nạp lại được gán MST sau khi lưu lỗi", refreshError))
          .then(() => setPeriodsByMst(groupPeriodsByMst(getMSTMap())));
      } else {
        toast.error(errorText(error), { prefix: false });
      }
    } finally {
      setSaving(false);
    }
  };

  const saveLabel =
    invalid.length > 0
      ? fillCopyTemplate(copy.importErrors.saveValid, { n: valid.length })
      : fillCopyTemplate(copy.importErrors.saveAll, { n: valid.length });

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.importDialog.title}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">
            {copy.importDialog.pickFileHint}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-ds-text-secondary">
              <span>{copy.importDialog.fileLabel}</span>
              <input
                type="file"
                accept=".xlsx,.xls"
                aria-label={copy.importDialog.fileLabel}
                onChange={handleFileChange}
                className="h-9 w-64 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 py-1 text-sm text-ds-text-primary"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-ds-text-secondary">
              <span>{copy.importDialog.applyFromLabel}</span>
              <input
                type="date"
                aria-label={copy.importDialog.applyFromLabel}
                value={applyFrom}
                onChange={(event) => setApplyFrom(event.target.value)}
                className="h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary"
              />
            </label>
            <p className="text-xs text-ds-text-muted">{copy.importDialog.applyFromHint}</p>
          </div>

          {parseError ? (
            <div
              className="rounded-md border border-ds-destructive/40 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive"
              role="alert"
            >
              {parseError}
            </div>
          ) : null}

          {rawRows !== null && rawRows.length === 0 ? (
            <p className="text-sm text-ds-text-primary">{copy.importDialog.emptyFile}</p>
          ) : null}

          {rawRows !== null && rawRows.length > 0 ? (
            <>
              <p className="text-sm font-medium text-ds-text-primary">
                <span>{fillCopyTemplate(copy.importDialog.validHeading, { n: valid.length })}</span>
                {" — "}
                <span>
                  {fillCopyTemplate(copy.importDialog.summaryCounts, {
                    newCount: counts.new,
                    handoverCount: counts.handover,
                    unchangedCount: counts.unchanged,
                  })}
                </span>
              </p>

              {valid.length > 0 ? (
                <div className="max-h-56 overflow-y-auto overscroll-contain rounded-md border border-ds-border-subtle bg-ds-surface-card">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr>
                        {[copy.importDialog.columns.line, copy.importDialog.columns.mst, copy.importDialog.columns.persons, copy.importDialog.columns.from, copy.importDialog.columns.result].map(
                          (column) => (
                            <th
                              key={column}
                              className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap"
                            >
                              {column}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody className="[&>tr:last-child>td]:border-b-0">
                      {valid.map((row) => (
                        <tr key={`${row.line}-${row.mst}`}>
                          <td className="border-b border-ds-border-subtle px-2.5 py-1 tabular-nums">{row.line}</td>
                          <td className="border-b border-ds-border-subtle px-2.5 py-1 whitespace-nowrap tabular-nums">
                            {row.mst}
                          </td>
                          <td className="border-b border-ds-border-subtle px-2.5 py-1">{personsText(row)}</td>
                          <td className="border-b border-ds-border-subtle px-2.5 py-1 whitespace-nowrap tabular-nums">
                            {row.from ? displayDate(row.from) : copy.panel.range.fromStart}
                          </td>
                          <td className="border-b border-ds-border-subtle px-2.5 py-1 whitespace-nowrap">
                            {copy.importDialog.resolution[row.resolution]}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {invalid.length > 0 ? (
                <div className="rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2">
                  <p className="text-sm font-medium text-ds-warning-text">
                    {fillCopyTemplate(copy.importErrors.heading, { n: invalid.length })}
                  </p>
                  <ul className="mt-1 list-disc ps-5 text-sm text-ds-warning-text">
                    {invalid.map((row) => (
                      <li key={`invalid-${row.line}`}>{row.text}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {valid.length === 0 ? (
                <p className="text-sm font-medium text-ds-text-primary" role="alert">
                  {copy.importErrors.allInvalid}
                </p>
              ) : null}
            </>
          ) : null}

          {saveError ? (
            <div
              className="rounded-md border border-ds-destructive/40 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive"
              role="alert"
            >
              {saveError}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={saving}>
            {copy.importDialog.cancel}
          </Button>
          {rawRows !== null && valid.length > 0 ? (
            <Button type="button" onClick={handleSave} disabled={saving}>
              {saving ? copy.importDialog.saving : saveLabel}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
