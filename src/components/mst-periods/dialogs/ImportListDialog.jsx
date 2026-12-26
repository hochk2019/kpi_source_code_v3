import React, { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { loadXlsx } from "@/lib/loadXlsx.js";
import { applyMstChanges, getHQAgencies, getMSTMap, HQ_KEY, MST_KEY, upsertHQAgencies } from "@/lib/store.js";
import { formatHqSaveStepError } from "@/lib/hqAgencies.js";
import { refreshSharedKeys } from "@/lib/storageClient.js";
import { classifyMst, isAssignableMstKind } from "@/lib/mstValidation.js";
import { normalizeAgencyLabel } from "../../../../packages/domain/src/agencyLabel.js";
import { resolveAgencyCell } from "@/components/hq-agency-catalog/model/agencyCatalogModel.js";
import { toast } from "@/shared/toast";
import { normalizeWorkbookCellText } from "@/components/dataImporter/workbookCellText.js";
import { findCell, suggestUsDateSwap, toISO } from "@/components/mst-assignment/model/importSheet.js";
import {
  MST_IMPORT_TEMPLATE_FILE_NAME,
  buildMstImportTemplateSheets,
} from "@/components/mst-assignment/model/importTemplate.js";
import { buildHandoverChanges } from "../model/periodChanges.js";
import { MST_PERIODS_COPY, fillCopyTemplate } from "../mstPeriodsCopy.js";

const copy = MST_PERIODS_COPY;
const errorText = (error) => error?.message || String(error || "");

// Dialog "Nhập danh sách từ Excel" (R10, design 6.7). Phân tích file đúng cách hook import cũ
// làm (loadXlsx + normalizeWorkbookCellText + sheet_to_json raw:false + findCell/toISO của
// importSheet.js) NHƯNG không thừa hưởng thay thế lặng lẽ: ô ngày không rỗng mà không đọc được
// là lỗi dòng, không bao giờ rơi về ngày "Áp dụng từ" đã chọn hay cuối rỗng. Ngày của chính
// dòng (nếu có) được dùng; ô trống mới dùng ngày chọn trong dialog. Ngày kết thúc được gửi
// đúng như đã nhập; hết ngày cuối vẫn hiệu lực, ngày kế tiếp thì hết.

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

const sameAgencyLabels = (left = [], right = []) => {
  const normalizeSet = (values) => new Set(
    (Array.isArray(values) ? values : [])
      .map((value) => normalizeAgencyLabel(value))
      .filter(Boolean),
  );
  const a = normalizeSet(left);
  const b = normalizeSet(right);
  return a.size === b.size && Array.from(a).every((value) => b.has(value));
};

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
      const agencyText = text(findCell(row, "agency"));
      const fromCell = findCell(row, "effective_from");
      const toCell = findCell(row, "effective_to");
      const fromText = text(fromCell);
      const toText = text(toCell);
      const blank =
        !text(mstCell) && !company && !personImport && !personExport && !team && !agencyText && !fromText && !toText;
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
        agencyText,
        fromText,
        toText,
        fromISO: toISO(fromCell),
        toISO: toISO(toCell),
      };
    })
    .filter((row) => !row.blank);
}

/** Câu lỗi ngày không đọc được; khi có vẻ là kiểu Mỹ tháng/ngày thì gợi ý luôn cách viết lại. */
const badDateText = (line, text) => {
  const fixed = suggestUsDateSwap(text);
  return fixed
    ? fillCopyTemplate(copy.importErrors.usDate, { line, text, fixed })
    : fillCopyTemplate(copy.importErrors.badDate, { line, text });
};

/**
 * Phân loại dòng nhập (design 6.7): hợp lệ (mới/chuyển giao/không đổi) hay không nhập được.
 * `fallbackFrom` là ngày "Áp dụng từ" chọn trong dialog — chỉ dùng cho dòng có ô ngày TRỐNG.
 * Dòng bằng giai đoạn chứa ngày áp dụng (cùng người nhập/xuất/tổ) là không đổi, không gửi gì.
 */
function classifyImportRows(rawRows, { fallbackFrom = "", periodsByMst = new Map(), bindingsByMst = new Map(), agencyItems = [] } = {}) {
  const valid = [];
  const invalid = [];

  for (const row of Array.isArray(rawRows) ? rawRows : []) {
    if (!row.mst) {
      invalid.push({ line: row.line, text: fillCopyTemplate(copy.importErrors.missingMst, { line: row.line }) });
      continue;
    }
    // Cùng chuẩn với isRegistrableTaxCode: MST 10, 12 hoặc 13 chữ số được đăng ký.
    // Mã "Không có MST" và mã sai định dạng là lỗi dòng, không bao giờ ghi.
    if (row.mstKind === "no_tax_code") {
      invalid.push({
        line: row.line,
        text: fillCopyTemplate(copy.importErrors.noTaxCodeMst, { line: row.line, text: row.mstText }),
      });
      continue;
    }
    if (!isAssignableMstKind(row.mstKind)) {
      invalid.push({
        line: row.line,
        text: fillCopyTemplate(copy.importErrors.invalidMst, { line: row.line, text: row.mstText }),
      });
      continue;
    }
    if (row.fromText && !row.fromISO) {
      invalid.push({ line: row.line, text: badDateText(row.line, row.fromText) });
      continue;
    }
    if (row.toText && !row.toISO) {
      invalid.push({ line: row.line, text: badDateText(row.line, row.toText) });
      continue;
    }

    const from = row.fromISO || fallbackFrom || "";
    if (row.toISO && from && row.toISO < from) {
      invalid.push({ line: row.line, text: fillCopyTemplate(copy.importErrors.endBeforeStart, { line: row.line }) });
      continue;
    }

    let agencyLabels = null;
    if (row.agencyText) {
      const resolved = resolveAgencyCell(row.agencyText, agencyItems);
      if (resolved.unknown.length > 0) {
        invalid.push({
          line: row.line,
          text: fillCopyTemplate(copy.importErrors.unknownAgency, { line: row.line, text: resolved.unknown[0] }),
        });
        continue;
      }
      agencyLabels = Array.from(new Set(resolved.labels));
    }
    const agencyChange = agencyLabels !== null && !sameAgencyLabels(agencyLabels, bindingsByMst.get(row.mst)?.agents || []);

    const input = {
      mst: row.mst,
      company: row.company,
      person_import: row.person_import,
      person_export: row.person_export,
      team: row.team,
      from,
      to: row.toISO || "",
    };
    const periods = periodsByMst.get(row.mst) || [];
    const container = periods.find((period) => containsDate(period, from));
    const sameEnd = !row.toISO || text(container?.effective_to) === row.toISO;
    if (container && samePersons(container, input) && sameEnd) {
      valid.push({ ...row, from, resolution: "unchanged", changes: [], agencyLabels, agencyChange });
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
    valid.push({ ...row, from, resolution: periods.length > 0 ? "handover" : "new", changes: result.changes, agencyLabels, agencyChange });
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

const mapBindingsByMst = (rows) => new Map(
  (Array.isArray(rows) ? rows : []).filter((row) => row?.mst).map((row) => [row.mst, row]),
);

const buildAgencyRows = (agencyRows) => {
  const rowsByMst = new Map(getHQAgencies().map((row) => [row.mst, row]));
  const periods = groupPeriodsByMst(getMSTMap());
  for (const row of Array.isArray(agencyRows) ? agencyRows : []) {
    if (!row?.agencyChange || !Array.isArray(row.agencyLabels)) continue;
    const existing = rowsByMst.get(row.mst);
    rowsByMst.set(row.mst, {
      mst: row.mst,
      company: text(row.company) || text(existing?.company) || text(periods.get(row.mst)?.[0]?.company),
      agents: row.agencyLabels,
    });
  }
  return Array.from(rowsByMst.values());
};

const personsText = (row) => [row.person_import, row.person_export].filter(Boolean).join(" / ") || copy.panel.periodLines.empty;

const SERVER_ROW_ERROR_CODES = new Set(["mst_row_stale", "mst_row_conflict", "mst_row_not_found", "mst_period_overlap"]);

export default function ImportListDialog({ open, onClose, onSaved, actor = "", agencyItems = [], agencyCatalogLoading = false, agencyCatalogError = null, onAgencyCatalogReload = null }) {
  const [rawRows, setRawRows] = useState(null);
  const [applyFrom, setApplyFrom] = useState("");
  const [parseError, setParseError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [agencySaveError, setAgencySaveError] = useState("");
  const [pendingAgencyRows, setPendingAgencyRows] = useState(null);
  const [saving, setSaving] = useState(false);
  // Snapshot giai đoạn trong cache lúc phân tích file; nạp lại sau khi server từ chối vì dữ liệu
  // đổi (design 6.2: dữ liệu phía sau tải lại, dialog giữ nguyên giá trị) rồi phân loại lại.
  const [periodsByMst, setPeriodsByMst] = useState(() => new Map());
  const [bindingsByMst, setBindingsByMst] = useState(() => new Map());

  useEffect(() => {
    if (!open) return;
    refreshSharedKeys([MST_KEY, HQ_KEY])
      .catch((error) => console.warn("Không nạp được dữ liệu nhập MST", error))
      .then(() => {
        setPeriodsByMst(groupPeriodsByMst(getMSTMap()));
        setBindingsByMst(mapBindingsByMst(getHQAgencies()));
      });
  }, [open]);

  const catalogGateNeeded = Boolean(rawRows?.some((row) => row.agencyText)) && (agencyCatalogLoading || agencyCatalogError);

  const { valid, invalid } = useMemo(() => {
    if (!rawRows || catalogGateNeeded) return { valid: [], invalid: [] };
    return classifyImportRows(rawRows, { fallbackFrom: applyFrom, periodsByMst, bindingsByMst, agencyItems });
  }, [rawRows, applyFrom, periodsByMst, bindingsByMst, agencyItems, catalogGateNeeded]);

  const counts = useMemo(() => {
    const result = { new: 0, handover: 0, unchanged: 0 };
    for (const row of valid) result[row.resolution] += 1;
    return result;
  }, [valid]);
  const agencyUpdateCount = useMemo(() => valid.filter((row) => row.agencyChange).length, [valid]);

  const handleDownloadTemplate = async () => {
    try {
      const xlsx = await loadXlsx();
      const { dataRows, guideRows } = buildMstImportTemplateSheets();
      const workbook = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet(dataRows), "Gan MST");
      xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet(guideRows), "Huong dan");
      xlsx.writeFile(workbook, MST_IMPORT_TEMPLATE_FILE_NAME);
    } catch (error) {
      console.error(error);
      toast.error(copy.importDialog.templateError, { prefix: false });
    }
  };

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
      setBindingsByMst(mapBindingsByMst(getHQAgencies()));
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

  const writeAgencyRows = async (rows) => {
    await upsertHQAgencies(buildAgencyRows(rows), {
      actor: actor || "system",
      detail: "Nhập danh sách MST từ Excel",
    });
  };

  const finishSaved = () => {
    if (writtenRows.length > 0) {
      toast.success(fillCopyTemplate(copy.importDialog.toast, { n: writtenRows.length }), { prefix: false });
    } else if (agencyUpdateCount > 0) {
      toast.success(fillCopyTemplate(copy.importDialog.agencyToast, { n: agencyUpdateCount }), { prefix: false });
    }
    onSaved?.({ msts: writtenRows.map((row) => row.mst) });
    onClose?.();
  };

  // Đại lý đã lưu xong nhưng bước kéo theo lỗi (HqSaveStepError, cờ agenciesSaved) thì câu lỗi
  // không được nói "Chưa lưu được đại lý" — formatHqSaveStepError đã nêu đúng bước nào chưa xong.
  const agencyErrorText = (error) =>
    error?.agenciesSaved
      ? fillCopyTemplate(copy.importDialog.agencyStepsFailed, { message: formatHqSaveStepError(error) })
      : fillCopyTemplate(copy.importDialog.agencySaveFailed, { message: errorText(error) });

  // Server báo đại lý không còn trong danh mục: nạp lại danh mục — useMemo phân loại lại sẽ đưa
  // dòng dùng đại lý đó về lỗi "không tìm thấy đại lý" để người dùng sửa file (design 7A-F5).
  const reloadCatalogOnUnknown = (error) => {
    if (error?.code === "hq_agency_unknown") onAgencyCatalogReload?.()?.catch?.(() => {});
  };

  const handleAgencyRetry = async () => {
    if (saving || !pendingAgencyRows) return;
    setSaving(true);
    setAgencySaveError("");
    try {
      await refreshSharedKeys([HQ_KEY]);
      await writeAgencyRows(pendingAgencyRows);
      setPendingAgencyRows(null);
      finishSaved();
    } catch (error) {
      setAgencySaveError(agencyErrorText(error));
      reloadCatalogOnUnknown(error);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (saving || valid.length === 0) return;
    const changes = valid.flatMap((row) => row.changes);
    const agencyRows = valid.filter((row) => row.agencyChange);
    if (changes.length === 0 && agencyRows.length === 0) {
      toast.info(copy.importDialog.allUnchanged, { prefix: false });
      onClose?.();
      return;
    }
    setSaving(true);
    setSaveError("");
    setAgencySaveError("");
    try {
      if (changes.length > 0) {
        await applyMstChanges(changes, { source: "import", detail: "Nhập danh sách MST từ Excel" });
      }
      if (agencyRows.length > 0) {
        try {
          await writeAgencyRows(agencyRows);
        } catch (agencyError) {
          setPendingAgencyRows(agencyRows);
          setAgencySaveError(agencyErrorText(agencyError));
          reloadCatalogOnUnknown(agencyError);
          return;
        }
      }
      finishSaved();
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
              <DateInput
                aria-label={copy.importDialog.applyFromLabel}
                value={applyFrom}
                onChange={(event) => setApplyFrom(event.target.value)}
                className="h-9 w-44 border-ds-border-strong bg-ds-surface-card text-sm text-ds-text-primary"
              />
            </label>
            <p className="text-xs text-ds-text-muted">{copy.importDialog.applyFromHint}</p>
          </div>
          <div>
            <Button type="button" variant="outline" size="sm" onClick={handleDownloadTemplate}>
              <Download className="size-4" aria-hidden="true" />
              {copy.importDialog.downloadTemplate}
            </Button>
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

          {catalogGateNeeded ? (
            <p className="text-sm font-medium text-ds-text-primary" role="alert">
              {copy.importDialog.catalogLoadError}
            </p>
          ) : null}

          {!catalogGateNeeded && rawRows !== null && rawRows.length > 0 ? (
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
                  {agencyUpdateCount > 0 ? fillCopyTemplate(copy.importDialog.agencyCount, { count: agencyUpdateCount }) : ""}
                </span>
              </p>

              {valid.length > 0 ? (
                <div className="max-h-56 overflow-y-auto overscroll-contain rounded-md border border-ds-border-subtle bg-ds-surface-card">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr>
                        {[copy.importDialog.columns.line, copy.importDialog.columns.mst, copy.importDialog.columns.persons, copy.importDialog.columns.agency, copy.importDialog.columns.from, copy.importDialog.columns.result].map(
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
                          <td className="border-b border-ds-border-subtle px-2.5 py-1">
                            {Array.isArray(row.agencyLabels) ? row.agencyLabels.join(", ") : ""}
                          </td>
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

          {agencySaveError ? (
            <div
              className="rounded-md border border-ds-destructive/40 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive"
              role="alert"
            >
              {agencySaveError}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={saving}>
            {copy.importDialog.cancel}
          </Button>
          {pendingAgencyRows ? (
            <Button type="button" onClick={handleAgencyRetry} disabled={saving}>
              {saving ? copy.importDialog.saving : copy.importDialog.retryAgency}
            </Button>
          ) : rawRows !== null && valid.length > 0 ? (
            <Button type="button" onClick={handleSave} disabled={saving}>
              {saving ? copy.importDialog.saving : saveLabel}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
