import React, { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { loadXlsx } from "@/lib/loadXlsx.js";
import { normalizeWorkbookCellText } from "@/components/dataImporter/workbookCellText.js";
import { toast } from "@/shared/toast";
import { classifyAgencyImportRows, extractAgencyImportRows, summarizeAgencyImport } from "./model/agencyImport.js";
import { HQ_AGENCY_CATALOG_COPY, fillAgencyCopy } from "./hqAgencyCatalogCopy.js";

const copy = HQ_AGENCY_CATALOG_COPY;
const text = (error) => error?.message || String(error || "");

const STATUS_CLASS = {
  create: "text-ds-success-text",
  update: "text-ds-accent",
  unchanged: "text-ds-text-muted",
  error: "text-ds-destructive",
};

export default function ImportAgenciesDialog({ open, items = [], api, onClose, reload }) {
  const [rows, setRows] = useState(null);
  const [parseError, setParseError] = useState("");
  const [saveErrors, setSaveErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const summary = useMemo(() => summarizeAgencyImport(rows || []), [rows]);
  const writableRows = useMemo(
    () => (Array.isArray(rows) ? rows.filter((row) => row.status === "create" || row.status === "update") : []),
    [rows],
  );

  const reset = () => {
    setRows(null);
    setParseError("");
    setSaveErrors([]);
  };

  const close = () => {
    reset();
    onClose?.();
  };

  const handleFile = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setParseError("");
    setSaveErrors([]);
    try {
      const xlsx = await loadXlsx();
      const buffer = await file.arrayBuffer();
      const workbook = xlsx.read(buffer, { type: "array", cellNF: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      normalizeWorkbookCellText(sheet, xlsx);
      const jsonRows = xlsx.utils.sheet_to_json(sheet, { defval: "", raw: false });
      setRows(classifyAgencyImportRows(extractAgencyImportRows(jsonRows), items));
    } catch (error) {
      console.error(error);
      setRows(null);
      setParseError(copy.importDialog.readError);
    } finally {
      input.value = "";
    }
  };

  const handleSave = async () => {
    if (saving || writableRows.length === 0) return;
    setSaving(true);
    setSaveErrors([]);
    let saved = 0;
    const savedLines = new Set();
    const refused = [];
    for (const row of writableRows) {
      try {
        const payload = { taxCode: row.taxCode, fullName: row.fullName, shortName: row.shortName };
        if (row.status === "update") await api.update(row.matched.id, payload);
        else await api.create(payload);
        saved += 1;
        savedLines.add(row.line);
      } catch (error) {
        refused.push(fillAgencyCopy(copy.importDialog.lineError, { line: row.line, message: text(error) }));
      }
    }
    if (saved > 0) toast.success(fillAgencyCopy(copy.importedToast, { n: saved }), { prefix: false });
    setSaveErrors(refused);
    setRows((current) => (Array.isArray(current)
      ? current.map((row) => (savedLines.has(row.line) ? { ...row, status: "unchanged" } : row))
      : current));
    setSaving(false);
    try {
      await reload?.();
    } catch (error) {
      console.warn("Không tải lại được danh mục sau khi nhập", error);
    }
    if (saved > 0 && refused.length === 0) close();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.importDialog.title}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">{copy.importDialog.fileHint}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-ds-text-primary">
            <span>{copy.importDialog.chooseFile}</span>
            <input type="file" accept=".xlsx,.xls" aria-label={copy.importDialog.fileLabel} onChange={handleFile} disabled={saving} className="h-9 w-64 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 py-1 text-sm text-ds-text-primary" data-testid="agency-import-file" />
          </label>
          {parseError ? <div className="rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive" role="alert">{parseError}</div> : null}

          {rows ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-ds-text-secondary">
                {fillAgencyCopy(copy.importDialog.summary, summary)}
              </p>
              {summary.valid === 0 ? (
                <p className="rounded-md bg-ds-surface-muted px-3 py-2 text-sm text-ds-text-secondary">{copy.importDialog.empty}</p>
              ) : null}
              <div className="overflow-x-auto rounded-md border border-ds-border-subtle">
                <table className="w-full min-w-[42rem] border-collapse text-sm">
                  <thead className="bg-ds-surface-muted text-left text-ds-text-secondary">
                    <tr>
                      <th className="px-2 py-2 font-medium">{copy.importDialog.columns.line}</th>
                      <th className="px-2 py-2 font-medium">{copy.importDialog.columns.taxCode}</th>
                      <th className="px-2 py-2 font-medium">{copy.importDialog.columns.fullName}</th>
                      <th className="px-2 py-2 font-medium">{copy.importDialog.columns.shortName}</th>
                      <th className="px-2 py-2 font-medium">{copy.importDialog.columns.status}</th>
                      <th className="px-2 py-2 font-medium">{copy.importDialog.columns.note}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.line} className="border-t border-ds-border-subtle">
                        <td className="px-2 py-2 tabular-nums">{row.line}</td>
                        <td className="px-2 py-2">{row.taxCode}</td>
                        <td className="px-2 py-2">{row.fullName}</td>
                        <td className="px-2 py-2">{row.shortName}</td>
                        <td className={`px-2 py-2 ${STATUS_CLASS[row.status]}`}>{copy.importDialog.status[row.status]}</td>
                        <td className="px-2 py-2 text-ds-text-secondary">{row.error || row.label || ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {saveErrors.length > 0 ? (
            <div className="rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive" role="alert">
              <ul className="list-disc pl-5">
                {saveErrors.map((error) => <li key={error}>{error}</li>)}
              </ul>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={saving}>{copy.importDialog.cancel}</Button>
          <Button type="button" onClick={handleSave} disabled={saving || writableRows.length === 0}>
            {saving ? copy.importDialog.saving : fillAgencyCopy(copy.importDialog.continue, { n: writableRows.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
