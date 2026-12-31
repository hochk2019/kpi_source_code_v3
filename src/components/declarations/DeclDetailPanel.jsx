import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AskAbout } from "../ai-assistant/AskAbout.jsx";
import { Pencil, Trash2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppDialog } from "@/hooks/useAppDialog";
import { toast } from "@/shared/toast";
import { createDeclarationsApi } from "./declarationsApi.js";
import { createTeamRosterApi } from "../team-roster/teamRosterApi.js";
import { rosterRefs } from "./model/rosterRefs.js";
import { amendmentSuffixOf } from "./model/rowView.js";
import DeclDetailOverview from "./DeclDetailOverview.jsx";
import DeclNumber from "./DeclNumber.jsx";
import DeclEditForm from "./DeclEditForm.jsx";
import DeclHistoryTab from "./DeclHistoryTab.jsx";
import DeclKpiTab from "./DeclKpiTab.jsx";
import OperatorBlock from "./operator/OperatorBlock.jsx";
import OperatorReviewDialog from "./operator/OperatorReviewDialog.jsx";
import { OPERATOR_COPY, fillOperatorCopy } from "./operator/operatorCopy.js";
import ConfirmDeleteDialog from "./dialogs/ConfirmDeleteDialog.jsx";
import AgencyEditDialog from "./dialogs/AgencyEditDialog.jsx";
import {
  BADGES,
  BULK,
  PANEL,
  RESULT,
  SAVE,
  deleteResultMessage,
  fillCopy,
  normalizeDeleteResult,
} from "./declarationsCopy.js";

const asText = (value) => (value === null || value === undefined || value === "" ? "" : String(value));
const panelTabs = [
  { key: "info", label: PANEL.tabInfo },
  { key: "kpi", label: PANEL.tabKpi },
  { key: "history", label: PANEL.tabHistory },
];

function checkSingleBulkResult(result) {
  const failure = result?.failed?.[0];
  if (failure) throw new Error(failure.message || "Không cập nhật được tờ khai");
  if (Number(result?.skippedReviewed) > 0) throw new Error("Tờ khai đã được rà soát");
}

const ddmmyyyy = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export default function DeclDetailPanel({
  declKey = null,
  dtab = "info",
  api = null,
  access = null,
  onClose = () => {},
  onDtabChange = () => {},
  onChanged = async () => {},
}) {
  const appDialog = useAppDialog();
  const apiRef = useRef(null);
  if (apiRef.current === null) apiRef.current = api ?? createDeclarationsApi();
  useEffect(() => {
    if (api) apiRef.current = api;
  }, [api]);

  const [detail, setDetail] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [reviewNotice, setReviewNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [operatorReviewOpen, setOperatorReviewOpen] = useState(false);
  const [agencyEditKey, setAgencyEditKey] = useState(null);
  const [refs, setRefs] = useState(null);
  const [editing, setEditing] = useState(false);
  const [draftDirty, setDraftDirty] = useState(false);
  const generationRef = useRef(0);
  const discardPromptRef = useRef(false);
  const editButtonRef = useRef(null);
  const bodyRef = useRef(null);
  const activeTab = panelTabs.some((tab) => tab.key === dtab) ? dtab : "info";

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [activeTab, editing, declKey]);

  const loadDetail = useCallback(async () => {
    if (!declKey) return;
    const generation = ++generationRef.current;
    try {
      const payload = await apiRef.current.getDetail(declKey);
      if (generation !== generationRef.current) return;
      setDetail(payload);
      setLoadError("");
    } catch (err) {
      if (generation !== generationRef.current) return;
      setLoadError(err?.message ?? String(err));
    }
  }, [declKey]);

  useEffect(() => {
    setDetail(null);
    setSaveError("");
    setReviewNotice("");
    setAgencyEditKey(null);
    setEditing(false);
    setDraftDirty(false);
    setRefs(null);
    loadDetail();
  }, [loadDetail]);

  const row = detail?.row ?? null;
  const canEdit = access?.canEditRows === true;
  // design 6.2: tờ chưa gán người — một POST /bulk của đợt 1 gán người truyền, rồi tải lại giữ bộ lọc.
  const assignOperator = useCallback(
    async (person) => {
      if (!declKey || !person) return;
      setBusy(true);
      try {
        checkSingleBulkResult(await apiRef.current.bulk([declKey], { nhan_vien: person }));
        toast.success(fillOperatorCopy(OPERATOR_COPY.block.assigned, { name: person }), { prefix: false });
        await loadDetail();
        await onChanged();
      } catch (error) {
        toast.error(error?.message || String(error || ""), { prefix: false });
      } finally {
        setBusy(false);
      }
    },
    [declKey, loadDetail, onChanged],
  );
  const deleted = Boolean(row?.deleted_at);
  const canModify = canEdit && !deleted;
  const canReview = access?.canReviewRows === true && !deleted;

  // Danh mục cho các ô chọn: nạp một lần khi form hiện lần đầu (design 7.4).
  useEffect(() => {
    if (!canModify || !editing || refs) return;
    let cancelled = false;
    const load = async () => {
      try {
        const rosterPayload = await createTeamRosterApi().getOverview();
        if (cancelled) return;
        setRefs(rosterRefs(rosterPayload));
      } catch {
        if (!cancelled) setRefs({ staffNames: [], teams: [] });
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [canModify, editing, refs]);

  const finishEditing = () => {
    setDraftDirty(false);
    setEditing(false);
    window.requestAnimationFrame(() => editButtonRef.current?.focus());
  };

  const canDiscard = async () => {
    if (!draftDirty) return true;
    if (discardPromptRef.current) return false;
    discardPromptRef.current = true;
    try {
      return await appDialog.confirm(
        "Các thay đổi trên tờ khai chưa được lưu.",
        { title: "Bỏ thay đổi trên tờ khai?", confirmLabel: "Bỏ thay đổi", cancelLabel: "Tiếp tục sửa" },
      );
    } finally {
      discardPromptRef.current = false;
    }
  };

  const requestClose = async () => {
    if (!busy && await canDiscard()) onClose();
  };

  const cancelEditing = async () => {
    if (!(await canDiscard())) return;
    setSaveError("");
    finishEditing();
  };

  // Một lệnh ghi của panel: toast chỉ sau khi máy chủ trả lời; sau đó tải lại detail và
  // báo danh sách tải lại. Panel KHÔNG đóng — form đồng bộ lại theo dữ liệu mới.
  const act = async (invoke, toastText) => {
    setBusy(true);
    setSaveError("");
    try {
      await invoke();
      toast.success(toastText, { prefix: false });
      await loadDetail();
      await onChanged();
    } catch (err) {
      setSaveError(err?.message ?? String(err));
      throw err;
    } finally {
      setBusy(false);
    }
  };

  // Lưu nhân viên/tổ qua POST /bulk một key; số giấy phép qua PATCH.
  const onSubmitForm = async (dirty) => {
    setBusy(true);
    setSaveError("");
    try {
      const textPatch = {};
      if ("nhan_vien" in dirty) textPatch.nhan_vien = dirty.nhan_vien;
      if ("team" in dirty) textPatch.team = dirty.team;
      if (Object.keys(textPatch).length > 0) {
        checkSingleBulkResult(await apiRef.current.bulk([declKey], textPatch));
      }
      if ("licenses" in dirty) {
        await apiRef.current.patchLicenses(declKey, { licenses: dirty.licenses });
      }
      toast.success(SAVE.done, { prefix: false });
      await loadDetail();
      await onChanged();
      finishEditing();
    } catch (err) {
      // 409 và mọi lỗi khác: giữ nguyên form, hiện câu Không lưu được kèm lý do máy chủ.
      setSaveError(err?.message ?? String(err));
    } finally {
      setBusy(false);
    }
  };

  const changeReview = async (undo) => {
    setBusy(true);
    setSaveError("");
    setReviewNotice("");
    try {
      const result = undo ? await apiRef.current.unreview([declKey]) : await apiRef.current.review([declKey]);
      const n = Number(result?.updated) || 0;
      if (n === 1) toast.success(fillCopy(undo ? RESULT.unreviewed : RESULT.reviewed, { n }), { prefix: false });
      else if (n > 1) setReviewNotice(`Đã cập nhật ${n} bản ghi trùng số và nhánh. Vui lòng kiểm tra lại danh sách.`);
      else setReviewNotice("Trạng thái rà soát không thay đổi. Vui lòng kiểm tra lại tờ khai.");
      await loadDetail();
      await onChanged();
    } catch (err) {
      setSaveError(err?.message ?? String(err));
    } finally {
      setBusy(false);
    }
  };

  const onReview = () => changeReview(false);
  const onUnreview = () => changeReview(true);

  const onDelete = async (reason) => {
    setBusy(true);
    setSaveError("");
    setReviewNotice("");
    try {
      const response = await apiRef.current.deleteRows([declKey], reason || undefined);
      const result = normalizeDeleteResult(response);
      const done = Number(result.done) || 0;
      const locked = Number(result.reviewLocked) || 0;
      if (done > 0) {
        toast.success(deleteResultMessage(response), { prefix: false });
        await loadDetail();
        await onChanged();
      } else if (locked > 0) {
        setReviewNotice(RESULT.deleteBlockedReviewed);
      } else {
        setReviewNotice("Không xoá được tờ khai. Vui lòng kiểm tra lại danh sách.");
      }
    } catch (err) {
      setSaveError(err?.message ?? String(err));
    } finally {
      setBusy(false);
    }
  };

  const onRestore = () =>
    act(() => apiRef.current.restoreRows([declKey]), RESULT.restored).catch(() => {});

  const badges = useMemo(() => {
    if (!row) return [];
    const list = [];
    if (row.reviewed) list.push({ key: "reviewed", text: BADGES.reviewed });
    if (row.late) list.push({ key: "late", text: BADGES.late });
    if (row.licenseReconcileState === "stale") list.push({ key: "stale", text: BADGES.stale });
    if (row.duplicate) list.push({ key: "duplicate", text: BADGES.duplicate });
    if (deleted) list.push({ key: "deleted", text: BADGES.deleted });
    return list;
  }, [row, deleted]);

  if (!declKey) return null;

  const monthParts = asText(row?.declared_at ?? row?.date).split("-");

  return (
    <>
      <Dialog open onOpenChange={(next) => { if (!next) void requestClose(); }}>
        <DialogContent
          className={cn(
            "top-0 right-0 bottom-0 left-auto flex h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 border-l border-ds-border-subtle bg-ds-surface-overlay p-0 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[480px]",
            "data-[state=open]:slide-in-from-right-6 data-[state=closed]:slide-out-to-right-6 data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:duration-200 data-[state=closed]:duration-150 motion-reduce:animate-none",
          )}
          aria-label={asText(row?.so_tk) || "Chi tiết tờ khai"}
          aria-describedby={undefined}
        >
          <header className="shrink-0 px-4 pb-2 pt-4 pr-14 sm:px-5 sm:pr-14">
            <DialogTitle className="font-mono text-lg font-semibold tabular-nums text-ds-text-primary">
              {asText(row?.so_tk) ? (
                <DeclNumber number={asText(row.so_tk)} suffix={amendmentSuffixOf(row.so_tk, row.so_tk_full)} />
              ) : "Chi tiết tờ khai"}
            </DialogTitle>
            {row?.company_name && (
              <p title={row.company_name} className="mt-1 line-clamp-2 break-words text-sm font-medium text-ds-text-primary">
                {row.company_name}
              </p>
            )}
            {row && (
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ds-text-secondary">
                {row.mst && <span>MST <span className="font-mono">{row.mst}</span></span>}
                {row.declared_at || row.date ? <span>Ngày khai <span className="tabular-nums">{ddmmyyyy(row.declared_at ?? row.date)}</span></span> : null}
                {draftDirty && activeTab !== "info" && <span className="text-ds-warning-text">Chỉnh sửa chưa lưu</span>}
              </div>
            )}
            {badges.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {badges.map((badge) => (
                  <span key={badge.key} className="rounded-full bg-ds-surface-muted px-2 py-0.5 text-xs font-medium text-ds-text-secondary">
                    {badge.text}
                  </span>
                ))}
              </div>
            )}
          </header>

          <Tabs value={activeTab} onValueChange={onDtabChange} activationMode="manual" className="min-h-0 flex-1 gap-0">
            <TabsList unstyled aria-label="Nội dung tờ khai" className="flex shrink-0 gap-1 border-b border-ds-border-subtle px-4 sm:px-5">
              {panelTabs.map((tab) => (
                <TabsTrigger
                  unstyled
                  key={tab.key}
                  value={tab.key}
                  className="min-h-9 border-b-2 border-transparent px-2.5 text-sm font-medium text-ds-text-secondary hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring data-[state=active]:border-ds-accent-strong data-[state=active]:text-ds-accent-strong pointer-coarse:min-h-11"
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5">
              {loadError && <p role="alert" className="mb-2 text-sm text-ds-destructive-text">{loadError}</p>}
              {!row && !loadError && <p role="status" className="text-sm text-ds-text-secondary">Đang tải tờ khai…</p>}

              {row && (
                <>
                  <TabsContent
                    value="info"
                    forceMount={editing || undefined}
                    hidden={activeTab !== "info"}
                    className="rounded-sm focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
                  >
                    <div className="grid gap-3.5">
                      {row.late && row.late_arrival_at && (
                        <p className="rounded-md bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text">
                          {fillCopy(SAVE.lateNote, { date: ddmmyyyy(row.late_arrival_at), m: Number(monthParts[1]), yyyy: monthParts[0] })}
                        </p>
                      )}
                      {reviewNotice && <p role="alert" className="text-sm text-ds-warning-text">{reviewNotice}</p>}
                      {saveError && !editing && (
                        <p role="alert" className="text-sm text-ds-destructive-text">{fillCopy(SAVE.error, { reason: saveError })}</p>
                      )}

                      {editing && canModify ? (
                        <DeclEditForm
                          row={row}
                          staffNames={refs?.staffNames ?? []}
                          teams={refs?.teams ?? []}
                          busy={busy}
                          error={saveError}
                          onDirtyChange={setDraftDirty}
                          onCancel={cancelEditing}
                          onSubmit={onSubmitForm}
                        />
                      ) : (
                        <>
                          <DeclDetailOverview row={row} busy={busy} onEditAgency={canModify ? () => setAgencyEditKey(declKey) : undefined} />
                          <OperatorBlock row={row} canEdit={canModify} onAssign={assignOperator}
                            onReview={canModify && row.operator ? () => setOperatorReviewOpen(true) : undefined} />
                        </>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="kpi" className="rounded-sm focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
                    <DeclKpiTab row={row} slips={detail?.slips ?? []} isGuest={detail?.eventsHidden === true}
                      canEditRules={access?.canEditKpiRules === true && !deleted} />
                  </TabsContent>

                  <TabsContent value="history" className="rounded-sm focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
                    <DeclHistoryTab events={detail?.events ?? []} eventsHidden={detail?.eventsHidden === true} />
                  </TabsContent>
                  {!deleted && !editing && <AskAbout kind="declaration" id={declKey} />}
                </>
              )}
            </div>

            {row && activeTab === "info" && !editing && (canEdit || canReview) && (
              <footer className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 border-t border-ds-border-subtle px-4 py-2.5 sm:px-5 [&_button]:pointer-coarse:min-h-11">
                {canModify && (
                  <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setDeleteOpen(true)}
                    className="mr-auto text-ds-destructive-text">
                    <Trash2 className="size-4" aria-hidden="true" />
                    {PANEL.deleteOne}
                  </Button>
                )}
                {canReview && (
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={row.reviewed ? onUnreview : onReview}>
                    {row.reviewed ? BULK.unreview : BULK.review}
                  </Button>
                )}
                {canModify && (
                  <Button ref={editButtonRef} type="button" size="sm" disabled={busy} onClick={() => {
                    setSaveError("");
                    setReviewNotice("");
                    setEditing(true);
                  }}>
                    <Pencil className="size-4" aria-hidden="true" />
                    Chỉnh sửa
                  </Button>
                )}
                {deleted && canEdit && (
                  <Button type="button" size="sm" disabled={busy} onClick={onRestore}>{RESULT.restore}</Button>
                )}
              </footer>
            )}
          </Tabs>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog open={deleteOpen} count={1} onClose={() => setDeleteOpen(false)} onSubmit={onDelete} />
      {canModify && declKey && agencyEditKey === declKey && (
        <AgencyEditDialog
          key={declKey}
          ids={[declKey]}
          mode="single"
          api={apiRef.current}
          onClose={() => setAgencyEditKey(null)}
          onApplied={async () => {
            toast.success("Đã lưu đại lý.", { prefix: false });
            await loadDetail();
            await onChanged();
          }}
        />
      )}
      {operatorReviewOpen && declKey ? <OperatorReviewDialog key={declKey} open focusKey={declKey}
        onClose={() => setOperatorReviewOpen(false)} onChanged={async () => { await loadDetail(); await onChanged(); }} /> : null}
    </>
  );
}
