import React, { useCallback, useMemo, useState } from "react";

import { refreshSharedKeys } from "@/lib/storageClient.js";
import { KPI_ADJUSTMENTS_KEY } from "@/lib/kpiAdjustments.js";
import { loadXlsx } from "@/lib/loadXlsx.js";
import { toast } from "@/shared/toast";
import { usePointSlipsPage } from "./usePointSlipsPage.js";
import SlipNumbersStrip from "./SlipNumbersStrip.jsx";
import SlipToolbar from "./SlipToolbar.jsx";
import SlipTable from "./SlipTable.jsx";
import SlipDetailPanel from "./SlipDetailPanel.jsx";
import SlipFormPanel from "./SlipFormPanel.jsx";
import RejectDialog from "./dialogs/RejectDialog.jsx";
import SlipCatalogDrawer from "./dialogs/SlipCatalogDrawer.jsx";
import AutoApproveDialog from "./dialogs/AutoApproveDialog.jsx";
import GradeTeamDialog from "./dialogs/GradeTeamDialog.jsx";
import ImportSlipsDialog from "./dialogs/ImportSlipsDialog.jsx";
import { buildExportRows } from "./model/excel.js";
import { filterSlips, monthNumbers, nearestEarlierMonth, shiftMonth, monthLabel } from "./model/slipView.js";
import { EXCEL, STRIP, TABLE as tableCopy, TOOLBAR, fillCopy } from "./pointSlipsCopy.js";

// Vỏ trang Điểm cộng trừ (design 5.2–5.8): dòng chỉ-đọc của khách, dải số, dòng duyệt tự động,
// thanh công cụ, bảng. Form, công cụ mức điểm/duyệt tự động/xuất/nhập Excel và chấm cả tổ đã nối.
// Shell truyền currentUser/onNavigate nhưng trang đọc viewer từ GET /page nên bỏ qua props.

const REPORT_HREF = "?tab=reports&view=adjustments";

// Copy 6.2 yêu cầu dd/mm/yyyy hh:mm cho mốc bật duyệt tự động.
const formatAutoApproveAt = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mi = String(date.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${date.getFullYear()} ${hh}:${mi}`;
};

export default function PointSlipsPage({ currentUser = null, onNavigate = null } = {}) {
  void onNavigate;
  // cng-c4cq: du lieu trang phu thuoc viewer (quyen, phieu cua minh) — doi tai khoan phai tai lai,
  // khong de ket che do khach sau dang nhap.
  const { url, patchUrl, data, loading, error, reload, api } = usePointSlipsPage(currentUser?.username ?? "");
  const [bulkRejectRows, setBulkRejectRows] = useState(null);
  const [editingSlip, setEditingSlip] = useState(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [autoApproveOpen, setAutoApproveOpen] = useState(false);
  const [gradeOpen, setGradeOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  // Write helper duy nhất của trang (design mục 5): chờ API xong mới tải lại + báo các màn khác.
  // Lỗi ném nguyên trạng ra cho panel/hộp thoại hiện trong role="alert" — không optimistic.
  const writeCommand = async (invoke) => {
    const result = await invoke();
    reload();
    void refreshSharedKeys([KPI_ADJUSTMENTS_KEY]);
    window.dispatchEvent(new Event("kpi:point-slips-changed"));
    return result;
  };

  const approveSlip = (slip) =>
    writeCommand(() => api.changeStatus(slip.id, { status: "approved", expectedVersion: slip.version }));
  const rejectSlip = (slip, reason) =>
    writeCommand(() => api.changeStatus(slip.id, { status: "rejected", reason, expectedVersion: slip.version }));
  const deleteSlip = (slip) => writeCommand(() => api.remove(slip.id, slip.version));
  const saveSlip = (intent, slipBeingEdited = null) =>
    writeCommand(() =>
      slipBeingEdited
        ? api.update(slipBeingEdited.id, intent, slipBeingEdited.version)
        : api.create(intent),
    );
  const saveSettingsPatch = (patch) => writeCommand(() => api.saveSettings(patch));
  const saveGradeBatch = (body) => writeCommand(() => api.saveGrades(body));
  const commitImportRows = (rows) => writeCommand(() => api.commitImport(rows));

  const openCreateForm = useCallback(() => {
    setEditingSlip(null);
    patchUrl({ new: true, slip: "" });
  }, [patchUrl]);
  const closeForm = () => {
    setEditingSlip(null);
    patchUrl({ new: false, ref: "" });
  };
  const startEditSlip = (slip) => {
    setEditingSlip(slip);
    patchUrl({ slip: "", new: false });
  };
  const finishFormSaved = ({ month: savedMonth }) => {
    setEditingSlip(null);
    const patch = { new: false, ref: "" };
    if (savedMonth && savedMonth !== month) patch.month = savedMonth;
    patchUrl(patch);
  };

  // Hàng loạt (design 5.5): gọi changeStatus lần lượt từng phiếu; một phiếu lỗi không chặn phiếu sau;
  // xong thì tải lại một lần và toast đủ hoặc toast một phần theo copy 6.2.
  const bulkChangeStatus = async (rows, status, reason) => {
    let done = 0;
    let firstError = null;
    for (const row of rows) {
      try {
        // Tuần tự đúng thiết kế (design 5.5): lỗi của một phiếu không chặn phiếu sau.
        await api.changeStatus(row.id, { status, reason, expectedVersion: row.version });
        done += 1;
      } catch (err) {
        if (!firstError) firstError = err;
      }
    }
    reload();
    void refreshSharedKeys([KPI_ADJUSTMENTS_KEY]);
    window.dispatchEvent(new Event("kpi:point-slips-changed"));
    const templates =
      status === "approved"
        ? { full: TOOLBAR.toastApproved, partial: TOOLBAR.toastApprovePartial }
        : { full: TOOLBAR.toastRejected, partial: TOOLBAR.toastRejectPartial };
    if (!firstError) {
      toast.success(fillCopy(templates.full, { n: done }), { prefix: false });
    } else {
      toast.error(fillCopy(templates.partial, { n: done, m: rows.length - done, error: firstError?.message ?? "" }), { prefix: false });
    }
  };

  const viewer = useMemo(
    () => data?.viewer ?? { kind: "", username: "", staffName: "" },
    [data],
  );
  const isGuest = viewer.kind === "guest";
  const isApprover = viewer.kind === "approver";
  const canWrite = isApprover || viewer.kind === "submitter";
  const noLinkedMember = viewer.kind === "submitter" && !viewer.staffName;

  const month = data?.month ?? url.month;
  const items = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
  // Panel đọc từ items GỐC (không qua bộ lọc) để link sâu từ chuông/báo cáo vẫn mở được (design 5.5).
  const openSlip = useMemo(() => items.find((row) => row.id === url.slip) ?? null, [items, url.slip]);
  const rows = useMemo(() => filterSlips(items, url, viewer, data?.types ?? []), [items, url, viewer, data?.types]);
  const numbers = useMemo(() => (data ? monthNumbers(items) : null), [data, items]);
  const isCurrentMonth = Boolean(data?.today && month && month >= String(data.today).slice(0, 7));

  // Xuất đúng các dòng đang lọc (design 5.7): một sheet, tên file theo tháng trang.
  const exportExcel = async () => {
    const XLSX = await loadXlsx();
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(buildExportRows(rows, data?.types ?? [])), "Phiếu điểm");
    XLSX.writeFile(book, `phieu-diem-${month}.xlsx`);
    toast.success(fillCopy(EXCEL.toastExported, { n: rows.length, monthLabel: monthLabel(month) }), { prefix: false });
  };

  const emptyMonthState = useMemo(() => {
    if (!data || items.length > 0 || error) return null;
    const jumpMonth = nearestEarlierMonth(data.monthCounts ?? {}, month);
    return {
      text: fillCopy(tableCopy.emptyMonth, { monthLabel: monthLabel(month) }),
      onAddSlip: canWrite && !noLinkedMember ? openCreateForm : null,
      jump: jumpMonth
        ? {
            label: fillCopy(tableCopy.emptyMonthJump, {
              monthLabel: monthLabel(jumpMonth),
              n: data.monthCounts[jumpMonth],
            }),
            onJump: () => patchUrl({ month: jumpMonth }),
          }
        : null,
    };
  }, [data, items.length, error, month, patchUrl, canWrite, noLinkedMember, openCreateForm]);

  const clearFilters = () => patchUrl({ q: "", status: "", team: "", group: "", staff: "", mine: true });

  const autoApprove = data?.autoApprove ?? { enabled: false };
  const autoApproveLine =
    autoApprove.enabled && !isGuest
      ? fillCopy(STRIP.autoApproveLine, {
          actor: autoApprove.updatedBy ?? "",
          at: autoApprove.updatedAt ? formatAutoApproveAt(autoApprove.updatedAt) : "",
        })
      : null;

  return (
    <div className="flex flex-col gap-4" data-testid="point-slips-page">
      {isGuest ? <p className="text-sm text-ds-text-secondary">{STRIP.guestReadOnly}</p> : null}
      <SlipNumbersStrip
        month={month}
        isCurrentMonth={isCurrentMonth}
        onShiftMonth={(delta) => patchUrl({ month: shiftMonth(month, delta) })}
        numbers={numbers}
        pendingActive={url.status === "pending"}
        onTogglePending={() => patchUrl({ status: url.status === "pending" ? "" : "pending" })}
        reportHref={REPORT_HREF}
      />
      {autoApproveLine ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2">
          <span className="text-sm text-ds-warning-text">{autoApproveLine}</span>
          {isApprover ? (
            <button
              type="button"
              onClick={() => setAutoApproveOpen(true)}
              className="ml-auto text-sm font-medium text-ds-warning-text underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              {STRIP.autoApproveOff}
            </button>
          ) : null}
        </div>
      ) : null}
      <SlipToolbar
        query={url.q}
        onQueryChange={(value) => patchUrl({ q: value })}
        status={url.status}
        onStatusChange={(value) => patchUrl({ status: value })}
        team={url.team}
        onTeamChange={(value) => patchUrl({ team: value })}
        group={url.group}
        onGroupChange={(value) => patchUrl({ group: value })}
        teams={data?.teams ?? []}
        types={data?.types ?? []}
        staff={url.staff}
        onClearStaff={() => patchUrl({ staff: "" })}
        showMine={viewer.kind === "submitter" && Boolean(viewer.staffName)}
        mine={url.mine}
        onMineChange={(value) => patchUrl({ mine: value })}
        canWrite={canWrite}
        isApprover={isApprover}
        noLinkedMember={noLinkedMember}
        autoApproveEnabled={Boolean(autoApprove.enabled)}
        onImportExcel={() => setImportOpen(true)}
        onExportExcel={() => {
          void exportExcel();
        }}
        onOpenRates={() => setCatalogOpen(true)}
        onToggleAutoApprove={() => setAutoApproveOpen(true)}
        onGradeTeam={() => setGradeOpen(true)}
        onAddSlip={openCreateForm}
      />
      <SlipTable
        rows={rows}
        monthCount={items.length}
        types={data?.types ?? []}
        isApprover={isApprover}
        loading={loading && !data}
        error={data ? null : error}
        onReload={reload}
        emptyMonth={emptyMonthState}
        filteredEmpty={rows.length === 0 && items.length > 0}
        onClearFilters={clearFilters}
        onOpenSlip={(row) => patchUrl({ slip: row.id })}
        onBulkApprove={(rows) => void bulkChangeStatus(rows, "approved")}
        onBulkReject={(rows) => setBulkRejectRows(rows)}
      />
      <SlipDetailPanel
        slip={openSlip}
        types={data?.types ?? []}
        viewer={viewer}
        onClose={() => patchUrl({ slip: "" })}
        onStaffFilter={(name) => patchUrl({ staff: name, slip: "" })}
        onApprove={approveSlip}
        onReject={rejectSlip}
        onDelete={deleteSlip}
        onEdit={startEditSlip}
        onReload={reload}
      />
      {editingSlip || (url.new && canWrite && !noLinkedMember) ? (
        <SlipFormPanel
          key={editingSlip ? `edit-${editingSlip.id}` : `new-${url.ref}-${url.staff}`}
          slip={editingSlip}
          initialRef={url.ref}
          initialStaff={url.staff}
          pageMonth={month}
          today={data?.today}
          items={items}
          people={data?.people ?? []}
          roster={data?.roster ?? null}
          types={data?.types ?? []}
          viewer={viewer}
          autoApprove={autoApprove}
          onLookup={api.lookupDeclarations}
          onSubmit={saveSlip}
          onClose={closeForm}
          onSaved={finishFormSaved}
        />
      ) : null}
      <SlipCatalogDrawer
        open={catalogOpen}
        api={api}
        onClose={() => setCatalogOpen(false)}
        onSaved={() => {
          reload();
          void refreshSharedKeys([KPI_ADJUSTMENTS_KEY]);
          window.dispatchEvent(new Event("kpi:point-slips-changed"));
        }}
      />
      <AutoApproveDialog
        open={autoApproveOpen}
        enabled={Boolean(autoApprove.enabled)}
        onClose={() => setAutoApproveOpen(false)}
        onSubmit={async (enabled) => saveSettingsPatch({ autoApprove: { enabled } })}
      />
      <ImportSlipsDialog
        open={importOpen}
        types={data?.types ?? []}
        viewer={viewer}
        autoApprove={autoApprove}
        onClose={() => setImportOpen(false)}
        onPreview={api.previewImport}
        onCommit={commitImportRows}
      />
      <GradeTeamDialog
        open={gradeOpen}
        month={month}
        teams={data?.teams ?? []}
        people={data?.people ?? []}
        items={items}
        types={data?.types ?? []}
        initialTeam={url.team}
        onClose={() => setGradeOpen(false)}
        onSubmit={saveGradeBatch}
        onSaved={(team) => patchUrl({ group: "attitude", team })}
      />
      <RejectDialog
        open={Boolean(bulkRejectRows)}
        count={bulkRejectRows?.length ?? 0}
        onClose={() => setBulkRejectRows(null)}
        onSubmit={async (reason) => {
          await bulkChangeStatus(bulkRejectRows ?? [], "rejected", reason);
          setBulkRejectRows(null);
        }}
      />
    </div>
  );
}
