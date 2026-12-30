import React, { useCallback, useEffect, useRef, useState } from "react";
import { AskAbout } from "../ai-assistant/AskAbout.jsx";
import { ArrowLeftRight, Building2, History, Users, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MstRoleSection from "@/components/mst-roles/MstRoleSection.jsx";
import { MstRoleProfileContent } from "@/components/mst-roles/MstRoleProfileDialog.jsx";
import { useAppDialog } from "@/hooks/useAppDialog";
import { applyMstChanges } from "@/lib/store.js";
import { cn } from "@/lib/utils";
import { toast } from "@/shared/toast";
import { createMstPeriodsApi } from "./mstPeriodsApi.js";
import { MST_PERIODS_COPY, fillCopyTemplate } from "./mstPeriodsCopy.js";
import PeriodTimeline from "./PeriodTimeline.jsx";
import MstHistoryList from "./MstHistoryList.jsx";
import EditPeriodDialog from "./dialogs/EditPeriodDialog.jsx";
import EndPeriodDialog from "./dialogs/EndPeriodDialog.jsx";
import { isServiceOnlyMst, rangeText, reapplyScopeOfPeriod, stateLabel, stateTone } from "./model/periodDisplay.js";
import { buildDeleteChange } from "./model/periodChanges.js";
import { MST_PERIODS_WRITE_SOURCE } from "./model/writeSource.js";
import { isPeriodServerRefusal } from "./dialogs/assignSave.js";
import MstOperatorSection from "./MstOperatorSection.jsx";

const copy = MST_PERIODS_COPY;
const errorText = (error) => error?.message || String(error || "");
const views = [
  { value: "assignment", label: "Phân công", icon: Users },
  { value: "profile", label: "Vai trò và đại lý", icon: Building2 },
  { value: "history", label: "Lịch sử", icon: History },
];
const viewFocus = "rounded-sm focus-visible:outline-2 focus-visible:outline-ds-accent-ring";

const TONE_CLASSES = {
  success: "bg-ds-success-soft text-ds-success-text border-ds-success/30",
  warning: "bg-ds-warning-soft text-ds-warning-text border-ds-warning/40",
  destructive: "bg-ds-destructive-soft text-ds-destructive border-ds-destructive/30",
  neutral: "bg-ds-surface-muted text-ds-text-secondary border-ds-border-subtle",
};

function DetailStateBadge({ detail }) {
  const tone = stateTone(detail.state);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASSES[tone] ?? TONE_CLASSES.neutral,
      )}
    >
      {stateLabel(detail)}
    </span>
  );
}

function AgencySection({ detail, canEdit, onAssignAgency }) {
  const agency = detail.agency;
  const company = (agency ? agency.company : detail.suggested?.company)?.trim();
  const profileCompany = detail.company?.trim() ?? "";
  const showCompany = company && company.replace(/\s+/g, " ").localeCompare(
    profileCompany.replace(/\s+/g, " "), "vi", { sensitivity: "accent" },
  ) !== 0;
  const agents = agency?.agents.join(", ");

  return (
    <section aria-labelledby="mst-agency-heading" className="mb-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 id="mst-agency-heading" className="font-semibold text-ds-text-primary">
            {copy.panel.agency.title}
          </h3>
          <span className={cn("min-w-0 break-words", agents ? "font-medium text-ds-text-primary" : "text-ds-text-secondary")}>
            {agents || copy.agency.empty}
          </span>
        </div>
        {canEdit ? (
          <Button type="button" size="sm" variant="outline" onClick={onAssignAgency}
            className="min-h-11 shrink-0 sm:min-h-8">
            {copy.panel.agency.assign}
          </Button>
        ) : null}
      </div>
      {showCompany ? (
        <p className="mt-1 break-words text-sm text-ds-text-secondary">
          {fillCopyTemplate(agency ? copy.panel.agency.bindingCompany : copy.panel.agency.suggestedCompany, { company })}
        </p>
      ) : null}
    </section>
  );
}

// Panel chi tiết một MST (R8): Radix dialog ghép thành drawer phải 480px theo design 6.1.
// Lịch sử gán, giai đoạn và khoảng trống do máy chủ tính từ GET /detail.
export default function MstDetailPanel({
  mst,
  open,
  canEdit = true,
  showCommercialRole = false,
  today,
  activeView = "assignment",
  onViewChange,
  roster = null,
  reloadToken = 0,
  onClose,
  onDataChanged,
  onRequestAssign,
  onPreviewReapply,
}) {
  const apiRef = useRef(null);
  if (apiRef.current === null) apiRef.current = createMstPeriodsApi();

  const requestIdRef = useRef(0);
  const bodyRef = useRef(null);
  const profileTabRef = useRef(null);
  const restoreProfileFocus = useRef(false);
  const [result, setResult] = useState({ status: "loading", data: null, error: null });
  const [periodDialog, setPeriodDialog] = useState(null);
  const [relatedRole, setRelatedRole] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [reapplyPreviewing, setReapplyPreviewing] = useState(false);
  const appDialog = useAppDialog();

  const load = useCallback(async () => {
    if (!mst) return;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    // Giữ hồ sơ đang mở khi tải lại cùng MST để không mất thông báo lưu vai trò.
    setResult((prev) => prev.data?.mst === mst ? prev : { status: "loading", data: null, error: null });
    try {
      if (typeof apiRef.current.getDetail !== "function") {
        throw new Error("Thiếu hàm đọc chi tiết MST");
      }
      const data = await apiRef.current.getDetail(mst);
      if (requestIdRef.current === requestId) {
        setResult({ status: "ready", data, error: null });
      }
    } catch (error) {
      if (requestIdRef.current === requestId) {
        setResult({ status: "error", data: null, error });
      }
    }
  }, [mst]);

  useEffect(() => {
    setRelatedRole(null);
    restoreProfileFocus.current = false;
  }, [mst, open]);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (restoreProfileFocus.current && !relatedRole) {
      profileTabRef.current?.focus();
      restoreProfileFocus.current = false;
    }
  }, [mst, activeView, relatedRole]);

  useEffect(() => {
    if (open) load();
  }, [open, load, reloadToken]);

  const reloadAfterWrite = useCallback(async () => {
    await Promise.all([load(), onDataChanged?.()]);
  }, [load, onDataChanged]);

  const detail = result.data?.mst === mst ? result.data : null;
  const hasPeriods = Boolean(detail?.periods?.length);
  const serviceOnly = isServiceOnlyMst(detail);
  const agencyAssignment = detail && (
    <AgencySection detail={detail} canEdit={canEdit}
      onAssignAgency={() => onRequestAssign?.(mst, "agency")} />
  );

  const closePeriodDialog = useCallback(() => setPeriodDialog(null), []);

  const handleDeletePeriod = useCallback(
    async (period) => {
      if (deleting) return;
      const confirmed = await appDialog.confirm(
        fillCopyTemplate(copy.deleteConfirm.text, { range: rangeText(period), mst }),
        { confirmLabel: copy.deleteConfirm.confirm, variant: "destructive" },
      );
      if (!confirmed) return;
      setDeleting(true);
      try {
        const built = buildDeleteChange(period);
        await applyMstChanges(built.changes, { source: MST_PERIODS_WRITE_SOURCE });
        await reloadAfterWrite();
        toast.success(copy.toasts.periodDeleted, { prefix: false });
      } catch (error) {
        if (isPeriodServerRefusal(error)) await reloadAfterWrite();
        toast.error(errorText(error), { prefix: false });
      } finally {
        setDeleting(false);
      }
    },
    [appDialog, deleting, mst, reloadAfterWrite],
  );

  // D5: action tay "Áp dụng lại cho tờ khai" — luôn mở dialog kể cả khi không có gì để đổi;
  // nút bận trong lúc chờ xem trước. Lỗi xem trước do tab báo toast (alwaysOpen).
  const handleRequestReapply = useCallback(async () => {
    if (reapplyPreviewing || typeof onPreviewReapply !== "function") return;
    setReapplyPreviewing(true);
    try {
      await onPreviewReapply(mst, { alwaysOpen: true, periods: detail?.periods });
    } finally {
      setReapplyPreviewing(false);
    }
  }, [reapplyPreviewing, onPreviewReapply, mst, detail]);

  // D5/R5.1: lưu Sửa/Kết thúc giai đoạn đổi người/ngày → xem trước lặng lẽ trong đúng khoảng
  // của giai đoạn sau khi lưu, chỉ mở dialog khi willChange > 0. Xóa giai đoạn không xem trước
  // vì giai đoạn đó không còn tồn tại để chọn làm phạm vi.
  const handleEditPeriodSaved = useCallback(async ({ period } = {}) => {
    await reloadAfterWrite();
    await onPreviewReapply?.(mst, { scope: reapplyScopeOfPeriod(period) });
  }, [reloadAfterWrite, onPreviewReapply, mst]);

  const handleEndPeriodSaved = useCallback(async ({ period } = {}) => {
    await reloadAfterWrite();
    await onPreviewReapply?.(mst, { scope: reapplyScopeOfPeriod(period) });
  }, [reloadAfterWrite, onPreviewReapply, mst]);

  return (
    <>
      <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
        <DialogContent hideClose
          className={cn(
            "top-0 right-0 bottom-0 left-auto flex h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 border-l border-ds-border-subtle bg-ds-surface-overlay p-0 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[500px] [&>button]:hidden",
            "data-[state=open]:slide-in-from-right-6 data-[state=closed]:slide-out-to-right-6 data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:duration-200 data-[state=closed]:duration-150 motion-reduce:animate-none",
          )}
        >
          <div className="flex min-h-0 flex-1 flex-col">
            <DialogClose asChild>
              <button
                type="button"
                aria-label={copy.panel.close}
                className="absolute top-3 right-3 inline-flex size-9 items-center justify-center rounded-md text-ds-text-secondary hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring pointer-coarse:size-11"
              >
                <XIcon className="size-4" aria-hidden="true" />
              </button>
            </DialogClose>
            <header className="shrink-0 py-4 pl-4 pr-14 sm:pl-5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <DialogTitle className="font-mono text-lg font-semibold tabular-nums text-ds-text-primary">{mst}</DialogTitle>
                {detail && <DetailStateBadge detail={detail} />}
              </div>
              <DialogDescription className={detail?.company
                ? "mt-1 line-clamp-2 break-words text-sm font-medium text-ds-text-secondary"
                : "sr-only"} title={detail?.company}>
                {detail?.company || "Chi tiết MST"}
              </DialogDescription>
            </header>

            <Tabs value={activeView} onValueChange={onViewChange} activationMode="manual" className="min-h-0 flex-1 gap-0">
              {detail && !relatedRole && (
                <TabsList unstyled aria-label="Nội dung hồ sơ MST"
                  className="flex shrink-0 gap-1 border-b border-ds-border-subtle px-3 sm:px-5">
                  {views.map(({ value, label, icon }) => (
                    <TabsTrigger key={value} value={value} unstyled ref={value === "profile" ? profileTabRef : undefined}
                      className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-2 text-sm font-medium text-ds-text-secondary hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring data-[state=active]:border-ds-accent-strong data-[state=active]:text-ds-accent-strong pointer-coarse:min-h-11 sm:px-2.5">
                      {React.createElement(icon, { className: "hidden size-4 shrink-0 min-[380px]:block", "aria-hidden": true })}
                      {label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              )}
              <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
                {result.status === "loading" ? (
                  <p className="text-sm text-ds-text-secondary">{copy.loading}</p>
                ) : null}

                {result.status === "error" ? (
                  <div className="py-4" role="alert">
                    <p className="text-sm text-ds-text-primary">{copy.panel.error.text}</p>
                    <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => load()}>
                      {copy.panel.error.retry}
                    </Button>
                  </div>
                ) : null}

                {detail && relatedRole && (
                  <MstRoleProfileContent key={relatedRole.taxCode} profile={relatedRole} onBack={() => {
                    restoreProfileFocus.current = true;
                    setRelatedRole(null);
                  }} onRoleSaved={reloadAfterWrite} />
                )}
                {detail && (
                  <>
                    <TabsContent value="assignment" forceMount hidden={Boolean(relatedRole) || activeView !== "assignment"} className={viewFocus}>
                      {detail.state === "review" ? (
                        <div role="alert" className="mb-4 rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text">
                          <p>{copy.panel.serviceReview}</p>
                          <a
                            className="mt-1 inline-flex min-h-11 items-center font-medium underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring sm:min-h-8"
                            href={`?section=operations&tab=import&importTab=list&range=all&q=${encodeURIComponent(mst)}`}
                          >
                            {copy.panel.viewDeclarations}
                          </a>
                        </div>
                      ) : detail.state === "not_required" ? (
                        <p className="mb-3 text-sm text-ds-text-secondary">{copy.panel.serviceOnly}</p>
                      ) : null}
                      {hasPeriods || detail.state === "pending" ? (
                        <section aria-labelledby="mst-periods-heading">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 id="mst-periods-heading" className="text-sm font-semibold text-ds-text-primary">{copy.panel.sections.periods}</h3>
                            {canEdit && !serviceOnly ? (
                              <div className="flex flex-wrap items-center gap-2">
                                {detail.state === "pending" ? (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="pointer-coarse:min-h-11"
                                    onClick={() => onRequestAssign?.(mst, "assign")}
                                  >
                                    {copy.rowActions.assign}
                                  </Button>
                                ) : null}
                                {hasPeriods ? <Button
                                  type="button"
                                  size="sm"
                                  className="pointer-coarse:min-h-11"
                                  onClick={() => onRequestAssign?.(mst, "handover")}
                                >
                                  <ArrowLeftRight className="size-4" aria-hidden="true" />
                                  {copy.panel.actions.handover}
                                </Button> : null}
                              </div>
                            ) : null}
                          </div>
                          {hasPeriods || detail.gaps?.length ? <PeriodTimeline
                            periods={detail.periods}
                            gaps={detail.gaps}
                            today={serviceOnly || detail.state === "conflict" ? "" : today}
                            canEdit={canEdit && !serviceOnly}
                            onEditPeriod={(period) => setPeriodDialog({ type: "edit", period })}
                            onEndPeriod={(period) => setPeriodDialog({ type: "end", period })}
                            onDeletePeriod={handleDeletePeriod}
                          /> : <p className="mt-2 rounded-lg border border-ds-border-subtle bg-ds-surface-muted px-3 py-3 text-sm text-ds-text-secondary">
                            Chưa có giai đoạn phụ trách.
                          </p>}
                          {canEdit && hasPeriods && !serviceOnly ? (
                            <div className="mt-3">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={reapplyPreviewing}
                                onClick={handleRequestReapply}
                              >
                                {copy.panel.actions.reapply}
                              </Button>
                            </div>
                          ) : null}
                        </section>
                      ) : null}
                      {hasPeriods && (
                        <div className="mt-4 border-t border-ds-border-subtle pt-3 empty:hidden">
                          <MstOperatorSection mst={mst} canEdit={canEdit && !serviceOnly} />
                        </div>
                      )}
                      <AskAbout kind="mst" id={mst} />
                    </TabsContent>

                    <TabsContent value="profile" forceMount hidden={Boolean(relatedRole) || activeView !== "profile"} className={viewFocus}>
                      {!relatedRole && (showCommercialRole ? (
                        <MstRoleSection key={mst} mst={mst} company={detail.company} opensDeclarations={!serviceOnly}
                          showHqAgencies={false} collapseRoleHistory onOpenProfile={setRelatedRole} onRoleSaved={reloadAfterWrite}
                          legacyAssignment={agencyAssignment} />
                      ) : agencyAssignment)}
                    </TabsContent>

                    <TabsContent value="history" className={viewFocus}>
                      <section aria-labelledby="mst-history-heading">
                        <h3 id="mst-history-heading" className="text-sm font-semibold text-ds-text-primary">
                          {copy.panel.sections.history}
                        </h3>
                        {detail.history?.length ? <MstHistoryList entries={detail.history} />
                          : <p className="mt-2 text-sm text-ds-text-secondary">Chưa có thay đổi phân công.</p>}
                      </section>
                    </TabsContent>
                  </>
                )}
              </div>
            </Tabs>
          </div>
        </DialogContent>
      </Dialog>

      {periodDialog?.type === "edit" ? (
        <EditPeriodDialog
          open
          period={periodDialog.period}
          roster={roster}
          onClose={closePeriodDialog}
          onSaved={handleEditPeriodSaved}
          onReloadContext={reloadAfterWrite}
        />
      ) : null}
      {periodDialog?.type === "end" ? (
        <EndPeriodDialog
          open
          period={periodDialog.period}
          onClose={closePeriodDialog}
          onSaved={handleEndPeriodSaved}
          onReloadContext={reloadAfterWrite}
        />
      ) : null}
    </>
  );
}
