import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AskAbout } from "../ai-assistant/AskAbout.jsx";
import { XIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/shared/toast";
import { createDeclarationsApi } from "./declarationsApi.js";
import { createTeamRosterApi } from "../team-roster/teamRosterApi.js";
import { catalogAgencyLabels, rosterRefs } from "./model/rosterRefs.js";
import { amendmentSuffixOf } from "./model/rowView.js";
import { createHqAgencyCatalogApi } from "@/lib/hqAgencyCatalogApi.js";
import DeclChannelBadge from "./DeclChannelBadge.jsx";
import DeclNumber from "./DeclNumber.jsx";
import DeclEditForm from "./DeclEditForm.jsx";
import DeclHistoryTab from "./DeclHistoryTab.jsx";
import DeclKpiTab from "./DeclKpiTab.jsx";
import OperatorBlock from "./operator/OperatorBlock.jsx";
import OperatorReviewDialog from "./operator/OperatorReviewDialog.jsx";
import { OPERATOR_COPY, fillOperatorCopy } from "./operator/operatorCopy.js";
import ConfirmDeleteDialog from "./dialogs/ConfirmDeleteDialog.jsx";
import {
  BADGES,
  BULK,
  COLUMNS,
  FILTERS,
  PANEL,
  RECONCILE,
  RESULT,
  SAVE,
  deleteResultMessage,
  fillCopy,
  normalizeDeleteResult,
} from "./declarationsCopy.js";

// Panel chi tiết tờ khai (design 7.4): drawer phải 480px theo mẫu SlipDetailPanel — Radix
// Dialog giữ focus trap và Escape. Mở theo tham số URL `decl`; tải GET /detail khi mở và
// sau mỗi lần ghi. Danh mục nhân viên/tổ/đại lý nạp LƯỜI khi form hiện lần đầu, không theo
// danh sách. Tab "Điểm KPI" do task C5 nối vào — ở C4 thanh tab có Thông tin và Lịch sử.

const asText = (value) => (value === null || value === undefined || value === "" ? "" : String(value));

const ddmmyyyy = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

function InfoRow({ label, children }) {
  return (
    <div className="flex gap-2 text-sm leading-6">
      <span className="w-24 shrink-0 text-ds-text-secondary">{label}</span>
      <span className="min-w-0 flex-1 text-ds-text-primary">{children}</span>
    </div>
  );
}

function LicenseChips({ row }) {
  const codes = Array.isArray(row.licenseCodes) ? row.licenseCodes : [];
  const excluded = Array.isArray(row.licenseExcludedCodes) ? row.licenseExcludedCodes : [];
  const count = Number(row.license_count) || 0;
  if (!count && !codes.length && !excluded.length) return <span>—</span>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span>{count || codes.length}</span>
      {codes.map((code) => (
        <span
          key={code}
          className="inline-flex rounded-full bg-ds-surface-muted px-2 py-0.5 text-xs font-medium text-ds-text-secondary"
        >
          {code}
        </span>
      ))}
      {excluded.map((code) => (
        <span
          key={code}
          title={PANEL.excludedTitle}
          className="inline-flex rounded-full bg-ds-surface-muted px-2 py-0.5 text-xs font-medium text-ds-text-muted line-through"
        >
          {code}
        </span>
      ))}
    </span>
  );
}

export default function DeclDetailPanel({
  declKey = null,
  dtab = "info",
  api = null,
  access = null,
  onClose = () => {},
  onDtabChange = () => {},
  onChanged = async () => {},
}) {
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
  const [refs, setRefs] = useState(null);
  const generationRef = useRef(0);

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
    setRefs(null);
    loadDetail();
  }, [loadDetail]);

  const row = detail?.row ?? null;
  const canEdit = access?.canEditRows === true;
  // design 6.2: tờ chưa gán người — một POST /bulk của đợt 1 gán người truyền, rồi tải lại giữ bộ lọc.
  const assignOperator = useCallback(
    async (person) => {
      if (!declKey || !person) return;
      try {
        await apiRef.current.bulk([declKey], { nhan_vien: person });
        toast.success(fillOperatorCopy(OPERATOR_COPY.block.assigned, { name: person }), { prefix: false });
        await onChanged();
      } catch (error) {
        toast.error(error?.message || String(error || ""), { prefix: false });
      }
    },
    [declKey, onChanged],
  );
  const deleted = Boolean(row?.deleted_at);
  const showForm = canEdit && !deleted;
  const canReview = access?.canReviewRows === true && !deleted;

  // Danh mục cho các ô chọn: nạp một lần khi form hiện lần đầu (design 7.4).
  useEffect(() => {
    if (!showForm || refs) return;
    let cancelled = false;
    const load = async () => {
      try {
        const [rosterPayload, agencyPayload] = await Promise.all([
          createTeamRosterApi().getOverview(),
          createHqAgencyCatalogApi().list(),
        ]);
        if (cancelled) return;
        const { staffNames, teams } = rosterRefs(rosterPayload);
        setRefs({ staffNames, teams, agencies: catalogAgencyLabels(agencyPayload) });
      } catch {
        if (!cancelled) setRefs({ staffNames: [], teams: [], agencies: [] });
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [showForm, refs]);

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

  // Lưu form: nhân viên/tổ/đại lý đi POST /bulk một key; số giấy phép đi PATCH (design 7.4).
  const onSubmitForm = async (dirty) => {
    setBusy(true);
    setSaveError("");
    try {
      const textPatch = {};
      if ("nhan_vien" in dirty) textPatch.nhan_vien = dirty.nhan_vien;
      if ("team" in dirty) textPatch.team = dirty.team;
      if ("agency" in dirty) textPatch.agency = dirty.agency;
      if (Object.keys(textPatch).length > 0) {
        await apiRef.current.bulk([declKey], textPatch);
      }
      if ("licenses" in dirty) {
        await apiRef.current.patchLicenses(declKey, { licenses: dirty.licenses });
      }
      toast.success(SAVE.done, { prefix: false });
      await loadDetail();
      await onChanged();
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

  const activeTab = ["info", "kpi", "history"].includes(dtab) ? dtab : "info";
  const monthParts = asText(row?.declared_at ?? row?.date).split("-");

  return (
    <>
      <Dialog open onOpenChange={(next) => (!next ? onClose() : null)}>
        <DialogContent
          hideClose
          className="fixed inset-y-0 right-0 left-auto flex h-full w-full max-w-[480px] translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none border-l border-ds-border-subtle bg-ds-surface-overlay p-5 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[480px]"
          aria-label={asText(row?.so_tk) || "Chi tiết tờ khai"}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <DialogTitle className="font-mono text-base font-semibold text-ds-text-primary">
                {asText(row?.so_tk) ? (
                  <DeclNumber number={asText(row.so_tk)} suffix={amendmentSuffixOf(row.so_tk, row.so_tk_full)} />
                ) : "…"}
              </DialogTitle>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-ds-text-secondary">
                <span>{ddmmyyyy(row?.declared_at ?? row?.date)}</span>
                {row?.company_name ? <span className="truncate">· {row.company_name}</span> : null}
                {badges.map((badge) => (
                  <span
                    key={badge.key}
                    className="inline-flex rounded-full bg-ds-surface-muted px-2 py-0.5 text-xs font-medium text-ds-text-secondary"
                  >
                    {badge.text}
                  </span>
                ))}
              </div>
            </div>
            <DialogClose asChild>
              <button
                type="button"
                aria-label="Đóng"
                className="rounded-md p-1 text-ds-text-secondary hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </DialogClose>
          </div>

          <div className="mt-3 flex gap-1 border-b border-ds-border-subtle">
            {[
              { key: "info", label: PANEL.tabInfo },
              { key: "kpi", label: PANEL.tabKpi },
              { key: "history", label: PANEL.tabHistory },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => onDtabChange(tab.key)}
                className={cn(
                  "px-3 py-1.5 text-sm font-medium",
                  activeTab === tab.key
                    ? "border-b-2 border-ds-accent-strong text-ds-accent-strong"
                    : "text-ds-text-secondary hover:text-ds-text-primary",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loadError ? (
            <p role="alert" className="mt-4 text-sm text-ds-destructive-text">
              {loadError}
            </p>
          ) : null}

          {!row && !loadError ? <p className="mt-4 text-sm text-ds-text-muted">…</p> : null}

          {row && !deleted ? <AskAbout kind="declaration" id={declKey} /> : null}
          {row && activeTab === "info" ? (
            <div className="mt-4 flex flex-col gap-1.5">
              <InfoRow label={COLUMNS.company}>{row.company_name || "—"}</InfoRow>
              <InfoRow label="MST">{row.mst || "—"}</InfoRow>
              <InfoRow label={COLUMNS.type}>
                {asText(row.customs_type_code)}
                {row.customs_type_code ? " · " : ""}
                {row.is_export ? FILTERS.kindExport : FILTERS.kindImport}
              </InfoRow>
              <InfoRow label={PANEL.channel}>
                <DeclChannelBadge channel={row.customs_channel} />
              </InfoRow>
              <InfoRow label={COLUMNS.items}>{Number(row.item_count) || 0}</InfoRow>
              <InfoRow label={COLUMNS.license}>
                <LicenseChips row={row} />
              </InfoRow>
              <InfoRow label={COLUMNS.co}>{Number(row.co_line_count) ? `${row.co_line_count} dòng` : "—"}</InfoRow>
              <InfoRow label={COLUMNS.staff}>
                {asText(row.nhan_vien ?? row.staff_name_snapshot) || FILTERS.unassigned}
                {asText(row.team ?? row.team_name_snapshot) ? ` · ${asText(row.team ?? row.team_name_snapshot)}` : ""}
              </InfoRow>
              <InfoRow label={COLUMNS.agency}>{row.payerState === "pending" ?
                "Chờ xác nhận" + (row.payerSuggestion ? " · Gợi ý " + row.payerSuggestion : "") :
                row.payerState === "direct" ? "Trực tiếp" : asText(row.agency ?? row.agency_text) || "—"}</InfoRow>
              {row.payerState === "pending" && canEdit && <p className="text-xs text-ds-text-secondary">
                {row.reviewed ? "Bỏ đánh dấu đã rà soát trước khi xác nhận bên thuê." : "Mở Công cụ → Xác nhận bên thuê trong danh sách tờ khai."}
              </p>}
              <InfoRow label="Đối chiếu">{RECONCILE[row.licenseReconcileState] ?? RECONCILE.current}</InfoRow>

              <OperatorBlock row={row} canEdit={canEdit} onAssign={assignOperator} />
              {canEdit && !deleted && row.operator ? (
                <Button type="button" size="sm" variant="outline" onClick={() => setOperatorReviewOpen(true)}>Xem xử lý lệch ECUS</Button>
              ) : null}

              {row.late && row.late_arrival_at ? (
                <p className="mt-2 rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text">
                  {fillCopy(SAVE.lateNote, {
                    date: ddmmyyyy(row.late_arrival_at),
                    m: Number(monthParts[1]),
                    yyyy: monthParts[0],
                  })}
                </p>
              ) : null}

              {reviewNotice ? <p role="alert" className="mt-2 text-sm text-ds-warning-text">{reviewNotice}</p> : null}
              {saveError ? (
                <p role="alert" className="mt-2 text-sm text-ds-destructive-text">
                  {fillCopy(SAVE.error, { reason: saveError })}
                </p>
              ) : null}

              {showForm || canReview ? (
                <>
                  {showForm ? (
                    <DeclEditForm
                      row={row}
                      staffNames={refs?.staffNames ?? []}
                      teams={refs?.teams ?? []}
                      agencies={refs?.agencies ?? []}
                      busy={busy}
                      onSubmit={onSubmitForm}
                    />
                  ) : null}
                  <div className="mt-3 flex gap-2">
                    {canReview ? (
                      <Button type="button" variant="outline" disabled={busy} onClick={row.reviewed ? onUnreview : onReview}>
                        {row.reviewed ? BULK.unreview : BULK.review}
                      </Button>
                    ) : null}
                    {showForm ? (
                      <Button type="button" variant="destructive" disabled={busy} onClick={() => setDeleteOpen(true)}>
                        {PANEL.deleteOne}
                      </Button>
                    ) : null}
                  </div>
                </>
              ) : null}

              {deleted && canEdit ? (
                <div className="mt-3 flex gap-2">
                  <Button type="button" variant="outline" disabled={busy} onClick={onRestore}>
                    {RESULT.restore}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {row && activeTab === "kpi" ? (
            <div className="mt-4">
              <DeclKpiTab row={row} slips={detail?.slips ?? []} isGuest={detail?.eventsHidden === true} />
            </div>
          ) : null}

          {row && activeTab === "history" ? (
            <div className="mt-4">
              <DeclHistoryTab events={detail?.events ?? []} eventsHidden={detail?.eventsHidden === true} />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog open={deleteOpen} count={1} onClose={() => setDeleteOpen(false)} onSubmit={onDelete} />
      {operatorReviewOpen && declKey ? <OperatorReviewDialog key={declKey} open focusKey={declKey}
        onClose={() => setOperatorReviewOpen(false)} onChanged={async () => { await loadDetail(); await onChanged(); }} /> : null}
    </>
  );
}
