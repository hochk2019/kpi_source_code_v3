import React from "react";
import { XIcon, Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { MEMBER_PANEL, fillCopy } from "./teamRosterCopy.js";
import { correctableDates } from "./model/rosterView.js";

// Panel chi tiết một nhân viên (design 6.3), mẫu MstDetailPanel: drawer phải từ Radix dialog.
// Thuần hiển thị — mọi dữ liệu (periods, stats hai tháng, mst, account) do trang chuẩn bị sẵn.
// Footer chỉ cho editor: Sửa thông tin / Chuyển tổ / Cho nghỉ (hoặc Cho đi làm lại).

const fmtInt = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const fmtPoint = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const num = (value, point) => {
  if (value === null || value === undefined) return "—";
  return point ? fmtPoint.format(value) : fmtInt.format(value);
};

const SECTION_TITLE = "text-sm font-semibold text-ds-text-primary";
const LINK_CLASS = "text-sm font-medium text-ds-accent hover:underline underline-offset-2";

const dayAfter = (ymd) => {
  const [year, month, day] = String(ymd).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
};

// Nút bút chì nhỏ cạnh một ngày sửa được (design 5.2): ghost, 16px, nhãn đầy đủ cho trình đọc màn hình.
function EditDateButton({ entry, onEditDate }) {
  return (
    <button
      type="button"
      aria-label={`Sửa ngày ${formatDisplayDate(entry.date)}`}
      onClick={() => onEditDate?.(entry)}
      className="inline-flex items-center rounded p-0.5 align-middle text-ds-text-secondary hover:bg-ds-surface-muted hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
    >
      <Pencil className="h-4 w-4" />
    </button>
  );
}

function InfoRow({ label, children }) {
  return (
    <div className="flex gap-2 text-sm leading-6">
      <span className="w-24 shrink-0 text-ds-text-secondary">{label}</span>
      <span className="min-w-0 flex-1 text-ds-text-primary">{children}</span>
    </div>
  );
}

export default function MemberPanel({
  open,
  member,
  team = null,
  isLead = false,
  account = null,
  accountVisible = false,
  periods = [],
  months = { prev: 0, cur: 0 },
  statsCurrent = null,
  statsPrevious = null,
  mstCount = 0,
  canEdit = false,
  canEditDates = false,
  onClose,
  onEdit,
  onMove,
  onLeave,
  onReturn,
  onEditDate,
}) {
  const copy = MEMBER_PANEL;
  if (!member) return null;
  const departed = Boolean(member.leftOn);
  // periods đến tay panel là mới nhất trước; correctableDates cần cũ nhất trước (design 5.2).
  const correctable = canEditDates ? correctableDates([...periods].reverse(), member.leftOn ?? null) : [];
  const startEntryOf = (period) => correctable.find((entry) => entry.kind !== "leave" && entry.date === period.from) ?? null;
  const leaveEntryOf = (period) =>
    correctable.find((entry) => entry.kind === "leave" && period.to && entry.date === dayAfter(period.to)) ?? null;

  const monthLine = (month, stats) =>
    fillCopy(copy.monthLine, {
      m: month,
      n: num(stats?.decls, false),
      x: num(stats?.kpi, true),
    });

  const periodLine = (period) => {
    const fromText = period.from ? `từ ${formatDisplayDate(period.from)}` : copy.fromStart;
    const toText = period.to ? `đến ${formatDisplayDate(period.to)}` : copy.toNow;
    return `${period.team}: ${fromText} ${toText}`;
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent hideClose
        className="fixed inset-y-0 right-0 left-auto flex h-full w-full max-w-[480px] translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none border-l border-ds-border-subtle bg-ds-surface-overlay p-5 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[480px]"
        aria-label={member.name}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{member.name}</DialogTitle>
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Đóng"
              className="rounded p-1 text-ds-text-secondary hover:bg-ds-surface-muted hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </DialogClose>
        </div>

        <section aria-label={copy.secInfo} className="mb-5">
          <h3 className={SECTION_TITLE}>{copy.secInfo}</h3>
          <div className="mt-1.5 flex flex-col">
            <InfoRow label={copy.infoTeam}>
              {departed ? (
                fillCopy(copy.departedInfo, { date: formatDisplayDate(member.leftOn) })
              ) : (
                <>
                  {team?.name ?? ""}
                  {isLead ? ` ${copy.leadSuffix}` : ""}
                </>
              )}
            </InfoRow>
            <InfoRow label={copy.infoAliases}>
              {member.aliases?.length ? member.aliases.join(", ") : <span className="text-ds-text-muted">{copy.noAliases}</span>}
            </InfoRow>
            <InfoRow label={copy.infoNotes}>
              {member.notes ? member.notes : <span className="text-ds-text-muted">{copy.emptyNotes}</span>}
            </InfoRow>
            {accountVisible ? (
              <InfoRow label={copy.infoAccount}>
                {account ?? <span className="text-ds-text-muted">Chưa có</span>}
              </InfoRow>
            ) : null}
          </div>
        </section>

        <section aria-label={copy.secTeams} className="mb-5">
          <h3 className={SECTION_TITLE}>{copy.secTeams}</h3>
          <ul className="mt-1.5 flex flex-col gap-1 text-sm text-ds-text-primary">
            {periods.map((period, index) => {
              if (!canEditDates) return <li key={index}>{periodLine(period)}</li>;
              const startEntry = startEntryOf(period);
              const leaveEntry = leaveEntryOf(period);
              const fromText = period.from ? `từ ${formatDisplayDate(period.from)}` : copy.fromStart;
              const toText = period.to ? `đến ${formatDisplayDate(period.to)}` : copy.toNow;
              return (
                <li key={index} className="flex flex-wrap items-center gap-x-1">
                  <span>{`${period.team}: ${fromText}`}</span>
                  {startEntry ? <EditDateButton entry={startEntry} onEditDate={onEditDate} /> : null}
                  <span>{`${toText}${leaveEntry ? ` · nghỉ từ ${formatDisplayDate(leaveEntry.date)}` : ""}`}</span>
                  {leaveEntry ? <EditDateButton entry={leaveEntry} onEditDate={onEditDate} /> : null}
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-label={copy.secMonths} className="mb-5">
          <h3 className={SECTION_TITLE}>{copy.secMonths}</h3>
          <ul className="mt-1.5 flex flex-col gap-1 text-sm text-ds-text-primary">
            <li>{monthLine(months.prev, statsPrevious)}</li>
            <li>{monthLine(months.cur, statsCurrent)}</li>
          </ul>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            <a className={LINK_CLASS} href={`?tab=reports&view=staff&q=${encodeURIComponent(member.name)}`}>
              {copy.openReport}
            </a>
            <a className={LINK_CLASS} href={`?tab=adjustments&staff=${encodeURIComponent(member.name)}`}>
              {copy.viewSlips}
            </a>
          </div>
        </section>

        <section aria-label={copy.secMst} className="mb-5">
          <h3 className={SECTION_TITLE}>{copy.secMst}</h3>
          <p className="mt-1.5 text-sm text-ds-text-primary">{fmtInt.format(mstCount)} MST</p>
          <div className="mt-1.5">
            <a className={LINK_CLASS} href={`?tab=mst-hq&mstTab=mst&staff=${encodeURIComponent(member.name)}`}>
              {copy.viewInMst}
            </a>
          </div>
        </section>

        {canEdit ? (
          <div className="mt-auto flex flex-wrap gap-2 border-t border-ds-border-subtle pt-4">
            <Button type="button" variant="outline" size="sm" onClick={onEdit}>{copy.edit}</Button>
            <Button type="button" variant="outline" size="sm" onClick={onMove}>{copy.move}</Button>
            {departed ? (
              <Button type="button" variant="outline" size="sm" onClick={onReturn}>{copy.return}</Button>
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={onLeave}>{copy.leave}</Button>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
