import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import useMstOverview from "./useMstOverview.js";
import MstNumbersStrip from "./MstNumbersStrip.jsx";
import MstToolbar from "./MstToolbar.jsx";
import MstTable from "./MstTable.jsx";
import MstDetailPanel from "./MstDetailPanel.jsx";
import { filterItems } from "./model/periodDisplay.js";
import { readMstPeriodsUrlState, writeMstPeriodsUrlState } from "./model/urlState.js";
import { MST_PERIODS_COPY, fillCopyTemplate } from "./mstPeriodsCopy.js";

const copy = MST_PERIODS_COPY;

const DEFAULT_PAGE_SIZE = 25;

// Tab Gán MST (design 6.1/6.5): strip số liệu, notice quét MST, toolbar, bảng, footer phân trang.
// D3 thêm panel chi tiết read-only mở theo param `mst`; mọi control ghi vẫn disabled tới D4/D5/D6.
// Trạng thái lọc/panel sống trong URL (design 6.3); lọc và phân trang chạy trên trình duyệt qua filterItems của D1.

const collectPeriods = (item) => [item?.current, item?.latest].filter(Boolean);

const buildOptions = (items, pick) => {
  const values = new Set();
  for (const item of items) {
    for (const period of collectPeriods(item)) {
      for (const value of pick(period)) {
        if (value) values.add(value);
      }
    }
  }
  return [...values].sort((a, b) => a.localeCompare(b, "vi"));
};

export default function MstPeriodsTab({ currentUser, canEdit = true }) {
  void currentUser;
  // Bản thân object error không cần hiện: câu lỗi cố định của copy đã nói đủ việc và cách xử lý.
  const { status, data, reload } = useMstOverview();

  const [urlState, setUrlState] = useState(() => readMstPeriodsUrlState(window.location.search));
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const rowRefs = useRef(new Map());

  useEffect(() => {
    const onPopState = () => setUrlState(readMstPeriodsUrlState(window.location.search));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const applyPatch = useCallback((patch) => {
    setUrlState(writeMstPeriodsUrlState(patch));
  }, []);

  const items = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
  const today = data?.today ?? "";

  const filters = useMemo(
    () => ({
      q: urlState.q,
      state: urlState.state,
      staff: urlState.staff,
      team: urlState.team,
      origin: urlState.origin,
      changed: urlState.changed,
    }),
    [urlState],
  );

  const filteredItems = useMemo(() => filterItems(items, filters, today), [items, filters, today]);

  const staffOptions = useMemo(
    () => buildOptions(items, (period) => [period.person_import, period.person_export]),
    [items],
  );
  const teamOptions = useMemo(() => buildOptions(items, (period) => [period.team]), [items]);

  const pageCount = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const currentPage = Math.min(Math.max(1, urlState.page), pageCount);
  const pageRows = useMemo(
    () => filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredItems, currentPage, pageSize],
  );

  const handleSelectState = useCallback(
    (state) => applyPatch({ state, page: 1 }),
    [applyPatch],
  );
  const handleQueryChange = useCallback(
    (q) => applyPatch({ q, page: 1 }),
    [applyPatch],
  );
  const handleFilterChange = useCallback(
    (patch) => applyPatch({ ...patch, page: 1 }),
    [applyPatch],
  );
  const handlePageChange = useCallback(
    (page) => applyPatch({ page }),
    [applyPatch],
  );
  const handlePageSizeChange = useCallback(
    (size) => {
      setPageSize(size);
      applyPatch({ page: 1 });
    },
    [applyPatch],
  );
  const handleOpenMst = useCallback(
    (mst) => applyPatch({ mst }),
    [applyPatch],
  );
  const registerMstRow = useCallback((mst, node) => {
    if (node) rowRefs.current.set(mst, node);
    else rowRefs.current.delete(mst);
  }, []);

  const handleClosePanel = useCallback(() => {
    const closedMst = urlState.mst;
    applyPatch({ mst: "" });
    if (!closedMst) return;
    // Đợi panel unmount khỏi cây rồi trả focus về đúng hàng; Radix đang giữ focus trong dialog.
    window.setTimeout(() => {
      rowRefs.current.get(closedMst)?.focus();
    }, 0);
  }, [applyPatch, urlState.mst]);
  const handleClearFilters = useCallback(
    () => applyPatch({ q: "", state: "", staff: "", team: "", origin: "", changed: "", page: 1 }),
    [applyPatch],
  );

  const unknownTaxCodes = Number(data?.unknownTaxCodes) || 0;

  // Khung lọc (strip/toolbar) render ngay từ render đầu để tham số URL áp dụng tức thì (R7.5);
  // vùng nội dung đổi theo trạng thái tải: đang tải / lỗi / rỗng / bảng.
  let content = null;
  if (status === "loading" && !data) {
    content = <div className="py-10 text-sm text-ds-text-secondary">{copy.loading}</div>;
  } else if (status === "error" && !data) {
    content = (
      <div className="py-10">
        <p className="text-sm text-ds-text-primary">{copy.error.text}</p>
        <Button type="button" variant="outline" className="mt-3" onClick={() => reload()}>
          {copy.error.retry}
        </Button>
      </div>
    );
  } else if (items.length === 0) {
    content = (
      <div className="rounded-md border border-ds-border-subtle bg-ds-surface-card px-4 py-10 text-center">
        <p className="text-sm text-ds-text-primary">{copy.empty.title}</p>
        {canEdit ? (
          // TODO(D4/D6): mở dialog Thêm MST — hành động đến ở task sau, D2 chỉ read-only.
          <Button type="button" disabled className="mt-3">
            {copy.empty.action}
          </Button>
        ) : null}
      </div>
    );
  } else if (filteredItems.length === 0) {
    content = (
      <div className="rounded-md border border-ds-border-subtle bg-ds-surface-card px-4 py-10 text-center">
        <p className="text-sm text-ds-text-primary">{copy.empty.filteredTitle}</p>
        <Button type="button" variant="outline" className="mt-3" onClick={handleClearFilters}>
          {copy.empty.filteredAction}
        </Button>
      </div>
    );
  } else {
    content = (
      <>
        <MstTable rows={pageRows} onOpenMst={handleOpenMst} registerRow={registerMstRow} />
        <div className="flex flex-wrap items-center gap-3 pt-2.5 text-sm text-ds-text-secondary">
          <span className="tabular-nums">{fillCopyTemplate(copy.footer.total, { n: filteredItems.length })}</span>
          <span className="ml-auto tabular-nums">{fillCopyTemplate(copy.footer.perPage, { n: pageSize })}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() => handlePageChange(currentPage - 1)}
          >
            {copy.footer.prev}
          </Button>
          <span className="tabular-nums">
            {fillCopyTemplate(copy.footer.pageOf, { page: currentPage, pages: pageCount })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage >= pageCount}
            onClick={() => handlePageChange(currentPage + 1)}
          >
            {copy.footer.next}
          </Button>
        </div>
      </>
    );
  }

  return (
    <div data-testid="mst-periods-tab">
      {data ? (
        <MstNumbersStrip
          counts={data?.counts}
          unassignedDeclarations={data?.unassignedDeclarations}
          activeState={urlState.state}
          onSelectState={handleSelectState}
        />
      ) : null}

      {unknownTaxCodes > 0 ? (
        <div className="mt-1 flex items-center gap-3 rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-1 text-sm text-ds-warning-text">
          <span>{fillCopyTemplate(copy.notice.unknownTaxCodes, { n: unknownTaxCodes })}</span>
          {/* TODO(D6): nút quét chưa có hành động ở D2 — POST /discover đến ở task D6. */}
          <button
            type="button"
            disabled
            className="ml-auto rounded-md border border-current px-2.5 py-1 text-sm font-medium opacity-60"
          >
            {copy.notice.scan}
          </button>
        </div>
      ) : null}

      <MstToolbar
        query={urlState.q}
        onQueryChange={handleQueryChange}
        filters={filters}
        onFilterChange={handleFilterChange}
        staffOptions={staffOptions}
        teamOptions={teamOptions}
        pageSize={pageSize}
        onPageSizeChange={handlePageSizeChange}
      />

      {content}

      {urlState.mst ? (
        <MstDetailPanel
          mst={urlState.mst}
          open
          canEdit={canEdit}
          onClose={handleClosePanel}
        />
      ) : null}
    </div>
  );
}
