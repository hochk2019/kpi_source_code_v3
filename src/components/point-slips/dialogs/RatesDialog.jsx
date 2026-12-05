import React, { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/shared/toast";
import { formatPoints } from "../model/slipView.js";
import { EXCEL, RATES as copy, TABLE as tableCopy, fillCopy } from "../pointSlipsCopy.js";

// Hộp thoại mức điểm (design 5.7, hợp đồng patch 4.4). Người không phải người duyệt chỉ đọc;
// người duyệt sửa các ô số rồi gửi đúng một PUT /settings qua onSubmit của trang.

const unitKey = (type) => `${type.optionKey}:unit`;
const extraKey = (type) => `${type.optionKey}:extra`;

const parseDraftNumber = (value) => {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const assignDirect = (categories, category, key, value) => {
  categories[category] = { ...(categories[category] ?? {}), [key]: value };
};

const assignNested = (categories, category, key, nestedKey, value) => {
  const current = categories[category] ?? {};
  current[key] = { ...(current[key] ?? {}), [nestedKey]: value };
  categories[category] = current;
};

/** Patch một lần của design 4.4 từ các ô đã đổi; ô rỗng/không đổi không đi vào patch. */
function buildRatesPatch(types, draft) {
  const categories = {};
  for (const type of Array.isArray(types) ? types : []) {
    if (!type || type.kind !== "quantity") continue;
    const category = type.category;
    if (!category) continue;

    const nextUnit = parseDraftNumber(draft?.[unitKey(type)]);
    const currentUnit = Number(type.unit);
    if (nextUnit !== null && Number.isFinite(currentUnit) && nextUnit !== currentUnit) {
      if (type.optionKey === "support_misc") {
        assignNested(categories, category, "modeUnits", "dynamic", nextUnit);
      } else if (category === "license_support") {
        // licenseCode luôn có từ danh mục domain (license_zb02/03/99 → ZB02/ZB03/ZB99).
        assignNested(categories, category, "licensePoints", type.licenseCode, nextUnit);
      } else {
        assignDirect(categories, category, "defaultUnit", nextUnit);
      }
    }

    if (type.hasExtra) {
      const nextExtra = parseDraftNumber(draft?.[extraKey(type)]);
      const currentExtra = Number(type.extraUnit);
      if (nextExtra !== null && Number.isFinite(currentExtra) && nextExtra !== currentExtra) {
        assignDirect(categories, category, "extraUnitPoints", nextExtra);
      }
    }
  }
  return Object.keys(categories).length ? { categories } : null;
}

const initialDraft = (types) => {
  const draft = {};
  for (const type of Array.isArray(types) ? types : []) {
    if (!type || type.kind !== "quantity") continue;
    draft[unitKey(type)] = String(type.unit ?? "");
    if (type.hasExtra) draft[extraKey(type)] = String(type.extraUnit ?? "");
  }
  return draft;
};

const inputClass =
  "h-8 w-24 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-right text-sm tabular-nums text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring";

function RateInput({ label, value, onChange }) {
  return (
    <input
      type="number"
      inputMode="decimal"
      step="0.05"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={inputClass}
    />
  );
}

export default function RatesDialog({
  open = false,
  types,
  canEdit = false,
  onClose = () => {},
  onSubmit = async () => {},
}) {
  const [draft, setDraft] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(initialDraft(types));
    setError("");
    setBusy(false);
  }, [open, types]);

  const patch = useMemo(() => buildRatesPatch(types, draft), [types, draft]);
  const hasChanges = Boolean(patch);

  const update = (key, value) => setDraft((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    if (!patch) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(patch);
      toast.success(copy.toastSaved, { prefix: false });
      onClose();
    } catch (err) {
      setError(err?.message ?? String(err));
    } finally {
      setBusy(false);
    }
  };

  const readonlyUnit = (type) => fillCopy(copy.cellEach, { unit: formatPoints(type.unit) });
  const readonlyExtra = (type) => fillCopy(copy.cellExtra, { unit: formatPoints(type.extraUnit) });
  const unitSuffix = fillCopy(copy.cellEach, { unit: "" }).trim();
  const extraSuffix = fillCopy(copy.cellExtra, { unit: "" }).trim();

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : null)}>
      <DialogContent className="max-w-2xl" aria-label={copy.title}>
        <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.title}</DialogTitle>
        <DialogDescription className="text-sm text-ds-text-secondary">{copy.text}</DialogDescription>
        <div className="max-h-[55vh] overflow-y-auto rounded-md border border-ds-border-subtle">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-ds-border-subtle text-left text-xs font-medium text-ds-text-muted">
                <th scope="col" className="px-3 py-2">{tableCopy.colType}</th>
                <th scope="col" className="px-3 py-2 text-right">{tableCopy.colPoints}</th>
              </tr>
            </thead>
            <tbody>
              {(Array.isArray(types) ? types : []).map((type) => (
                <tr key={type.optionKey} className="border-b border-ds-border-subtle last:border-b-0">
                  <th scope="row" className="px-3 py-2 text-left font-normal text-ds-text-primary">
                    {type.fullLabel}
                  </th>
                  <td className="px-3 py-2">
                    {type.kind === "grade" ? (
                      <div className="text-right text-ds-text-secondary">{copy.cellGradeRange}</div>
                    ) : (
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center justify-end gap-1.5">
                          {canEdit ? (
                            <RateInput
                              label={type.fullLabel}
                              value={draft[unitKey(type)] ?? ""}
                              onChange={(value) => update(unitKey(type), value)}
                            />
                          ) : (
                            <span className="text-ds-text-secondary">{readonlyUnit(type)}</span>
                          )}
                          {canEdit ? <span className="text-xs text-ds-text-muted">{unitSuffix}</span> : null}
                        </div>
                        {type.hasExtra ? (
                          <div className="flex items-center justify-end gap-1.5">
                            {canEdit ? (
                              <RateInput
                                label={`${type.fullLabel} ${EXCEL.colExtra}`}
                                value={draft[extraKey(type)] ?? ""}
                                onChange={(value) => update(extraKey(type), value)}
                              />
                            ) : (
                              <span className="text-ds-text-secondary">{readonlyExtra(type)}</span>
                            )}
                            {canEdit ? <span className="text-xs text-ds-text-muted">{extraSuffix}</span> : null}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-ds-destructive-text">
            {error}
          </p>
        ) : null}
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            {copy.close}
          </Button>
          {canEdit ? (
            <Button type="button" size="sm" disabled={busy || !hasChanges} onClick={submit}>
              {copy.save}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
