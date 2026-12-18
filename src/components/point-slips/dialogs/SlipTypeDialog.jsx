import React, { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  formatCatalogPoints,
  isValidCatalogUnit,
  normalizeCatalogSpaces,
  parseUnitInput,
  validateTypeDraft,
} from "../model/slipCatalogModel.js";
import { CATALOG as copy, fillCopy } from "../pointSlipsCopy.js";

const LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const INPUT_CLASS =
  "h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm text-ds-text-primary placeholder:text-ds-text-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring";

const FAULT_OPTIONS = [
  { value: "", label: copy.faultNone },
  { value: "staff", label: copy.faultStaff },
  { value: "customer", label: copy.faultCustomer },
];

export default function SlipTypeDialog({
  open = false,
  mode = "add",
  initialGroup = "",
  editingType = null,
  groups = [],
  allTypes = [],
  onClose = () => {},
  onSave = () => {},
}) {
  const isEdit = mode === "edit" && Boolean(editingType);
  const isSystem = Boolean(isEdit && editingType?.system);
  const isGrade = Boolean(isEdit && editingType?.kind === "grade");
  const hasExtra = Boolean(isEdit && editingType?.extraUnit !== null && editingType?.extraUnit !== undefined);

  const [groupKey, setGroupKey] = useState("");
  const [name, setName] = useState("");
  const [unitRaw, setUnitRaw] = useState("1");
  const [extraUnitRaw, setExtraUnitRaw] = useState("");
  const [needsDeclaration, setNeedsDeclaration] = useState(false);
  const [fault, setFault] = useState("");
  const [noteRequired, setNoteRequired] = useState(false);
  const [errors, setErrors] = useState({ name: "", unit: "", extraUnit: "" });

  useEffect(() => {
    if (!open) return;
    if (isEdit && editingType) {
      setGroupKey(editingType.group ?? groups[0]?.key ?? "");
      setName(editingType.name ?? "");
      setUnitRaw(editingType.kind === "grade" ? "" : String(editingType.unit ?? 0));
      setExtraUnitRaw(
        editingType.extraUnit !== null && editingType.extraUnit !== undefined ? String(editingType.extraUnit) : "",
      );
      setNeedsDeclaration(Boolean(editingType.needsDeclaration));
      setFault(editingType.fault ?? "");
      setNoteRequired(Boolean(editingType.noteRequired));
    } else {
      setGroupKey(initialGroup || groups[0]?.key || "");
      setName("");
      setUnitRaw("1");
      setExtraUnitRaw("");
      setNeedsDeclaration(false);
      setFault("");
      setNoteRequired(false);
    }
    setErrors({ name: "", unit: "", extraUnit: "" });
  }, [open, isEdit, editingType, initialGroup, groups]);

  const parsedUnit = parseUnitInput(unitRaw);
  const previewValid = !isGrade && isValidCatalogUnit(parsedUnit);
  const title = isEdit ? copy.typeDialogEditTitle : copy.typeDialogAddTitle;

  const handleSubmit = (event) => {
    event.preventDefault();
    const validation = validateTypeDraft(
      {
        name,
        group: groupKey,
        unitRaw,
        extraUnitRaw: hasExtra ? extraUnitRaw : null,
        kind: isGrade ? "grade" : "quantity",
      },
      allTypes,
      isEdit ? editingType.key : null,
    );
    if (!validation.valid) {
      setErrors({
        name: validation.nameError,
        unit: validation.unitError,
        extraUnit: validation.extraUnitError,
      });
      return;
    }
    onSave({
      group: groupKey,
      name: normalizeCatalogSpaces(name),
      unit: isGrade ? null : Math.round(parsedUnit * 100) / 100,
      extraUnit: hasExtra ? Math.round(parseUnitInput(extraUnitRaw) * 100) / 100 : editingType?.extraUnit ?? null,
      needsDeclaration,
      fault: fault === "staff" || fault === "customer" ? fault : null,
      noteRequired,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : null)}>
      <DialogContent className="sm:max-w-[480px]" aria-label={title}>
        <DialogTitle className="text-base font-semibold text-ds-text-primary">{title}</DialogTitle>
        <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1">
            <label htmlFor="catalog-type-group" className={LABEL_CLASS}>
              {copy.fieldGroup}
            </label>
            <select
              id="catalog-type-group"
              value={groupKey}
              disabled={isSystem}
              onChange={(event) => setGroupKey(event.target.value)}
              className={INPUT_CLASS}
            >
              {groups.map((group) => (
                <option key={group.key} value={group.key}>
                  {group.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="catalog-type-name" className={LABEL_CLASS}>
              {copy.fieldTypeName}
            </label>
            <input
              id="catalog-type-name"
              type="text"
              maxLength={80}
              value={name}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "catalog-type-name-err" : undefined}
              onChange={(event) => {
                setName(event.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
              }}
              className={INPUT_CLASS}
            />
            {errors.name ? (
              <p id="catalog-type-name-err" role="alert" className="text-xs text-ds-destructive-text">
                {errors.name}
              </p>
            ) : null}
          </div>

          {!isGrade ? (
            <div className="flex flex-col gap-1">
              <label htmlFor="catalog-type-unit" className={LABEL_CLASS}>
                {copy.fieldUnit}
              </label>
              <input
                id="catalog-type-unit"
                type="number"
                step="0.05"
                inputMode="decimal"
                value={unitRaw}
                aria-invalid={Boolean(errors.unit)}
                aria-describedby={errors.unit ? "catalog-type-unit-err" : "catalog-type-unit-hint"}
                onChange={(event) => {
                  setUnitRaw(event.target.value);
                  if (errors.unit) setErrors((prev) => ({ ...prev, unit: "" }));
                }}
                className={`${INPUT_CLASS} tabular-nums`}
              />
              <p id="catalog-type-unit-hint" className="text-xs text-ds-text-muted">
                {copy.fieldUnitHint}
              </p>
              {errors.unit ? (
                <p id="catalog-type-unit-err" role="alert" className="text-xs text-ds-destructive-text">
                  {errors.unit}
                </p>
              ) : null}
            </div>
          ) : null}

          {hasExtra ? (
            <div className="flex flex-col gap-1">
              <label htmlFor="catalog-type-extra" className={LABEL_CLASS}>
                {copy.fieldExtraUnit}
              </label>
              <input
                id="catalog-type-extra"
                type="number"
                step="0.05"
                inputMode="decimal"
                value={extraUnitRaw}
                aria-invalid={Boolean(errors.extraUnit)}
                onChange={(event) => {
                  setExtraUnitRaw(event.target.value);
                  if (errors.extraUnit) setErrors((prev) => ({ ...prev, extraUnit: "" }));
                }}
                className={`${INPUT_CLASS} tabular-nums`}
              />
              {errors.extraUnit ? (
                <p role="alert" className="text-xs text-ds-destructive-text">
                  {errors.extraUnit}
                </p>
              ) : null}
            </div>
          ) : null}

          {previewValid ? (
            <p className="rounded-md bg-ds-surface-muted px-3 py-2 text-sm tabular-nums text-ds-text-primary">
              {fillCopy(copy.typePreview, {
                points: formatCatalogPoints(Math.round(parsedUnit * 2 * 100) / 100, { plusPositive: true }),
              })}
            </p>
          ) : null}

          <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-ds-text-primary">
            <input
              type="checkbox"
              checked={needsDeclaration}
              disabled={isSystem}
              onChange={(event) => setNeedsDeclaration(event.target.checked)}
              className="h-4 w-4 accent-ds-accent"
            />
            <span>{copy.fieldNeedsDecl}</span>
          </label>

          <fieldset className="flex flex-col gap-1">
            <legend className={LABEL_CLASS}>{copy.fieldFault}</legend>
            <div className="flex flex-wrap gap-4">
              {FAULT_OPTIONS.map((opt) => (
                <label key={opt.value || "none"} className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm text-ds-text-primary">
                  <input
                    type="radio"
                    name="catalog-type-fault"
                    value={opt.value}
                    checked={fault === opt.value}
                    disabled={isSystem}
                    onChange={() => setFault(opt.value)}
                    className="h-4 w-4 accent-ds-accent"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-ds-text-muted">{copy.fieldFaultHint}</p>
          </fieldset>

          <div className="flex flex-col gap-0.5">
            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-ds-text-primary">
              <input
                type="checkbox"
                checked={noteRequired}
                disabled={isSystem}
                onChange={(event) => setNoteRequired(event.target.checked)}
                className="h-4 w-4 accent-ds-accent"
              />
              <span>{copy.fieldNoteRequired}</span>
            </label>
            <p className="text-xs text-ds-text-muted">{copy.fieldNoteHint}</p>
          </div>

          {isSystem ? (
            <p className="text-xs text-ds-text-muted">{copy.systemLockedNote}</p>
          ) : null}

          <div className="mt-2 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              {copy.cancel}
            </Button>
            <Button type="submit" size="sm">
              {isEdit ? copy.updateDraft : copy.addToDraft}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
