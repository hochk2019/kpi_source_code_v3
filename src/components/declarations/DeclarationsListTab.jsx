import React, { useMemo, useState } from "react";

import { computeKPI, loadRuleTimeline, loadRules, rulesForRow } from "@/lib/rules.js";
import { useDeclarationsPage } from "./useDeclarationsPage.js";
import { declRowView } from "./model/rowView.js";
import { toast } from "@/shared/toast";
import { PERIOD, TOOLS, fillCopy } from "./declarationsCopy.js";
import { exportDeclarations, formatViNumber } from "./exportDeclarations.js";
import DeclNumbersStrip from "./DeclNumbersStrip.jsx";
import DeclToolbar from "./DeclToolbar.jsx";
import DeclTable from "./DeclTable.jsx";
import DeclBulkBar from "./DeclBulkBar.jsx";
import DeclDetailPanel from "./DeclDetailPanel.jsx";
import SyncStatusLine from "./SyncStatusLine.jsx";

// Tab Danh sách tờ khai (design 7.1): dòng một = stepper tháng + dải số, dòng hai = thanh
// công cụ, rồi bảng. Một request /page cho cả trang qua useDeclarationsPage (C2); không bao
// giờ gọi legacy decl_rows_v1. Bảng phụ của máy chủ đồng bộ (C7) và panel chi tiết (C4)
// nối vào khung này ở các task sau — ở C3 click hàng chỉ ghi `decl` lên URL.

const pad2 = (n) => String(n).padStart(2, "0");

const thisMonthKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
};

const shiftMonthKey = (monthKey, delta) => {
  const [yyyy, mm] = monthKey.split("-").map(Number);
  const total = yyyy * 12 + (mm - 1) + delta;
  return `${Math.floor(total / 12)}-${pad2((total % 12) + 1)}`;
};

export default function DeclarationsListTab({
  access = null,
  refreshToken = 0,
  canOpenImport = false,
  onOpenImport = () => {},
}) {
  const { url, patchUrl, data, loading, error, reload, api } = useDeclarationsPage({ refreshToken });
  const [selection, setSelection] = useState(() => new Set());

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

  // Quy tắc KPI theo ngày của tờ khai — mẫu trang cũ: timeline tải một lần, fallback là
  // bộ quy tắc đang hiệu lực. computeKPI nhận row gốc của máy chủ, không phải view-model.
  const kpiContext = useMemo(
    () => ({
      timeline: loadRuleTimeline(),
      fallback: loadRules(),
      today: new Date().toISOString().slice(0, 10),
    }),
    [],
  );

  // Xuất Excel (C8): total lấy từ trang đang hiển thị — vượt 20.000 thì câu giới hạn
  // hiện ngay, không tốn một request nào (design 7.7). Điểm KPI tính đúng cách của bảng.
  const [exportProgress, setExportProgress] = useState(null);
  const handleExport = async () => {
    const total = data?.total ?? 0;
    const pointForRow = (row) => {
      try {
        return computeKPI(row, rulesForRow({ date: declRowView(row).date }, kpiContext));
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
          points = computeKPI(row, rules);
        } catch {
          points = 0;
        }
        return { ...view, points, raw: row };
      }),
    [data, kpiContext],
  );

  // Tháng đang xem: url.month rỗng nghĩa là tháng hiện tại (mặc định máy chủ).
  const thisMonth = thisMonthKey();
  const currentMonth = url.month || thisMonth;
  const [yyyy, mm] = currentMonth.split("-");
  const monthLabelText = `${Number(mm)}/${yyyy}`;
  const monthLabel = fillCopy(PERIOD.monthLabel, { m: Number(mm), yyyy });

  const activeFlags = useMemo(() => (url.flags ? url.flags.split(",").filter(Boolean) : []), [url.flags]);

  const filtersActive = Boolean(
    url.q || url.staff || url.team || url.type || url.kind || url.flags || url.deleted,
  );
  const emptyKind = !loading && !error && views.length === 0 ? (filtersActive ? "filtered" : "month") : null;

  const toggleFlag = (name) => {
    const next = activeFlags.includes(name)
      ? activeFlags.filter((flag) => flag !== name)
      : [...activeFlags, name];
    patchUrl({ flags: next.join(",") });
  };

  const onShiftMonth = (delta) => {
    patchUrl({ month: shiftMonthKey(currentMonth, delta) });
  };

  const onFilterChange = (key, value) => {
    patchUrl({ [key]: value });
  };

  const onClearFilters = () => {
    patchUrl({ q: "", staff: "", team: "", type: "", kind: "", flags: "", deleted: "" });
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
        monthLabel={monthLabel}
        canGoNext={currentMonth < thisMonth}
        onShiftMonth={onShiftMonth}
        strip={data?.strip ?? null}
        activeFlags={activeFlags}
        onToggleFlag={toggleFlag}
      />
      <SyncStatusLine
        api={api}
        canSync={access?.canSyncEcus === true}
        onFinished={reload}
      />
      <DeclToolbar
        query={url.q}
        onQueryChange={(value) => patchUrl({ q: value })}
        staff={url.staff}
        team={url.team}
        type={url.type}
        kind={url.kind}
        onFilterChange={onFilterChange}
        options={data?.options ?? null}
        urlParams={url}
        onApplyParams={patchUrl}
        onReload={reload}
        onExport={handleExport}
        exportProgress={exportProgress}
      />
      <DeclBulkBar
        keys={[...selection]}
        total={data?.total ?? 0}
        urlState={url}
        canEdit={access?.canEditRows === true}
        api={api}
        onSelectionChange={(nextKeys) => setSelection(new Set(nextKeys))}
        onDone={() => {
          setSelection(new Set());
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
        canSelect={access?.canEditRows === true}
        selection={selection}
        onToggleRow={onToggleRow}
        onToggleAll={onToggleAll}
        onOpenDecl={(view) => patchUrl({ decl: view.key })}
        emptyKind={emptyKind}
        monthLabelText={monthLabelText}
        onJumpPrevMonth={() => onShiftMonth(-1)}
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
