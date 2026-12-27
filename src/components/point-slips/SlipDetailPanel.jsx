import React, { useEffect, useState } from "react";
import { AskAbout } from "../ai-assistant/AskAbout.jsx";
import { XIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAppDialog } from "@/hooks/useAppDialog";
import { toast } from "@/shared/toast";
import { computationText, formatPoints, historyLine, monthLabel, resolveSlipFullLabel } from "./model/slipView.js";
import RejectDialog from "./dialogs/RejectDialog.jsx";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { customerRole } from "../service-customers/customers.js";
import { DETAIL as copy, NAMES, TABLE as tableCopy, fillCopy } from "./pointSlipsCopy.js";

// Panel chi tiết phiếu điểm (design 5.5): drawer phải theo mẫu MemberPanel — hideClose + một nút X.
// Nội dung: điểm + trạng thái, câu cách tính, lý do từ chối / ghi chú chờ duyệt, các trường,
// lịch sử mới nhất trước. Footer theo can: decide → Duyệt/Từ chối, edit → Sửa, delete → Xoá.
// Mọi lệnh ghi do TRANG truyền xuống (onApprove/onReject/onDelete, đi qua write helper của trang);
// lỗi ném ngược lại hiện trong role="alert", kèm nút Tải lại (design 5.5 mục 409).

const STATUS_STYLE = {
  approved: "bg-ds-success-soft text-ds-success-text",
  pending: "bg-ds-warning-soft text-ds-warning-text",
  rejected: "bg-ds-destructive-surface text-ds-destructive-text",
};
const STATUS_TEXT = {
  approved: NAMES.statusApproved,
  pending: NAMES.statusPending,
  rejected: NAMES.statusRejected,
};

const SECTION_TITLE = "text-sm font-semibold text-ds-text-primary";

function historyTime(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()} ${hh}:${mi}`;
}

function InfoRow({ label, children }) {
  return (
    <div className="flex gap-2 text-sm leading-6">
      <span className="w-24 shrink-0 text-ds-text-secondary">{label}</span>
      <span className="min-w-0 flex-1 text-ds-text-primary">{children}</span>
    </div>
  );
}

function DeclarationLinks({ references, companyName }) {
  const refs = Array.isArray(references) ? references : [];
  if (!refs.length) return <span className="text-ds-text-muted">{copy.noDeclaration}</span>;
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
      {refs.map((number, index) => (
        <a
          key={`${number}-${index}`}
          href={`?tab=import&importTab=list&q=${encodeURIComponent(number)}`}
          className="font-mono text-xs font-medium text-ds-accent hover:underline underline-offset-2"
        >
          {number}
        </a>
      ))}
      {companyName ? <span className="text-xs text-ds-text-muted">{companyName}</span> : null}
    </span>
  );
}

export default function SlipDetailPanel({
  slip = null,
  types = [],
  viewer = {},
  onClose = () => {},
  onStaffFilter = () => {},
  onApprove = async () => {},
  onReject = async () => {},
  onDelete = async () => {},
  onEdit = () => {},
  onReload = () => {},
}) {
  const appDialog = useAppDialog();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  useEffect(() => {
    setError("");
    setBusy(false);
  }, [slip?.id, slip?.version]);

  if (!slip) return null;

  // Một lệnh ghi của panel: chờ promise của trang, thành công thì toast + đóng, lỗi hiện nguyên văn.
  const act = async (invoke, toastText) => {
    setBusy(true);
    setError("");
    try {
      await invoke();
      toast.success(toastText, { prefix: false });
      onClose();
    } catch (err) {
      setError(err?.message ?? String(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    // Design 6.4: câu "Điểm KPI tháng … sẽ thay đổi." đứng TRƯỚC câu nhật ký cuối (như mockup).
    const sentences = [
      fillCopy(copy.deleteBody, {
        fullLabel: resolveSlipFullLabel(slip, types),
        name: slip.staffName,
        points: formatPoints(slip.totalPoints),
      }),
    ];
    if (slip.status === "approved") {
      const [year, mm] = String(slip.month ?? "").split("-");
      sentences.push(fillCopy(copy.deleteBodyApprovedExtra, { m: Number(mm), yyyy: year, name: slip.staffName }));
    }
    sentences.push(copy.deleteBodyLog);
    const body = sentences.join(" ");
    const confirmed = await appDialog.confirm(body, {
      title: copy.deleteTitle,
      confirmLabel: copy.deleteConfirm,
      cancelLabel: copy.deleteCancel,
      variant: "destructive",
    });
    if (!confirmed) return;
    await act(() => onDelete(slip), copy.toastDeleted);
  };

  const submitReject = async (reason) => {
    // Ném lỗi ra cho RejectDialog hiện trong role="alert" của nó; thành công thì toast + đóng panel.
    await onReject(slip, reason);
    toast.success(copy.toastRejected, { prefix: false });
    onClose();
  };

  const can = slip.can ?? {};
  const editLabel = viewer.kind === "submitter" && slip.status === "rejected" ? copy.editResend : copy.edit;
  const history = [...(Array.isArray(slip.history) ? slip.history : [])].reverse();
  const negative = Number(slip.totalPoints) < 0;

  return (
    <>
      <Dialog open onOpenChange={(next) => (!next ? onClose() : null)}>
        <DialogContent
        hideClose
        className="fixed inset-y-0 right-0 left-auto flex h-full w-full max-w-[480px] translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none border-l border-ds-border-subtle bg-ds-surface-overlay p-5 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[480px]"
        aria-label={copy.title}
      >
        <div className="flex items-start justify-between gap-3">
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.title}</DialogTitle>
          <DialogClose asChild>
            <button
              type="button"
              aria-label={copy.closeAria}
              className="rounded-md p-1 text-ds-text-secondary hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </DialogClose>
        </div>

        <AskAbout kind="slip" id={slip.id} />
        <div className="mt-3 flex flex-wrap items-baseline gap-2">
          <span className={cn("text-2xl font-semibold tabular-nums", negative ? "text-ds-destructive-text" : "text-ds-text-primary")}>
            {formatPoints(slip.totalPoints)}
          </span>
          <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", STATUS_STYLE[slip.status] ?? "bg-ds-surface-muted text-ds-text-secondary")}>
            {STATUS_TEXT[slip.status] ?? slip.status}
          </span>
        </div>
        <p className="mt-1 text-sm text-ds-text-secondary">{computationText(slip, types)}</p>
        {Number(slip.declarationPoints) > 0 ? (
          <p className="mt-0.5 text-sm tabular-nums text-ds-text-secondary">
            {fillCopy(copy.declarationPointsDeducted, {
              points: formatPoints(-Number(slip.declarationPoints)),
            })}
          </p>
        ) : null}

        {slip.status === "rejected" && slip.rejectReason ? (
          <p className="mt-3 rounded-md border border-ds-destructive-border bg-ds-destructive-surface px-3 py-2 text-sm text-ds-destructive-text">
            {fillCopy(copy.rejectReason, { reason: slip.rejectReason })}
          </p>
        ) : null}
        {slip.status === "pending" ? (
          <p className="mt-3 rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text">
            {copy.waitingNote}
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-1.5">
          <h3 className={SECTION_TITLE}>{copy.sectionContent}</h3>
          <InfoRow label={copy.labelType}>{resolveSlipFullLabel(slip, types)}</InfoRow>
          <InfoRow label={copy.labelStaff}>
            <button
              type="button"
              className="font-medium text-ds-accent hover:underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
              onClick={() => onStaffFilter(slip.staffName)}
            >
              {slip.staffName}
            </button>
          </InfoRow>
          <InfoRow label={copy.labelTeam}>
            {slip.teamName} <span className="text-xs text-ds-text-muted">{slip.serviceDate ? "(theo ngày làm dịch vụ)" : copy.teamHint}</span>
          </InfoRow>
          <InfoRow label={copy.labelMonth}>{monthLabel(slip.month)}</InfoRow>
          {slip.customerId && (
            <>
              <InfoRow label="Bên thuê dịch vụ">
                <span className="block break-words">{slip.customerName}</span>
                <span className="text-xs text-ds-text-secondary">
                  {customerRole({ kind: slip.customerKind })}{slip.customerTaxCode ? " · " + slip.customerTaxCode : ""}
                </span>
              </InfoRow>
              {slip.beneficiaryTaxCode && (
                <InfoRow label="Doanh nghiệp được phục vụ">
                  <span className="block break-words">{slip.beneficiaryName || slip.beneficiaryTaxCode}</span>
                  {slip.beneficiaryName && <span className="text-xs text-ds-text-secondary">{slip.beneficiaryTaxCode}</span>}
                </InfoRow>
              )}
              <InfoRow label="Ngày làm dịch vụ">{formatDisplayDate(slip.serviceDate)}</InfoRow>
            </>
          )}
          <InfoRow label={copy.labelDeclarations}>
            <DeclarationLinks references={slip.references} companyName={slip.companyName} />
          </InfoRow>
          <InfoRow label={copy.labelNote}>
            {slip.note ? slip.note : <span className="text-ds-text-muted">{copy.emptyNote}</span>}
          </InfoRow>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <h3 className={SECTION_TITLE}>{copy.sectionHistory}</h3>
          {history.map((entry, index) => (
            <div key={`${entry.ts}-${index}`} className="flex flex-col">
              <span className="text-sm text-ds-text-primary">{historyLine(entry)}</span>
              <span className="text-xs text-ds-text-muted">{historyTime(entry.ts)}</span>
            </div>
          ))}
        </div>

        {error ? (
          <div className="mt-4 flex flex-col gap-2">
            <p role="alert" className="text-sm text-ds-destructive-text">
              {error}
            </p>
            <div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setError("");
                  onReload();
                }}
              >
                {tableCopy.reload}
              </Button>
            </div>
          </div>
        ) : null}

        {can.decide || can.edit || can.delete ? (
          <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-ds-border-subtle pt-4">
            {can.delete ? (
              <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={confirmDelete} className="mr-auto">
                {copy.delete}
              </Button>
            ) : null}
            {can.edit ? (
              <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => onEdit(slip)}>
                {editLabel}
              </Button>
            ) : null}
            {can.decide ? (
              <>
                <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setRejectOpen(true)}>
                  {copy.reject}
                </Button>
                <Button type="button" size="sm" disabled={busy} onClick={() => act(() => onApprove(slip), copy.toastApproved)}>
                  {copy.approve}
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
        </DialogContent>
      </Dialog>
      <RejectDialog
        open={rejectOpen}
        count={1}
        onClose={() => setRejectOpen(false)}
        onSubmit={submitReject}
      />
    </>
  );
}
