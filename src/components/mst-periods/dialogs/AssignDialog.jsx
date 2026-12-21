import React, { useEffect, useId, useMemo, useRef, useState } from "react";

import SharedStaffCombobox from "@/components/shared/StaffCombobox.tsx";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { classifyMst, isAssignableMstKind } from "@/lib/mstValidation.js";
import { normalizeMST } from "@/lib/storeCoreHelpers.js";
import { toast } from "@/shared/toast";
import { buildHandoverChanges, dayBefore } from "../model/periodChanges.js";
import { MST_PERIODS_WRITE_SOURCE } from "../model/writeSource.js";
import { MST_PERIODS_COPY, fillCopyTemplate, handoverNoteText } from "../mstPeriodsCopy.js";
import { resolveAgencyToken } from "@/components/hq-agency-catalog/model/agencyCatalogModel.js";
import AgencyMultiSelect from "./AgencyMultiSelect.jsx";
import { isPeriodServerRefusal, removeAgencyBinding, saveAgencyBinding, saveUnifiedAssignment } from "./assignSave.js";

const copy = MST_PERIODS_COPY;

// Tab Quản lý tổ đội trong app shell (tham số `tab`, xem src/lib/appShellNavigation.ts).
const TEAMS_TAB_HREF = "?tab=teams";

const text = (value) => String(value ?? "").trim();
const displayDate = (isoDate) => (isoDate ? String(isoDate).slice(0, 10).split("-").reverse().join("/") : "");
const errorText = (error) => error?.message || String(error || "");

const FIELD_LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const FIELD_WRAP_CLASS = "flex flex-col gap-1.5";
const NOTE_CLASS = "rounded-md bg-ds-surface-muted px-3 py-2 text-sm leading-5 text-ds-text-secondary";
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";
const STAFF_BUTTON_CLASS =
  "h-9 w-full justify-between border-ds-border-strong bg-ds-surface-card px-3 text-left font-normal text-ds-text-primary hover:bg-ds-surface-muted";

const personSelection = (selection) => ({
  name: text(selection?.staffName),
  team: text(selection?.staffName) ? text(selection?.teamName) : "",
});

const resolveFromValue = (fromMode, firstDate, customDate) => {
  if (fromMode === "beginning") return "";
  if (fromMode === "first") return firstDate || "";
  return customDate || "";
};

const findContainerPeriod = (periods, from) => {
  if (!from) return null;
  const containers = (Array.isArray(periods) ? periods : []).filter(
    (period) =>
      text(period?.effective_from) < from &&
      (text(period?.effective_to) === "" || from <= text(period?.effective_to)),
  );
  if (containers.length === 0) return null;
  return containers.reduce((latest, period) =>
    text(latest?.effective_from) >= text(period?.effective_from) ? latest : period,
  );
};

const periodPersonNames = (period) =>
  [text(period?.person_import), text(period?.person_export)].filter(Boolean).join(", ") || copy.panel.periodLines.empty;

/**
 * Dialog thống nhất của D4: Thêm MST, Gán cho một/nhiều MST và Chuyển giao.
 * Không optimistic update: chỉ toast/đóng sau khi write path trả kết quả thành công.
 */
export default function AssignDialog({
  open,
  mode,
  initialMst = "",
  overviewItem = null,
  detail = null,
  bulkItems = [],
  roster = null,
  agencyItems = [],
  agencyLoading = false,
  agencyCatalogError = null,
  onAgencyCatalogReload = null,
  existingMsts = [],
  actor = "system",
  loadDetail = null,
  // Chuyển giao mở từ link của dialog Xử lý lệch: người nhận và ngày bắt đầu điền sẵn.
  prefillPerson = "",
  prefillFrom = "",
  onClose,
  onExistingMst,
  onDataChanged,
  onReloadContext,
}) {
  const ids = useId();
  const inputId = (name) => `${ids}-${name}`;
  const isAdd = mode === "add";
  const isBulk = mode === "bulk";
  const isHandover = mode === "handover";
  const isAgency = mode === "agency";
  const showUnifiedPart = isAdd || mode === "assign" || isAgency;
  const targetCount = isBulk ? bulkItems.length : 1;

  const title = isAdd
    ? copy.assignDialog.titles.add
    : isHandover
      ? fillCopyTemplate(copy.assignDialog.titles.handover, { mst: initialMst })
      : isAgency
        ? fillCopyTemplate(copy.assignDialog.titles.agency, { mst: initialMst })
        : fillCopyTemplate(copy.assignDialog.titles.assign, { n: targetCount });

  const saveText = isAdd
    ? copy.saveButtons.add
    : isHandover
      ? copy.saveButtons.handover
      : isAgency
        ? copy.saveButtons.agency
        : copy.saveButtons.assign;

  const successTextFor = (mstValue) =>
    isAdd
      ? fillCopyTemplate(copy.toasts.added, { mst: mstValue })
      : isHandover
        ? fillCopyTemplate(copy.toasts.handedOver, { mst: mstValue })
        : isAgency
          ? fillCopyTemplate(copy.toasts.agencySaved, { mst: mstValue })
          : fillCopyTemplate(copy.toasts.assigned, { n: targetCount });

  const firstDate = !isBulk ? text(overviewItem?.declarations?.firstDate) : "";
  const initialFromMode = isHandover ? "custom" : mode === "assign" && firstDate ? "first" : "beginning";
  const currentAgencies = Array.isArray(detail?.agency?.agents) ? detail.agency.agents.filter(Boolean) : [];
  const currentAgencyCompany = text(detail?.agency?.company);
  const suggestedAgency = text(detail?.suggested?.agency);
  const suggestedCompany = text(detail?.suggested?.company) || text(detail?.company) || text(overviewItem?.company);
  const initialCompany = isAgency ? currentAgencyCompany || suggestedCompany : suggestedCompany;
  const suggestedCatalogItem = suggestedAgency ? resolveAgencyToken(suggestedAgency, agencyItems) : null;
  const initialAgencies = currentAgencies.length > 0
    ? currentAgencies
    : suggestedCatalogItem
      ? [suggestedCatalogItem.label]
      : [];

  const [mst, setMst] = useState(initialMst);
  const [company, setCompany] = useState(showUnifiedPart ? initialCompany : "");
  const [agencies, setAgencies] = useState(showUnifiedPart ? initialAgencies : []);
  const agencyTouchedRef = useRef(false);
  const suggestionAppliedRef = useRef(Boolean(suggestedCatalogItem) || !suggestedAgency || currentAgencies.length > 0);
  const prefilled = useMemo(() => {
    const name = text(prefillPerson);
    if (!isHandover || !name) return { name: "", team: "" };
    const teams = Array.isArray(roster?.teams) ? roster.teams : Array.isArray(roster) ? roster : [];
    const team = teams.find((entry) => (entry?.members ?? []).some((member) => text(member?.name) === name));
    return { name, team: text(team?.name) };
  }, [isHandover, prefillPerson, roster]);
  const [personImport, setPersonImport] = useState(prefilled);
  const [personExport, setPersonExport] = useState(prefilled);
  const [fromMode, setFromMode] = useState(initialFromMode);
  const [customDate, setCustomDate] = useState(isHandover ? text(prefillFrom) : "");
  const [formError, setFormError] = useState("");
  const [agencyError, setAgencyError] = useState("");
  const [refusals, setRefusals] = useState([]);
  const [saving, setSaving] = useState(false);
  const [retryingAgency, setRetryingAgency] = useState(false);
  const [personsSavedForRetry, setPersonsSavedForRetry] = useState(false);
  const [savedAgencyKey, setSavedAgencyKey] = useState("");

  const existingMstSet = useMemo(() => new Set((existingMsts || []).map((item) => normalizeMST(item))), [existingMsts]);
  useEffect(() => {
    if (!showUnifiedPart || !suggestedAgency || suggestionAppliedRef.current || agencyTouchedRef.current || agencyLoading) return;
    const item = resolveAgencyToken(suggestedAgency, agencyItems);
    if (!item) return;
    suggestionAppliedRef.current = true;
    setAgencies((current) => (current.length === 0 ? [item.label] : current));
  }, [agencyItems, agencyLoading, showUnifiedPart, suggestedAgency]);

  const unresolvedSuggestedAgency = suggestedAgency
    && !agencyLoading
    && currentAgencies.length === 0
    && !resolveAgencyToken(suggestedAgency, agencyItems)
    ? suggestedAgency
    : "";

  const team = personImport.team || personExport.team;
  const busy = saving || retryingAgency;
  const periods = Array.isArray(detail?.periods) ? detail.periods : [];
  const fromValue = resolveFromValue(fromMode, firstDate, customDate);
  const handoverContainer = isHandover ? findContainerPeriod(periods, fromValue) : null;
  const agencyKey = `${[...agencies].sort().join("\u001f")}\n${text(company)}`;
  const canRemoveAgencies = isAgency && currentAgencies.length > 0 && agencies.length === 0;

  const handleMstChange = (event) => {
    setMst(normalizeMST(event.target.value));
  };

  // MST đã có trong danh sách: chỉ cảnh báo inline và khóa nút lưu —
  // việc mở panel của MST hiện có chỉ xảy ra khi người dùng chủ động bấm "Xem MST hiện có".
  const mstExists = isAdd && mst.length > 0 && existingMstSet.has(mst);

  const handleImportSelect = (selection) => {
    setPersonImport(personSelection(selection));
  };
  const handleExportSelect = (selection) => {
    setPersonExport(personSelection(selection));
  };

  const baseInput = (targetMst, targetCompany) => ({
    mst: targetMst,
    company: targetCompany,
    from: resolveFromValue(fromMode, firstDate, customDate),
    person_import: personImport.name,
    person_export: personExport.name,
    team,
  });

  const validateCommon = () => {
    if (!isAgency && fromMode === "custom" && !customDate) {
      setFormError(copy.assignDialog.errors.fromRequired);
      return false;
    }
    if (isAgency && agencies.length === 0 && currentAgencies.length === 0) {
      setFormError(copy.assignDialog.errors.agencyRequired);
      return false;
    }
    return true;
  };

  const composeSingleChanges = () => {
    const targetMst = normalizeMST(mst || initialMst);
    const mstInfo = classifyMst(targetMst);
    if (!targetMst || !isAssignableMstKind(mstInfo.kind)) {
      return { ok: false, message: copy.assignDialog.errors.invalidMst };
    }
    if (isAgency) return { ok: true, changes: [] };
    const periodCompany = showUnifiedPart
      ? text(company)
      : text(detail?.company) || text(overviewItem?.company);
    return buildHandoverChanges(isAdd ? [] : periods, baseInput(targetMst, periodCompany));
  };

  const composeBulkChanges = async () => {
    if (typeof loadDetail !== "function") {
      return { ok: false, message: copy.assignDialog.errors.fromRequired, refusals: [] };
    }
    const details = await Promise.all(
      bulkItems.map(async (item) => ({ item, detail: await loadDetail(item.mst) })),
    );
    const changes = [];
    const refused = [];
    for (const { item, detail: itemDetail } of details) {
      const itemCompany = text(itemDetail?.company) || text(item.company);
      const built = buildHandoverChanges(
        Array.isArray(itemDetail?.periods) ? itemDetail.periods : [],
        baseInput(item.mst, itemCompany),
      );
      if (built.ok) changes.push(...built.changes);
      else refused.push({ mst: item.mst, message: built.message });
    }
    return refused.length > 0 ? { ok: false, refusals: refused } : { ok: true, changes };
  };

  const notifyDataChanged = async (msts, changes = null) => {
    await onDataChanged?.({ mode, msts, ...(Array.isArray(changes) ? { changes } : {}) });
  };

  const reloadContext = async (msts) => {
    try {
      await onReloadContext?.({ mode, msts });
    } catch (error) {
      console.warn("Không tải lại được dữ liệu sau khi lưu giai đoạn bị từ chối", error);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setFormError("");
    setAgencyError("");
    setRefusals([]);
    setPersonsSavedForRetry(false);
    if (!validateCommon()) return;

    setSaving(true);
    try {
      if (canRemoveAgencies) {
        const targetMst = normalizeMST(mst || initialMst);
        await removeAgencyBinding({ mst: targetMst, actor, detail: title });
        await notifyDataChanged([targetMst]);
        toast.success(fillCopyTemplate(copy.toasts.agencyRemoved, { mst: targetMst }), { prefix: false });
        onClose?.();
        return;
      }

      const composed = isBulk ? await composeBulkChanges() : composeSingleChanges();
      if (!composed.ok) {
        if (Array.isArray(composed.refusals) && composed.refusals.length > 0) setRefusals(composed.refusals);
        if (composed.message) setFormError(composed.message);
        return;
      }

      const targetMsts = isBulk ? bulkItems.map((item) => item.mst) : [normalizeMST(mst || initialMst)];
      const outcome = await saveUnifiedAssignment({
        mst: targetMsts[0],
        company,
        agencies: showUnifiedPart ? agencies : [],
        skipAgency: savedAgencyKey === agencyKey,
        skipPersons: isAgency,
        changes: composed.changes,
        actor,
        source: MST_PERIODS_WRITE_SOURCE,
        detail: title,
      });

      if (outcome.agency.attempted && outcome.agency.ok) {
        setSavedAgencyKey(agencyKey);
      }

      if (outcome.persons.ok) {
        await notifyDataChanged(targetMsts, composed.changes);
        if (outcome.agency.ok) {
          toast.success(successTextFor(targetMsts[0]), { prefix: false });
          onClose?.();
          return;
        }
        setPersonsSavedForRetry(true);
        setAgencyError(errorText(outcome.agency.error));
        if (outcome.agency.error?.code === "hq_agency_unknown") onAgencyCatalogReload?.().catch?.(() => {});
        return;
      }

      if (outcome.agency.attempted && !outcome.agency.ok) {
        setAgencyError(errorText(outcome.agency.error));
        if (outcome.agency.error?.code === "hq_agency_unknown") onAgencyCatalogReload?.().catch?.(() => {});
      }

      const personsError = outcome.persons.error;
      if (isPeriodServerRefusal(personsError)) {
        setFormError(errorText(personsError));
        await reloadContext(targetMsts);
      } else {
        toast.error(errorText(personsError), { prefix: false });
      }
    } catch (error) {
      toast.error(errorText(error), { prefix: false });
    } finally {
      setSaving(false);
    }
  };

  const handleRetryAgency = async () => {
    if (retryingAgency) return;
    setRetryingAgency(true);
    setAgencyError("");
    try {
      await saveAgencyBinding({
        mst: normalizeMST(mst || initialMst),
        company,
        agencies,
        actor,
        detail: title,
      });
      setSavedAgencyKey(agencyKey);
      await notifyDataChanged([normalizeMST(mst || initialMst)]);
      toast.success(successTextFor(normalizeMST(mst || initialMst)), { prefix: false });
      onClose?.();
    } catch (error) {
      setAgencyError(errorText(error));
      if (error?.code === "hq_agency_unknown") onAgencyCatalogReload?.().catch?.(() => {});
    } finally {
      setRetryingAgency(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{title}</DialogTitle>
          {!isAdd && (detail?.company || overviewItem?.company) ? (
            <DialogDescription className="text-sm text-ds-text-secondary">
              {detail?.company || overviewItem?.company}
            </DialogDescription>
          ) : null}
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          {isAdd ? (
            <div className={FIELD_WRAP_CLASS}>
              <label htmlFor={inputId("mst")} className={FIELD_LABEL_CLASS}>
                {copy.assignDialog.fields.mst}
              </label>
              <Input
                id={inputId("mst")}
                value={mst}
                onChange={handleMstChange}
                inputMode="numeric"
                autoComplete="off"
                disabled={busy}
                className="border-ds-border-strong bg-ds-surface-card text-ds-text-primary"
              />
              {mstExists ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center gap-2 rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text"
                >
                  <span className="min-w-0 flex-1">{copy.assignDialog.mstExistsWarning}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onExistingMst?.(normalizeMST(mst))}
                  >
                    {copy.assignDialog.mstExistsAction}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {showUnifiedPart ? (
            <div className={FIELD_WRAP_CLASS}>
              <label htmlFor={inputId("company")} className={FIELD_LABEL_CLASS}>
                {copy.assignDialog.fields.company}
              </label>
              <Input
                id={inputId("company")}
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                disabled={busy}
                autoComplete="organization"
                className="border-ds-border-strong bg-ds-surface-card text-ds-text-primary"
              />
            </div>
          ) : null}

          {!isAgency ? (
          <section aria-labelledby={inputId("persons-heading")} className="flex flex-col gap-3">
            <h3 id={inputId("persons-heading")} className="text-sm font-semibold text-ds-text-primary">
              {copy.assignDialog.sections.persons}{" "}
              <span className="font-normal text-ds-warning-text">{copy.assignDialog.sections.required}</span>
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className={FIELD_WRAP_CLASS}>
                <span className={FIELD_LABEL_CLASS}>{copy.assignDialog.fields.personImport}</span>
                <SharedStaffCombobox
                  value={personImport.name}
                  teamValue={team}
                  teams={roster?.teams ?? roster}
                  onSelect={handleImportSelect}
                  disabled={busy}
                  allowCustom={false}
                  placeholder="Chọn nhân viên…"
                  ariaLabel={copy.assignDialog.fields.personImport}
                  searchAriaLabel={`${copy.assignDialog.fields.personImport}: tìm nhân viên`}
                  buttonClassName={STAFF_BUTTON_CLASS}
                  dataTestId="assign-person-import"
                  emptyActionLabel={copy.assignDialog.staffEmptyActionLabel}
                  emptyActionHref={TEAMS_TAB_HREF}
                />
              </div>
              <div className={FIELD_WRAP_CLASS}>
                <span className={FIELD_LABEL_CLASS}>{copy.assignDialog.fields.personExport}</span>
                <SharedStaffCombobox
                  value={personExport.name}
                  teamValue={team}
                  teams={roster?.teams ?? roster}
                  onSelect={handleExportSelect}
                  disabled={busy}
                  allowCustom={false}
                  placeholder="Chọn nhân viên…"
                  ariaLabel={copy.assignDialog.fields.personExport}
                  searchAriaLabel={`${copy.assignDialog.fields.personExport}: tìm nhân viên`}
                  buttonClassName={STAFF_BUTTON_CLASS}
                  dataTestId="assign-person-export"
                  emptyActionLabel={copy.assignDialog.staffEmptyActionLabel}
                  emptyActionHref={TEAMS_TAB_HREF}
                />
              </div>
            </div>
          </section>
          ) : null}

          {isHandover ? (
            <div className={FIELD_WRAP_CLASS}>
              <label htmlFor={inputId("handover-date")} className={FIELD_LABEL_CLASS}>
                {copy.assignDialog.fields.dateInput}
              </label>
              <DateInput
                id={inputId("handover-date")}
                value={customDate}
                onChange={(event) => setCustomDate(event.target.value)}
                disabled={busy}
                className="max-w-44 border-ds-border-strong bg-ds-surface-card text-ds-text-primary"
              />
            </div>
          ) : null}

          {!isAgency && !isHandover ? (
          <fieldset className="flex flex-col gap-2" disabled={busy}>
            <legend className={FIELD_LABEL_CLASS}>{copy.assignDialog.fields.effectiveFrom}</legend>
            <label className="flex items-center gap-2 text-sm text-ds-text-primary">
              <input
                type="radio"
                name={`${ids}-from`}
                checked={fromMode === "beginning"}
                onChange={() => setFromMode("beginning")}
              />
              <span>{copy.assignDialog.fromChoices.beginning}</span>
            </label>
            {firstDate ? (
              <label className="flex items-center gap-2 text-sm text-ds-text-primary">
                <input
                  type="radio"
                  name={`${ids}-from`}
                  checked={fromMode === "first"}
                  onChange={() => setFromMode("first")}
                />
                <span>
                  {fillCopyTemplate(copy.assignDialog.fromChoices.firstDeclaration, { date: displayDate(firstDate) })}
                </span>
              </label>
            ) : null}
            <label className="flex items-center gap-2 text-sm text-ds-text-primary">
              <input
                type="radio"
                name={`${ids}-from`}
                checked={fromMode === "custom"}
                onChange={() => setFromMode("custom")}
              />
              <span>{copy.assignDialog.fromChoices.pickDate}</span>
            </label>
            {fromMode === "custom" ? (
              <DateInput
                aria-label={copy.assignDialog.fields.dateInput}
                value={customDate}
                onChange={(event) => setCustomDate(event.target.value)}
                className="max-w-44 border-ds-border-strong bg-ds-surface-card text-ds-text-primary"
              />
            ) : null}
          </fieldset>
          ) : null}

          {showUnifiedPart ? (
            <section aria-labelledby={inputId("agency-heading")} className="flex flex-col gap-3">
              <h3 id={inputId("agency-heading")} className="text-sm font-semibold text-ds-text-primary">
                {copy.assignDialog.sections.agency}{" "}
                {!isAgency ? (
                  <span className="font-normal text-ds-text-muted">{copy.assignDialog.sections.optional}</span>
                ) : null}
              </h3>
              <div className={FIELD_WRAP_CLASS}>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor={inputId("agency")} className={FIELD_LABEL_CLASS}>
                    {copy.assignDialog.fields.agency}
                  </label>
                  {suggestedAgency ? (
                    <span className="text-xs text-ds-text-muted">{copy.assignDialog.agencyHint}</span>
                  ) : null}
                </div>
                <AgencyMultiSelect
                  value={agencies}
                  onChange={(next) => {
                    agencyTouchedRef.current = true;
                    setAgencies(next);
                  }}
                  items={agencyItems}
                  loading={agencyLoading}
                  error={agencyCatalogError}
                  disabled={busy}
                  addHref="?tab=mst-hq&mstTab=hq&agency=new"
                  inputId={inputId("agency")}
                  labelledBy={inputId("agency-label")}
                />
                {unresolvedSuggestedAgency ? (
                  <p className="text-sm text-ds-text-secondary">
                    {fillCopyTemplate(copy.assignDialog.errors.unknownSuggestedAgency, { name: unresolvedSuggestedAgency })}
                  </p>
                ) : null}
              </div>
              <p className={NOTE_CLASS}>{isAgency ? copy.assignDialog.agencyOnlyNote : copy.assignDialog.agencyNote}</p>
            </section>
          ) : null}

          {isHandover && handoverContainer && fromValue ? (
            <p className={NOTE_CLASS}>
              {handoverNoteText(
                periodPersonNames(handoverContainer),
                displayDate(dayBefore(fromValue)),
                displayDate(fromValue),
              )}
            </p>
          ) : null}

          {refusals.length > 0 ? (
            <div className={ERROR_CLASS} role="alert">
              <p className="font-medium">{fillCopyTemplate(copy.assignDialog.errors.refusalsHeading, { n: refusals.length })}</p>
              <ul className="mt-1 list-disc pl-5">
                {refusals.map((refusal) => (
                  <li key={refusal.mst}>{refusal.mst}: {refusal.message}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {formError ? <div className={ERROR_CLASS} role="alert">{formError}</div> : null}

          {agencyError ? (
            <div className={ERROR_CLASS} role="alert">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1">{agencyError}</span>
                {isAgency || personsSavedForRetry ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={retryingAgency}
                    onClick={handleRetryAgency}
                  >
                    {retryingAgency ? copy.assignDialog.saving : copy.assignDialog.retryAgency}
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={busy}>
              {copy.assignDialog.cancel}
            </Button>
            <Button type="submit" disabled={busy || mstExists}>
              {busy ? copy.assignDialog.saving : canRemoveAgencies ? copy.saveButtons.agencyRemove : saveText}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
