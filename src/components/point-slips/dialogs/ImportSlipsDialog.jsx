import React, { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { loadXlsx } from "@/lib/loadXlsx.js";
import { toast } from "@/shared/toast";
import { buildServiceTemplate, buildTemplateSheets, sheetRowsToImportRows } from "../model/excel.js";
import { getCustomers } from "../../service-customers/customers.js";
import { formatDisplayDate } from "../../../../packages/domain/src/format.js";
import { formatPoints } from "../model/slipView.js";
import { EXCEL as copy, FORM, fillCopy } from "../pointSlipsCopy.js";

// Hộp thoại nhập phiếu từ Excel (design 5.7, copy 6.7). File chỉ đọc trong trình duyệt;
// máy chủ nhận rows JSON đã bóc theo tiêu đề cột, không nhận file Excel.
const TOUCH_BUTTON_CLASS = "h-11 sm:h-8";
const TEMPLATE_FILE_NAME = "phieu-diem-mau.xlsx";

const parseCopyErrors = new Set([copy.errorNoColumns, copy.errorNoRows]);

const rowsByExcelNumber = (rows) => {
  const map = new Map();
  for (const row of Array.isArray(rows) ? rows : []) map.set(row.row, row);
  return map;
};

const declarationText = (planned, inputRow) => {
  const references = planned?.fields && Array.isArray(planned.fields.references) ? planned.fields.references : null;
  if (references && references.length) return references.join(", ");
  return inputRow?.declarations ?? "";
};

export default function ImportSlipsDialog({
  open = false,
  types = [],
  viewer = { kind: "" },
  autoApprove = { enabled: false },
  onClose = () => {},
  onPreview = async () => ({ rows: [], valid: 0, invalid: 0 }),
  onCommit = async () => ({ created: 0, skipped: [] }),
}) {
  const inputRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPreview(null);
    setError("");
    setBusy(false);
  }, [open]);

  const validCount = Number(preview?.plan?.valid) || 0;
  const invalidCount = Number(preview?.plan?.invalid) || 0;
  const totalCount = preview?.rows?.length ?? 0;
  const inputRows = useMemo(() => rowsByExcelNumber(preview?.rows), [preview]);
  const hint = viewer.kind === "approver" ? FORM.hintApprover : autoApprove.enabled ? FORM.hintAutoApprove : FORM.hintPending;

  const downloadTemplate = async (forServices = false) => {
    setError("");
    setBusy(true);
    try {
      const xlsx = await loadXlsx();
      const { dataRows, typeRows, customerRows } = forServices
        ? buildServiceTemplate(types, (await getCustomers()).items)
        : buildTemplateSheets(types);
      const workbook = xlsx.utils.book_new();
      const sheet = xlsx.utils.aoa_to_sheet(dataRows);
      sheet["!cols"] = [26, 38, 12, 24, 12, 18, 20, 36, 43, 22].map((wch) => ({ wch }));
      xlsx.utils.book_append_sheet(workbook, sheet, "Phiếu điểm");
      xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet(typeRows), "Loại phiếu");
      if (customerRows) {
        const directory = xlsx.utils.aoa_to_sheet(customerRows);
        directory["!cols"] = [43, 55, 18, 30].map((wch) => ({ wch }));
        xlsx.utils.book_append_sheet(workbook, directory, "Bên thuê");
      }
      xlsx.writeFile(workbook, forServices ? "phieu-dich-vu-mau.xlsx" : TEMPLATE_FILE_NAME);
    } catch (err) {
      setError(err?.message || "Chưa tải được mẫu. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  };

  const readFileRows = async (file) => {
    const xlsx = await loadXlsx();
    const buffer = await file.arrayBuffer();
    const workbook = xlsx.read(buffer, { type: "array", dateNF: "dd/mm/yyyy" });
    const firstSheetName = workbook?.SheetNames?.[0];
    const sheet = firstSheetName ? workbook.Sheets?.[firstSheetName] : null;
    if (!sheet) throw new Error(copy.errorUnreadable);
    const sheetRows = xlsx.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" });
    return sheetRowsToImportRows(sheetRows);
  };

  const handleFileChange = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      let rows;
      try {
        rows = await readFileRows(file);
      } catch (readError) {
        const message = parseCopyErrors.has(readError?.message) ? readError.message : copy.errorUnreadable;
        throw new Error(message);
      }
      const plan = await onPreview(rows);
      setPreview({ fileName: file.name ?? "", rows, plan });
    } catch (err) {
      setPreview(null);
      setError(err?.message ?? String(err));
    } finally {
      input.value = "";
      setBusy(false);
    }
  };

  const commit = async () => {
    if (!preview || validCount === 0 || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await onCommit(preview.rows);
      const created = Number(result?.created) || 0;
      const skippedCount = Array.isArray(result?.skipped) ? result.skipped.length : 0;
      const template = skippedCount > 0 ? copy.toastImported : copy.toastImportedNoSkip;
      toast.success(fillCopy(template, { a: created, b: skippedCount }), { prefix: false });
      onClose();
    } catch (err) {
      setError(err?.message ?? String(err));
    } finally {
      setBusy(false);
    }
  };

  const chooseOtherFile = () => {
    setPreview(null);
    setError("");
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : null)}>
      <DialogContent className="sm:max-w-[900px]" aria-label={copy.dialogTitle}>
        <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.dialogTitle}</DialogTitle>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls"
          aria-label={copy.pickFile}
          className="hidden"
          onChange={(event) => {
            void handleFileChange(event);
          }}
        />
        {!preview ? (
          <>
            <div className="flex flex-col gap-2 text-sm text-ds-text-secondary">
              <p>{copy.step1Line1}</p>
              <p>{copy.step1Line2}</p>
              <p>Với phiếu dịch vụ, sao chép mã từ trang “Bên thuê” trong mẫu dịch vụ và điền ngày làm theo dạng dd/mm/yyyy.</p>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-ds-destructive-text">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" size="sm" className={TOUCH_BUTTON_CLASS} disabled={busy} onClick={() => void downloadTemplate()}>
                {copy.downloadTemplate}
              </Button>
              <Button type="button" variant="secondary" size="sm" className={TOUCH_BUTTON_CLASS} disabled={busy} onClick={() => void downloadTemplate(true)}>
                Tải mẫu dịch vụ
              </Button>
              <Button type="button" size="sm" className={TOUCH_BUTTON_CLASS} disabled={busy} onClick={() => inputRef.current?.click()}>
                {copy.pickFile}
              </Button>
              <div className="ml-auto">
                <Button type="button" variant="secondary" size="sm" className={TOUCH_BUTTON_CLASS} disabled={busy} onClick={onClose}>
                  {copy.close}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-ds-text-secondary">
              {fillCopy(copy.step2Summary, {
                fileName: preview.fileName,
                n: totalCount,
                a: validCount,
                b: invalidCount,
              })}
            </p>
            <div className="max-h-[50vh] overflow-auto rounded-md border border-ds-border-subtle">
              <table className="w-full min-w-[720px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-ds-border-subtle text-left text-xs font-medium text-ds-text-muted">
                    <th scope="col" className="px-2 py-2">{copy.colRow}</th>
                    <th scope="col" className="px-2 py-2">{copy.colStaff}</th>
                    <th scope="col" className="px-2 py-2">{copy.colType}</th>
                    <th scope="col" className="px-2 py-2">{copy.colDeclarationPreview}</th>
                    <th scope="col" className="px-2 py-2 text-right">{copy.colPoints}</th>
                    <th scope="col" className="px-2 py-2">{copy.colCheck}</th>
                  </tr>
                </thead>
                <tbody>
                  {(Array.isArray(preview.plan?.rows) ? preview.plan.rows : []).map((planned) => {
                    const inputRow = inputRows.get(planned.row) ?? {};
                    const resultText = planned.ok ? planned.message || copy.rowValid : fillCopy(copy.rowInvalid, { error: planned.message ?? "" });
                    return (
                      <tr key={planned.row} className="border-b border-ds-border-subtle last:border-b-0">
                        <td className="px-2 py-1.5 text-right tabular-nums text-ds-text-secondary">{planned.row}</td>
                        <td className="px-2 py-1.5 text-ds-text-primary">{planned.staffName ?? inputRow.staff ?? ""}</td>
                        <td className="px-2 py-1.5 text-ds-text-primary">{planned.fullLabel ?? inputRow.type ?? ""}</td>
                        <td className="px-2 py-1.5 text-xs text-ds-text-primary">
                          <span className="font-mono">{declarationText(planned, inputRow)}</span>
                          {inputRow.customerId && <span className="block break-words">
                            Bên thuê Golden · {planned.fields?.customerName || inputRow.customerId}
                            {inputRow.serviceDate ? " · " + formatDisplayDate(inputRow.serviceDate) : ""}
                          </span>}
                          {inputRow.beneficiaryTaxCode && <span className="block break-words">
                            Doanh nghiệp được phục vụ · {planned.fields?.beneficiaryName || inputRow.beneficiaryTaxCode}
                          </span>}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-ds-text-primary">
                          {typeof planned.totalPoints === "number" ? formatPoints(planned.totalPoints) : ""}
                        </td>
                        <td className={planned.ok ? "px-2 py-1.5 text-ds-success-text" : "px-2 py-1.5 text-ds-destructive-text"}>
                          {resultText}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-ds-destructive-text">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-ds-text-secondary">{hint}</span>
              <div className="ml-auto flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" className={TOUCH_BUTTON_CLASS} disabled={busy} onClick={chooseOtherFile}>
                  {copy.pickOther}
                </Button>
                <Button type="button" size="sm" className={TOUCH_BUTTON_CLASS} disabled={busy || validCount === 0} onClick={() => void commit()}>
                  {fillCopy(copy.commit, { a: validCount })}
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
