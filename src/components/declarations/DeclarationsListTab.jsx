import React, { useMemo, useState } from "react";

import { computeKPI, rulesForRow } from "@/lib/rules.js";
import { useTeamTimeline } from "@/lib/useTeamTimeline.js";
import { resolveTeamMember } from "../../../packages/domain/src/teamTimeline.js";
import { useDeclarationsPage } from "./useDeclarationsPage.js";
import { useKpiRuleContext } from "./useKpiRuleContext.js";
import { declRowView } from "./model/rowView.js";
import { toast } from "@/shared/toast";
import { EMPTY, PERIOD, SEARCH, TOOLS, fillCopy } from "./declarationsCopy.js";
import { exportDeclarations, formatViNumber } from "./exportDeclarations.js";
import { canShiftNext, describePeriod, shiftPeriod } from "./model/period.js";
import DeclNumbersStrip from "./DeclNumbersStrip.jsx";
import DeclPeriodPicker from "./DeclPeriodPicker.jsx";
import DeclToolbar from "./DeclToolbar.jsx";
import DeclTable from "./DeclTable.jsx";
import DeclBulkBar from "./DeclBulkBar.jsx";
import DeclDetailPanel from "./DeclDetailPanel.jsx";
import OperatorReviewDialog from "./operator/OperatorReviewDialog.jsx";
import PayerDialog from "./PayerDialog.jsx";

// Tab Danh sách tờ khai (design 7.1): dòng một = bộ chọn kỳ + dải số, dòng hai = thanh
// công cụ, rồi bảng. Một request /page cho cả trang qua useDeclarationsPage (C2); không bao
// giờ gọi legacy decl_rows_v1. Bảng phụ của máy chủ đồng bộ (C7) và panel chi tiết (C4)
// nối vào khung này ở các task sau — ở C3 click hàng chỉ ghi `decl` lên URL.

const pad2 = (n) => String(n).padStart(2, "0");

const thisMonthKey = (now) => `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;

// Nhãn mũi tên và nút "Xem … trước" của trạng thái rỗng theo đơn vị kỳ.
const SHIFT_LABELS = {
  month: { prev: PERIOD.prevMonth, next: PERIOD.nextMonth, jump: EMPTY.monthJump },
  quarter: { prev: PERIOD.prevQuarter, next: PERIOD.nextQuarter, jump: EMPTY.quarterJump },
  year: { prev: PERIOD.prevYear, next: PERIOD.nextYear, jump: EMPTY.yearJump },
};

export default function DeclarationsListTab({
  access = null,
  refreshToken = 0,
  canOpenImport = false,
  onOpenImport = () => {},
  signedIn = true, // khách xem công khai: false — ẩn bộ lọc đã lưu (cần đăng nhập)
}) {
  const { url, patchUrl, data, loading, error, reload, api } = useDeclarationsPage({ refreshToken });
  // Giữ lựa chọn qua các trang cùng bộ lọc, bỏ cả kết quả "chọn tất cả" trả về muộn của bộ lọc cũ.
  const scope = JSON.stringify([
    url.range, url.month, url.from, url.to, url.q, url.staff, url.team, url.type, url.hq, url.kind, url.flags, url.deleted,
  ]);
  const [selected, setSelected] = useState(() => ({ scope, keys: new Set() }));
  if (selected.scope !== scope) setSelected({ scope, keys: new Set() });
  const selection = selected.keys;
  const setSelection = (change) => setSelected((previous) => {
    if (previous.scope !== scope) return previous;
    return { scope, keys: typeof change === "function" ? change(previous.keys) : change };
  });

  // Đóng panel chi tiết: xóa decl khỏi URL rồi trả focus về đúng hàng (design 7.4).
  const closePanel = () => {
    const key = url.decl;
    patchUrl({ decl: "" });
    if (key) {
      window.requestAnimationFrame(() => {
        const rowElement = document.querySelector(`[data-decl-key="${window.CSS?.escape ? CSS.escape(key) : key}"]`);
        if (rowElement) rowElement.focus();
      });
    }
  };

  // Quy tắc KPI theo ngày của tờ khai; fallback là bộ quy tắc đang hiệu lực. Đọc lại khi bộ quy
  // tắc trong cache đổi (useKpiRuleContext). computeKPI nhận row gốc của máy chủ, không phải view-model.
  const kpiContext = useKpiRuleContext();

  // Timeline tổ đội (design 4.3): tờ khai do quản lý làm đúng ngày quản lý chỉ đếm số tờ — điểm 0.
  const teamTimeline = useTeamTimeline();

  // Xuất Excel (C8): total lấy từ trang đang hiển thị — vượt 20.000 thì câu giới hạn
  // hiện ngay, không tốn một request nào (design 7.7). Điểm KPI tính đúng cách của bảng.
  const [exportProgress, setExportProgress] = useState(null);
  const [operatorReviewOpen, setOperatorReviewOpen] = useState(false);
  // Giữ yêu cầu mở qua lượt kiểm tra phiên. Hộp thoại chỉ được dựng sau khi có đủ quyền ở dưới.
  const [payerOpen, setPayerOpen] = useState(() => new URLSearchParams(window.location.search).get("payers") === "1");
  const closePayers = () => {
    setPayerOpen(false);
    const target = new URL(window.location.href);
    if (!target.searchParams.has("payers")) return;
    target.searchParams.delete("payers");
    target.searchParams.delete("payerNo");
    target.searchParams.delete("payerMst");
    window.history.replaceState(window.history.state, "", target);
  };
  const handleExport = async () => {
    if (loading || error) {
      toast.error(TOOLS.exportWhileLoading, { prefix: false });
      return;
    }
    const total = data?.total ?? 0;
    const pointForRow = (row) => {
      try {
        const view = declRowView(row);
        if (resolveTeamMember(teamTimeline, view.staff, view.date).countOnly === true) return 0;
        return computeKPI(row, rulesForRow({ date: view.date }, kpiContext));
      } catch {
        return 0;
      }
    };
    try {
      const count = await exportDeclarations({
        fetchPage: (params) => api.getPage(params),
        query: url,
        total,
        pointForRow,
        onProgress: (text) => setExportProgress(text),
      });
      toast.success(fillCopy(TOOLS.exportDone, { total: formatViNumber(count) }), { prefix: false });
    } catch (exportError) {
      toast.error(exportError?.message || String(exportError), { prefix: false });
    } finally {
      setExportProgress(null);
    }
  };

  const views = useMemo(
    () =>
      (data?.rows ?? []).map((row) => {
        const view = declRowView(row);
        const rules = rulesForRow({ date: view.date }, kpiContext);
        let points = 0;
        try {
          points = resolveTeamMember(teamTimeline, view.staff, view.date).countOnly === true ? 0 : computeKPI(row, rules);
        } catch {
          points = 0;
        }
        return { ...view, points, raw: row };
      }),
    [data, kpiContext, teamTimeline],
  );

  // Kỳ đang xem (model/period.js): tháng (url.month rỗng = tháng hiện tại, mặc định máy chủ),
  // quý/năm/khoảng ngày (range=custom) hoặc mọi thời gian (range=all).
  const today = new Date();
  const period = describePeriod(url, today);
  const shiftLabels = SHIFT_LABELS[period.unit] ?? null;
  const currentMonth = url.month || thisMonthKey(today);
  const [yyyy, mm] = currentMonth.split("-");
  const monthLabelText = `${Number(mm)}/${yyyy}`;
  const emptyPeriodText = period.unit === "month" ? "" : fillCopy(EMPTY.period, { label: period.label });

  const activeFlags = useMemo(() => (url.flags ? url.flags.split(",").filter(Boolean) : []), [url.flags]);

  const filtersActive = Boolean(
    url.q || url.staff || url.team || url.type || url.hq || url.kind || url.flags || url.deleted,
  );
  const canReview = access?.canReviewRows === true && url.deleted !== "1";
  const emptyKind = !loading && !error && views.length === 0 ? (filtersActive ? "filtered" : "month") : null;

  const toggleFlag = (name) => {
    const next = activeFlags.includes(name)
      ? activeFlags.filter((flag) => flag !== name)
      : [...activeFlags, name];
    patchUrl({ flags: next.join(",") });
  };

  const onShiftPeriod = (delta) => {
    const patch = shiftPeriod(url, delta, today);
    if (patch) patchUrl(patch);
  };

  const onFilterChange = (key, value) => {
    patchUrl({ [key]: value });
  };

  const onClearFilters = () => {
    patchUrl({ q: "", staff: "", team: "", type: "", hq: "", kind: "", flags: "", deleted: "" });
  };

  const onToggleRow = (view) => {
    setSelection((previous) => {
      const next = new Set(previous);
      if (next.has(view.key)) next.delete(view.key);
      else next.add(view.key);
      return next;
    });
  };

  const onToggleAll = (visibleRows) => {
    setSelection((previous) => {
      const next = new Set(previous);
      const allSelected = visibleRows.length > 0 && visibleRows.every((view) => next.has(view.key));
      for (const view of visibleRows) {
        if (allSelected) next.delete(view.key);
        else next.add(view.key);
      }
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-2 pt-1" data-testid="declarations-list-tab">
      <DeclNumbersStrip
        picker={<DeclPeriodPicker url={url} label={period.label} today={today} onApply={patchUrl} />}
        canShift={shiftLabels !== null}
        prevLabel={shiftLabels?.prev ?? ""}
        nextLabel={shiftLabels?.next ?? ""}
        canGoNext={canShiftNext(url, today)}
        onShift={onShiftPeriod}
        strip={data?.strip ?? null}
        activeFlags={activeFlags}
        onToggleFlag={toggleFlag}
      />
      <DeclToolbar
        query={url.q}
        onQueryChange={(value) => patchUrl({ q: value })}
        staff={url.staff}
        team={url.team}
        type={url.type}
        hq={url.hq}
        kind={url.kind}
        onFilterChange={onFilterChange}
        options={data?.options ?? null}
        urlParams={url}
        onApplyParams={patchUrl}
        onReload={reload}
        onExport={handleExport}
        exportProgress={exportProgress}
        listLoading={loading}
        listError={Boolean(error)}
        canSavePresets={signedIn}
        onOpenOperatorReview={signedIn && access?.canEditRows ? () => setOperatorReviewOpen(true) : undefined}
        onOpenPayers={signedIn && access?.canEditRows ? () => setPayerOpen(true) : undefined}
      />
      {operatorReviewOpen ? <OperatorReviewDialog open onClose={() => setOperatorReviewOpen(false)} onChanged={reload} /> : null}
      {payerOpen && signedIn && access?.canEditRows && <PayerDialog onClose={closePayers} onChanged={reload} />}
      {data?.period?.ignored ? (
        // Tìm từ 6 chữ số: máy chủ bỏ qua kỳ (design 3.2) — nói rõ để nhãn kỳ không gây hiểu lầm.
        <p className="text-xs text-ds-text-muted" aria-live="polite">
          {SEARCH.allDates}
        </p>
      ) : null}
      <DeclBulkBar
        key={scope}
        keys={[...selection]}
        total={data?.total ?? 0}
        urlState={url}
        canEdit={access?.canEditRows === true}
        canReview={canReview}
        api={api}
        rows={views}
        onSelectionChange={(nextKeys) => setSelection(new Set(nextKeys))}
        onDone={({ keepSelection } = {}) => {
          if (!keepSelection) setSelection(new Set());
          reload();
        }}
      />
      <DeclTable
        rows={views}
        loading={loading}
        error={error}
        onReload={reload}
        total={data?.total ?? 0}
        page={data?.page ?? 1}
        pageSize={data?.pageSize ?? 50}
        onPageChange={(nextPage) => patchUrl({ page: nextPage })}
        onPageSizeChange={(size) => patchUrl({ size, page: 1 })}
        sort={url.sort || "date_desc"}
        onSortChange={(sort) => patchUrl({ sort })}
        canSelect={access?.canEditRows === true || canReview}
        selection={selection}
        onToggleRow={onToggleRow}
        onToggleAll={onToggleAll}
        onOpenDecl={(view) => patchUrl({ decl: view.key })}
        emptyKind={emptyKind}
        monthLabelText={monthLabelText}
        emptyText={emptyPeriodText}
        jumpLabel={shiftLabels ? shiftLabels.jump : null}
        onJumpPrevMonth={() => onShiftPeriod(-1)}
        canOpenImport={canOpenImport}
        onOpenImport={onOpenImport}
        onClearFilters={onClearFilters}
      />
      {url.decl ? (
        <DeclDetailPanel
          declKey={url.decl}
          dtab={url.dtab}
          api={api}
          access={access}
          onClose={closePanel}
          onDtabChange={(tab) => patchUrl({ dtab: tab })}
          onChanged={reload}
        />
      ) : null}
    </div>
  );
}
