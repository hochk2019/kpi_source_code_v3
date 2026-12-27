import React, { useEffect, useMemo, useRef, useState } from "react";
import { XIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAppDialog } from "@/hooks/useAppDialog";
import { toast } from "@/shared/toast";
import { findSlipOption, resolveSlipUnits, roundSlipPoint } from "../../../packages/domain/src/slipPoints.js";
import { buildTeamTimeline, lastDayOfMonth, resolveTeamMember } from "../../../packages/domain/src/teamTimeline.js";
import SlipDeclarationPicker from "./SlipDeclarationPicker.jsx";
import CustomerPicker from "../service-customers/CustomerPicker.jsx";
import { customerStartMonth } from "../service-customers/customers.js";
import { groupsFromPageTypes } from "./model/slipCatalogModel.js";
import {
  formatPoints,
  gradeBaseLabel,
  previewSlipPoints,
  staffTotalChange,
} from "./model/slipView.js";
import { CHECKS, DETAIL as detailCopy, FORM as copy, fillCopy } from "./pointSlipsCopy.js";

// Form thêm/sửa phiếu điểm (design 5.6, copy 6.3). Client chỉ gửi SlipIntent;
// không gửi status/team/unitPoints và không quyết điểm lưu — điểm hiện chỉ là xem trước.

const LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const INPUT_CLASS =
  "h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm text-ds-text-primary placeholder:text-ds-text-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring";
const SELECT_CLASS = `${INPUT_CLASS} pr-8`;
const TEXTAREA_CLASS =
  "w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-3 py-2 text-sm text-ds-text-primary placeholder:text-ds-text-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring";

const digitsOf = (value) => String(value ?? "").replace(/\D+/g, "");
const finiteNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

function typeViewOf(types, optionKey) {
  const fromPage = (Array.isArray(types) ? types : []).find((type) => type.optionKey === optionKey);
  if (fromPage) {
    return {
      ...fromPage,
      label: fromPage.label ?? fromPage.name ?? fromPage.optionKey,
      noteAlways: Boolean(fromPage.noteAlways ?? fromPage.noteRequired),
      hasExtra: Boolean(fromPage.hasExtra ?? (fromPage.extraUnit !== null && fromPage.extraUnit !== undefined)),
      deductDeclarationPoints: Boolean(fromPage.deductDeclarationPoints ?? fromPage.optionKey === "cancel_staff"),
    };
  }
  const option = findSlipOption(optionKey);
  if (!option) return null;
  const units = resolveSlipUnits(optionKey, {}) ?? { unit: 0, extraUnit: null, grades: null };
  return {
    ...option,
    licenseCode: option.licenseCode ?? "",
    unit: units.unit,
    extraUnit: units.extraUnit,
    grades: units.grades,
    deductDeclarationPoints: option.optionKey === "cancel_staff",
  };
}

function manualDeclaration(number) {
  return {
    soTk: number,
    date: "",
    month: "",
    company: "",
    mst: "",
    staffRaw: "",
    staffName: "",
    deleted: false,
    slips: [],
    notInSystem: true,
  };
}

function initialPicked(slip, initialRef) {
  if (slip) {
    const refs = Array.isArray(slip.references) ? slip.references : [];
    return refs.map((number, index) => ({
      soTk: digitsOf(number),
      date: "",
      month: "",
      company: index === 0 ? slip.companyName ?? "" : "",
      mst: index === 0 ? slip.taxCode ?? "" : "",
      staffRaw: "",
      staffName: "",
      deleted: false,
      slips: [],
      notInSystem: false,
      ...(refs.length === 1 && slip.optionKey === "cancel_staff" && typeof slip.declarationPoints === "number"
        ? { kpiPoints: slip.declarationPoints }
        : {}),
    }));
  }
  const number = digitsOf(initialRef);
  return number.length === 11 || number.length === 12 ? [manualDeclaration(number)] : [];
}

function initialOverride(slip, types) {
  if (!slip) return { open: false, value: "" };
  const refs = Array.isArray(slip.references) ? slip.references : [];
  const computed = previewSlipPoints({
    optionKey: slip.optionKey,
    quantity: refs.length ? refs.length : slip.quantity,
    grade: slip.grade,
    extraQuantity: slip.extraQuantity ?? 0,
    types,
  });
  if (!computed.ok || typeof slip.totalPoints !== "number") return { open: false, value: "" };
  const declPoints = slip.optionKey === "cancel_staff" ? Number(slip.declarationPoints || 0) : 0;
  const expectedTotal = roundSlipPoint(computed.totalPoints - declPoints);
  if (Math.abs(expectedTotal - slip.totalPoints) < 0.005) return { open: false, value: "" };
  return { open: true, value: String(slip.totalPoints) };
}

function sumDeclarationPoints(picked, slip, optionKey) {
  if (optionKey !== "cancel_staff" || !Array.isArray(picked) || picked.length === 0) return 0;
  const hasAnyLookupPoints = picked.some((item) => Number.isFinite(Number(item?.kpiPoints)));
  if (!hasAnyLookupPoints && slip?.optionKey === "cancel_staff" && Array.isArray(slip.references)) {
    const initialSet = slip.references.map((n) => digitsOf(n)).join(",");
    const currentSet = picked.map((item) => digitsOf(item?.soTk)).join(",");
    if (initialSet && initialSet === currentSet) {
      return roundSlipPoint(Number(slip.declarationPoints) || 0);
    }
  }
  const total = picked.reduce((sum, item) => {
    const pts = Number(item?.kpiPoints);
    return Number.isFinite(pts) ? sum + pts : sum;
  }, 0);
  return roundSlipPoint(total);
}

function monthParts(month) {
  const [yyyy, mm] = String(month ?? "").split("-");
  return { yyyy, m: Number(mm) };
}

export default function SlipFormPanel({
  slip = null,
  initialRef = "",
  initialStaff = "",
  pageMonth = "",
  today = "",
  items = [],
  people = [],
  roster = null,
  types = [],
  viewer = {},
  autoApprove = { enabled: false },
  onLookup = async () => ({ items: [] }),
  onSubmit = async () => {},
  onClose = () => {},
  onSaved = () => {},
}) {
  const appDialog = useAppDialog();
  const initialTypeKey = slip?.optionKey ?? "";
  const [groupKey, setGroupKey] = useState(
    () => typeViewOf(types, initialTypeKey)?.group ?? findSlipOption(initialTypeKey)?.group ?? "",
  );
  const [optionKey, setOptionKey] = useState(initialTypeKey);
  const [picked, setPicked] = useState(() => initialPicked(slip, initialRef));
  const [staffName, setStaffName] = useState(() => slip?.staffName ?? (viewer.kind === "submitter" ? viewer.staffName : initialStaff) ?? "");
  const [month, setMonth] = useState(() => slip?.month ?? pageMonth);
  const [customer, setCustomer] = useState(() => slip?.customerId ? {
    id: slip.customerId, name: slip.customerName, taxCode: slip.customerTaxCode, kind: slip.customerKind,
  } : null);
  const [beneficiary, setBeneficiary] = useState(() => slip?.beneficiaryTaxCode ? {
    taxCode: slip.beneficiaryTaxCode, name: slip.beneficiaryName,
  } : null);
  const [serviceDate, setServiceDate] = useState(() => slip?.serviceDate ?? "");
  const [validDate, setValidDate] = useState(true);
  const [quantity, setQuantity] = useState(() => String(slip?.quantity ?? 1));
  const [grade, setGrade] = useState(() => String(slip?.grade ?? 5));
  const [extraQuantity, setExtraQuantity] = useState(() => String(slip?.extraQuantity ?? 0));
  const [overrideVisible, setOverrideVisible] = useState(() => initialOverride(slip, types).open);
  const [overridePoints, setOverridePoints] = useState(() => initialOverride(slip, types).value);
  const [note, setNote] = useState(() => slip?.note ?? "");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef(null);
  const askingRef = useRef(false);

  const type = typeViewOf(types, optionKey);
  const isGrade = type?.kind === "grade";
  const currentMonth = String(today ?? "").slice(0, 7) || pageMonth;
  const quantityNumber = picked.length ? picked.length : Number(quantity);
  const computed = type
    ? previewSlipPoints({
        optionKey,
        quantity: quantityNumber,
        grade: Number(grade),
        extraQuantity: Number(extraQuantity),
        types,
      })
    : null;
  const overrideNumber = finiteNumber(overridePoints);
  const hasOverride = overrideVisible && overridePoints.trim() !== "" && overrideNumber !== null;
  const declarationPoints = sumDeclarationPoints(picked, slip, optionKey);
  const showDeclarationPointsLine = optionKey === "cancel_staff" && picked.length > 0;
  const computedTotal = computed?.ok
    ? optionKey === "cancel_staff"
      ? roundSlipPoint(computed.totalPoints - declarationPoints)
      : computed.totalPoints
    : null;
  const previewTotal = hasOverride ? overrideNumber : computedTotal;
  const needsNote = Boolean(type?.noteAlways || (previewTotal !== null && previewTotal < 0));
  const willWait = viewer.kind === "submitter" && !autoApprove.enabled;
  const title = slip ? copy.titleEdit : copy.titleAdd;

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const markDirty = () => setDirty(true);
  const chooseGroup = (key) => {
    if (key === groupKey) return;
    setGroupKey(key);
    setOptionKey("");
    markDirty();
  };
  const chooseOption = (key) => {
    if (key !== optionKey) markDirty();
    setOptionKey(key);
    const nextType = typeViewOf(types, key);
    if (nextType?.kind === "grade") {
      const valid = (nextType.grades ?? []).some((entry) => entry.value === Number(grade));
      if (!valid) {
        const preferred = nextType.grades?.find((entry) => entry.value === 5) ?? nextType.grades?.[0];
        setGrade(String(preferred?.value ?? ""));
      }
    }
  };

  const pickDeclaration = (item) => {
    const normalized = { ...item, soTk: digitsOf(item.soTk) };
    const wasEmpty = picked.length === 0;
    setPicked((current) => (current.some((entry) => entry.soTk === normalized.soTk) ? current : [...current, normalized]));
    markDirty();
    if (!wasEmpty) return;
    if (!customer) {
      if (viewer.kind === "approver" && normalized.staffName) setStaffName(normalized.staffName);
      if (normalized.month && normalized.month <= currentMonth) setMonth(normalized.month);
    }
  };
  const removeDeclaration = (number) => {
    setPicked((current) => current.filter((entry) => entry.soTk !== number));
    markDirty();
  };

  const requestClose = async () => {
    if (busy || askingRef.current) return;
    if (!dirty) {
      onClose();
      return;
    }
    askingRef.current = true;
    try {
      const confirmed = await appDialog.confirm(copy.discardBody, {
        title: copy.discardTitle,
        confirmLabel: copy.discardConfirm,
        cancelLabel: copy.discardBack,
      });
      if (confirmed) onClose();
    } finally {
      askingRef.current = false;
    }
  };

  const validationError = () => {
    if (!type) return CHECKS.pickType;
    if (!staffName) return CHECKS.pickStaff;
    if (beneficiary && !customer && !isGrade) return "Chọn bên thuê dịch vụ hoặc bỏ doanh nghiệp được phục vụ.";
    if (customer && !isGrade && (!validDate || !month || month < customerStartMonth ||
      !serviceDate.startsWith(month + "-") || (today && serviceDate > today))) {
      return "Chọn ngày làm dịch vụ trong tháng tính điểm, từ 01/12/2026 đến hôm nay.";
    }
    if (type.needsDeclaration && picked.length === 0) return CHECKS.needDeclaration;
    if (needsNote && !note.trim()) return CHECKS.needNote;
    return "";
  };

  const buildIntent = () => {
    const intent = { optionKey, month, staffName };
    if (customer && !isGrade) {
      intent.customerId = customer.id;
      intent.serviceDate = serviceDate;
      if (beneficiary) intent.beneficiaryTaxCode = beneficiary.taxCode;
      else if (slip?.beneficiaryTaxCode) intent.beneficiaryTaxCode = "";
    } else if (slip?.customerId) {
      intent.customerId = "";
      intent.serviceDate = "";
      if (slip?.beneficiaryTaxCode) intent.beneficiaryTaxCode = "";
    }
    if (isGrade) {
      intent.grade = Number(grade);
    } else {
      if (picked.length) intent.references = picked.map((item) => item.soTk);
      else {
        intent.quantity = Number(quantity);
        // Merge của máy chủ là payload.references ?? current.references: phiếu đang có tờ khai
        // mà người dùng bỏ hết thì phải gửi mảng rỗng tường minh, không thì bản vá giữ tờ khai cũ
        // (design 3.5). Khi ấy quantity là số lượng thật vì máy chủ không còn suy ra từ tờ khai.
        if (slip && Array.isArray(slip.references) && slip.references.length > 0) intent.references = [];
      }
      if (type?.hasExtra) intent.extraQuantity = Number(extraQuantity || 0);
    }
    if (note.trim()) intent.note = note.trim();
    if (hasOverride) intent.totalPoints = overrideNumber;
    return intent;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const clientError = validationError();
    if (clientError) {
      setError(clientError);
      return;
    }
    setBusy(true);
    setError("");
    let succeeded = false;
    try {
      await onSubmit(buildIntent(), slip);
      succeeded = true;
      const toastText = slip ? copy.toastEdited : willWait ? copy.toastSubmitted : copy.toastSavedActive;
      toast.success(toastText, { prefix: false });
      onSaved({ month });
    } catch (err) {
      setError(err?.message ?? String(err));
    } finally {
      if (!succeeded) setBusy(false);
    }
  };

  const person = people.find((entry) => entry.name === staffName);
  const timeline = useMemo(() => (roster ? buildTeamTimeline(roster) : null), [roster]);
  const resolvedTeam = staffName && month && timeline
    ? resolveTeamMember(timeline, staffName, !isGrade && customer && serviceDate ? serviceDate : lastDayOfMonth(month))
    : null;
  const teamName = resolvedTeam?.known
    ? resolvedTeam.team
    : (person?.team ?? (slip?.staffName === staffName ? slip.teamName : "") ?? "");
  const peopleOptions = [...people];
  if (staffName && !peopleOptions.some((entry) => entry.name === staffName)) {
    peopleOptions.unshift({ name: staffName, team: teamName, active: true });
  }
  const formGroups = groupsFromPageTypes(types, { includeArchived: false, keepOptionKey: slip?.optionKey ?? "" });
  const group = formGroups.find((entry) => entry.key === groupKey);
  const grades = type?.grades ?? [];
  // Link sâu ?new=1&ref/staff mở form đã "đang nhập": vẫn hiện các trường lõi dù chưa chọn loại.
  const showCoreFields = Boolean(type || initialStaff || initialRef);
  const sameMonth = month && month === pageMonth;
  const change = sameMonth && staffName && previewTotal !== null
    ? staffTotalChange(items, staffName, month, slip?.id, previewTotal)
    : null;
  const submitLabel = willWait ? copy.submit : copy.save;
  const hint = viewer.kind === "approver" ? copy.hintApprover : autoApprove.enabled ? copy.hintAutoApprove : copy.hintPending;
  const monthText = monthParts(month);

  return (
    <Dialog open onOpenChange={(next) => (!next ? void requestClose() : null)}>
      <DialogContent
        hideClose
        className="fixed inset-y-0 right-0 left-auto flex h-full w-full max-w-[520px] translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto overscroll-contain rounded-none border-l border-ds-border-subtle bg-ds-surface-overlay p-5 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[520px]"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-3">
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{title}</DialogTitle>
          <button
            type="button"
            aria-label={detailCopy.closeAria}
            onClick={() => void requestClose()}
            className="rounded-md p-1 text-ds-text-secondary hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            <XIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form className="mt-4 flex flex-1 flex-col gap-4" onSubmit={submit}>
          <fieldset>
            <legend className={LABEL_CLASS}>{copy.whatAbout}</legend>
            <div className="mt-2 flex flex-wrap gap-1">
              {formGroups.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  aria-pressed={groupKey === entry.key}
                  onClick={() => chooseGroup(entry.key)}
                  className={cn(
                    "rounded-md border px-2.5 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ds-accent-ring",
                    groupKey === entry.key
                      ? "border-ds-accent bg-ds-accent-soft font-medium text-ds-text-primary"
                      : "border-ds-border-subtle bg-ds-surface-card text-ds-text-secondary hover:bg-ds-surface-muted",
                  )}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            {group ? (
              <div className="mt-2 flex flex-col rounded-md border border-ds-border-subtle bg-ds-surface-card">
                {group.options.map((option) => {
                  const optionType = typeViewOf(types, option.optionKey);
                  const pointsText = option.kind === "grade"
                    ? copy.pointsGrade
                    : fillCopy(copy.pointsEach, { unit: formatPoints(optionType?.unit) });
                  return (
                    <label
                      key={option.optionKey}
                      className="flex cursor-pointer items-center gap-2 border-b border-ds-border-subtle px-3 py-2 text-sm last:border-b-0 hover:bg-ds-surface-muted"
                    >
                      <input
                        type="radio"
                        name="slip-type"
                        value={option.optionKey}
                        checked={optionKey === option.optionKey}
                        onChange={() => chooseOption(option.optionKey)}
                        className="h-4 w-4 accent-ds-accent"
                      />
                      <span className="min-w-0 flex-1 text-ds-text-primary">{option.label}</span>
                      <span className="shrink-0 text-xs text-ds-text-muted">{pointsText}</span>
                    </label>
                  );
                })}
              </div>
            ) : null}
          </fieldset>

          {!type ? <p className="text-sm text-ds-text-muted">{copy.pickTypeFirst}</p> : null}

          {type && !isGrade && (
            <CustomerPicker customer={customer} beneficiary={beneficiary} month={month} today={today} serviceDate={serviceDate}
              onValid={setValidDate}
              onDate={(value) => { setServiceDate(value); markDirty(); }}
              onSelectBeneficiary={(item) => { setBeneficiary(item); markDirty(); }}
              onSelect={(item) => {
                setCustomer(item);
                if (!item) {
                  setServiceDate("");
                  setBeneficiary(null);
                }
                else if (!serviceDate && today.startsWith(month + "-")) setServiceDate(today);
                markDirty();
              }}
            />
          )}

          {(type ? !isGrade : Boolean(initialRef)) ? (
            <div className="flex flex-col gap-1.5">
              <SlipDeclarationPicker
                required={Boolean(type?.needsDeclaration)}
                picked={picked}
                optionKey={optionKey}
                editingSlipId={slip?.id ?? ""}
                onPick={pickDeclaration}
                onRemove={removeDeclaration}
                lookup={onLookup}
              />
              {optionKey === "cancel_staff" ? (
                <p className="text-sm text-ds-text-muted">{copy.cancelStaffDeclarationHint}</p>
              ) : null}
            </div>
          ) : null}

          {showCoreFields ? (
            <>
              <div className="flex flex-col gap-1">
                <label htmlFor="slip-staff" className={LABEL_CLASS}>{copy.staff}</label>
                <select
                  id="slip-staff"
                  value={staffName}
                  disabled={viewer.kind === "submitter"}
                  onChange={(event) => {
                    setStaffName(event.target.value);
                    markDirty();
                  }}
                  className={SELECT_CLASS}
                >
                  <option value="">{copy.staffPlaceholder}</option>
                  {peopleOptions.map((entry) => (
                    <option key={entry.name} value={entry.name}>
                      {entry.active ? entry.name : `${entry.name} ${copy.staffDepartedSuffix}`}
                    </option>
                  ))}
                </select>
                {staffName ? (
                  <p className="text-xs text-ds-text-muted">
                    {teamName ? fillCopy(copy.teamLine, { team: teamName }) : copy.noTeamLine}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="slip-month" className={LABEL_CLASS}>{copy.month}</label>
                <input
                  id="slip-month"
                  type="month"
                  value={month}
                  max={currentMonth}
                  onChange={(event) => {
                    setMonth(event.target.value);
                    markDirty();
                  }}
                  className={INPUT_CLASS}
                />
                {picked.length && !customer ? <p className="text-xs text-ds-text-muted">{copy.monthFromDeclaration}</p> : null}
              </div>

              {isGrade ? (
                <div className="flex flex-col gap-1">
                  <label htmlFor="slip-grade" className={LABEL_CLASS}>{copy.gradeLabel}</label>
                  <select
                    id="slip-grade"
                    value={grade}
                    onChange={(event) => {
                      setGrade(event.target.value);
                      markDirty();
                    }}
                    className={SELECT_CLASS}
                  >
                    {grades.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {fillCopy(copy.gradeOption, {
                          label: gradeBaseLabel(entry.label),
                          points: formatPoints(entry.value),
                        })}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {type && !isGrade && picked.length === 0 ? (
                <div className="flex flex-col gap-1">
                  <label htmlFor="slip-quantity" className={LABEL_CLASS}>{copy.quantity}</label>
                  <input
                    id="slip-quantity"
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    value={quantity}
                    onChange={(event) => {
                      setQuantity(event.target.value);
                      markDirty();
                    }}
                    className={INPUT_CLASS}
                  />
                </div>
              ) : null}

              {type && !isGrade && type.hasExtra ? (
                <div className="flex flex-col gap-1">
                  <label htmlFor="slip-extra-quantity" className={LABEL_CLASS}>{copy.extraQuantity}</label>
                  <input
                    id="slip-extra-quantity"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={extraQuantity}
                    onChange={(event) => {
                      setExtraQuantity(event.target.value);
                      markDirty();
                    }}
                    className={INPUT_CLASS}
                  />
                </div>
              ) : null}

              {viewer.canOverridePoints ? (
                <div className="flex flex-col items-start gap-2">
                  <button
                    type="button"
                    onClick={() => setOverrideVisible((current) => !current)}
                    className="text-sm font-medium text-ds-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
                  >
                    {copy.overridePointsToggle}
                  </button>
                  {overrideVisible ? (
                    <div className="flex w-full flex-col gap-1">
                      <label htmlFor="slip-override-points" className={LABEL_CLASS}>{copy.overridePoints}</label>
                      <input
                        id="slip-override-points"
                        type="number"
                        step="0.05"
                        value={overridePoints}
                        onChange={(event) => {
                          setOverridePoints(event.target.value);
                          markDirty();
                        }}
                        className={INPUT_CLASS}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-col gap-1">
                <label htmlFor="slip-note" className={LABEL_CLASS}>
                  {needsNote ? copy.noteRequired : copy.note}
                </label>
                <textarea
                  id="slip-note"
                  rows={3}
                  value={note}
                  onChange={(event) => {
                    setNote(event.target.value);
                    markDirty();
                  }}
                  placeholder={copy.notePlaceholder}
                  className={TEXTAREA_CLASS}
                />
              </div>

              {computed?.ok && previewTotal !== null ? (
                <div className="rounded-md border border-ds-border-subtle bg-ds-surface-muted px-3 py-2">
                  {!isGrade ? (
                    <div className="text-xs text-ds-text-secondary">
                      {fillCopy(picked.length ? copy.previewTimes : copy.previewTimesCount, {
                        n: computed.quantity,
                        unit: formatPoints(computed.unitPoints),
                      })}
                      {computed.extraQuantity > 0 ? (
                        <span className="ml-2">
                          {fillCopy(copy.previewExtra, {
                            n: computed.extraQuantity,
                            unit: formatPoints(computed.extraUnitPoints),
                          })}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  {showDeclarationPointsLine ? (
                    <div className="mt-0.5 text-xs tabular-nums text-ds-text-secondary">
                      {fillCopy(copy.previewDeclarationPoints, { points: formatPoints(-declarationPoints) })}
                    </div>
                  ) : null}
                  <div className="mt-1 text-base font-semibold tabular-nums text-ds-text-primary">
                    {fillCopy(copy.previewTotal, { total: formatPoints(previewTotal) })}
                  </div>
                  {change ? (
                    <p className="mt-1 text-sm text-ds-text-secondary">
                      {fillCopy(willWait ? copy.previewChangePending : copy.previewChange, {
                        m: monthText.m,
                        yyyy: monthText.yyyy,
                        name: staffName,
                        before: formatPoints(change.before),
                        after: formatPoints(change.after),
                      })}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}

          {error ? (
            <p ref={errorRef} role="alert" tabIndex={-1} className="text-sm text-ds-destructive focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
              {error}
            </p>
          ) : null}

          <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-ds-border-subtle pt-4">
            <p className="mr-auto text-xs text-ds-text-muted">{hint}</p>
            <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => void requestClose()}>
              {copy.cancel}
            </Button>
            <Button type="submit" size="sm">
              {busy ? copy.saving : submitLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
