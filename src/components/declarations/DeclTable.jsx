import React from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button.tsx";
import { COLUMNS, BADGES, EMPTY, FOOTER, fillCopy } from "./declarationsCopy.js";
import DeclChannelBadge from "./DeclChannelBadge.jsx";
import DeclNumber from "./DeclNumber.jsx";
import OperatorStateBadge from "./operator/OperatorStateBadge.jsx";

// Bảng tờ khai (design 7.3), theo mẫu khung/header/hover của point-slips/SlipTable.jsx.
// Semantic table trong scroll container riêng (trang không bao giờ cuộn ngang — R10.2);
// cột ẩn theo width bằng class trên cả col lẫn th/td: Đại lý hiện từ xl(1280),
// Mục hàng/Giấy phép/C/O từ lg(1024), Công ty/Loại hình từ md(768); dưới md tên công ty
// nằm dưới số tờ khai. Sort: date/soTk/company/staff/items (R3.4), aria-sort trên th active.

const SORT_DEFAULTS = {
  date: "date_desc",
  soTk: "soTk_asc",
  company: "company_asc",
  staff: "staff_asc",
  items: "items_desc",
};

const nextSortKey = (current, col) => {
  if (current === `${col}_desc`) return `${col}_asc`;
  if (current === `${col}_asc`) return `${col}_desc`;
  return SORT_DEFAULTS[col];
};

const ariaSortOf = (sort, col) => {
  if (sort === `${col}_asc`) return "ascending";
  if (sort === `${col}_desc`) return "descending";
  return undefined;
};

const BADGE_STYLE = {
  reviewed: "bg-ds-success-soft text-ds-success-text",
  late: "bg-ds-info-soft text-ds-info",
  stale: "bg-ds-warning-soft text-ds-warning-text",
  duplicate: "bg-ds-destructive-surface text-ds-destructive-text",
  deleted: "bg-ds-surface-muted text-ds-text-muted",
};

// width: lớp hiển thị theo breakpoint — "" nghĩa là luôn hiện.
// colWidth: bề rộng cột trong table-fixed; cột không có colWidth (Công ty, Trạng thái)
// chia phần rộng còn lại — Công ty là cột cần đọc nhất nên được ưu tiên rộng.
const COLUMNS_DEF = [
  { key: "date", label: COLUMNS.date, sort: "date", width: "", colWidth: "w-24" },
  { key: "number", label: COLUMNS.number, sort: "soTk", width: "", colWidth: "w-28" },
  { key: "company", label: COLUMNS.company, sort: "company", width: "md" },
  { key: "type", label: COLUMNS.type, sort: null, width: "md", colWidth: "w-16" },
  { key: "channel", label: COLUMNS.channel, sort: null, width: "md", colWidth: "w-20" },
  { key: "items", label: COLUMNS.items, sort: "items", width: "lg", num: true, colWidth: "w-20" },
  { key: "license", label: COLUMNS.license, sort: null, width: "lg", num: true, colWidth: "w-20" },
  { key: "co", label: COLUMNS.co, sort: null, width: "lg", num: true, colWidth: "w-12" },
  { key: "staff", label: COLUMNS.staff, sort: "staff", width: "", colWidth: "w-36" },
  { key: "agency", label: COLUMNS.agency, sort: null, width: "xl", colWidth: "w-28" },
  { key: "points", label: COLUMNS.points, sort: null, width: "", num: true, colWidth: "w-16" },
  { key: "status", label: COLUMNS.status, sort: null, width: "", colWidth: "w-36" },
];

const hideCell = (width) =>
  width === "md"
    ? "hidden md:table-cell"
    : width === "lg"
      ? "hidden lg:table-cell"
      : width === "xl"
        ? "hidden xl:table-cell"
        : "";
const hideCol = (width) =>
  width === "md"
    ? "hidden md:table-column"
    : width === "lg"
      ? "hidden lg:table-column"
      : width === "xl"
        ? "hidden xl:table-column"
        : "";

const fmtInt = (n) => Number(n || 0).toLocaleString("vi-VN");
const fmtPoints = (n) =>
  Number(n || 0).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function SortableTh({ col, sort, onSortChange }) {
  const ariaSort = col.sort ? ariaSortOf(sort, col.sort) : undefined;
  return (
    <th
      aria-sort={ariaSort}
      className={cn(
        "px-2 py-2 font-medium",
        col.num && "text-right",
        hideCell(col.width),
      )}
    >
      {col.sort ? (
        <button
          type="button"
          onClick={() => onSortChange(nextSortKey(sort, col.sort))}
          className="inline-flex items-center gap-0.5 rounded-sm hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
        >
          {col.label}
          {ariaSort ? <span aria-hidden>{ariaSort === "ascending" ? "▴" : "▾"}</span> : null}
        </button>
      ) : (
        col.label
      )}
    </th>
  );
}

function SkeletonRows({ canSelect }) {
  return (
    <>
      {Array.from({ length: 10 }, (_, index) => (
        <tr key={`skeleton-${index}`} data-testid="decl-skeleton-row" className="h-10 border-b border-ds-border-subtle">
          <td colSpan={COLUMNS_DEF.length + (canSelect ? 1 : 0)} className="px-2 py-2">
            <div className="h-5 animate-pulse rounded bg-ds-surface-muted" />
          </td>
        </tr>
      ))}
    </>
  );
}

// emptyText/jumpLabel: kỳ không phải tháng (quý, năm, khoảng ngày, mọi thời gian) — câu theo nhãn kỳ;
// jumpLabel null thì không có nút lùi kỳ (khoảng ngày tự chọn, mọi thời gian).
function EmptyPanel({ kind, monthLabelText, emptyText, jumpLabel, canOpenImport, onJumpPrevMonth, onOpenImport, onClearFilters }) {
  const [m = "", yyyy = ""] = String(monthLabelText || "").split("/");
  return (
    <div className="flex flex-col items-center gap-3 rounded-md border border-ds-border-subtle bg-ds-surface-card px-4 py-10">
      <p className="text-sm text-ds-text-secondary">
        {kind === "month" ? emptyText || fillCopy(EMPTY.month, { m, yyyy }) : EMPTY.filtered}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {kind === "month" ? (
          <>
            {jumpLabel === null ? null : (
              <Button type="button" variant="secondary" size="sm" onClick={onJumpPrevMonth}>
                {jumpLabel || EMPTY.monthJump}
              </Button>
            )}
            {canOpenImport ? (
              <Button type="button" size="sm" onClick={onOpenImport}>
                {EMPTY.monthImport}
              </Button>
            ) : null}
          </>
        ) : (
          <Button type="button" variant="secondary" size="sm" onClick={onClearFilters}>
            {EMPTY.clearFilters}
          </Button>
        )}
      </div>
    </div>
  );
}

function DeclRow({ row, canSelect, selected, onToggleRow, onOpenDecl }) {
  return (
    <tr
      className="h-10 cursor-pointer border-b border-ds-border-subtle text-[13px] transition-colors duration-(--ds-duration-fast) hover:bg-ds-surface-muted/60 focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
      tabIndex={0}
      data-decl-key={row.key}
      onClick={() => onOpenDecl(row)}
      onKeyDown={(event) => {
        if (event.key === "Enter") onOpenDecl(row);
      }}
    >
      {canSelect ? (
        <td className="px-2 py-1.5" onClick={(event) => event.stopPropagation()}>
          <input
            type="checkbox"
            aria-label={`Chọn tờ ${row.number}`}
            checked={selected}
            onChange={() => onToggleRow(row)}
            className="h-4 w-4 accent-ds-accent"
          />
        </td>
      ) : null}
      <td className="px-2 py-1.5 whitespace-nowrap tabular-nums">{row.dateLabel}</td>
      <td className="px-2 py-1.5">
        <span className="font-medium tabular-nums text-ds-text-primary" title={row.numberFull || row.number}>
          <DeclNumber number={row.number} suffix={row.numberSuffix} />
        </span>
        <div data-testid="decl-narrow-company" className="truncate text-xs text-ds-text-muted md:hidden">
          {row.company}
        </div>
      </td>
      <td className={cn("px-2 py-1.5", hideCell("md"))}>
        <span className="block truncate text-ds-text-primary" title={row.company}>
          {row.company}
        </span>
        <span className="block text-xs tabular-nums text-ds-text-muted">{row.mst}</span>
      </td>
      <td className={cn("px-2 py-1.5 whitespace-nowrap", hideCell("md"))}>{row.typeCode || "—"}</td>
      <td className={cn("px-2 py-1.5 whitespace-nowrap", hideCell("md"))}>
        <DeclChannelBadge channel={row.channel ?? row.customs_channel} />
      </td>
      <td className={cn("px-2 py-1.5 text-right tabular-nums", hideCell("lg"))}>{fmtInt(row.itemCount)}</td>
      <td className={cn("px-2 py-1.5 text-right tabular-nums", hideCell("lg"))}>
        {row.licenseCount > 0 ? fmtInt(row.licenseCount) : "—"}
      </td>
      <td className={cn("px-2 py-1.5 text-right tabular-nums", hideCell("lg"))}>{row.coLabel}</td>
      <td className="px-2 py-1.5">
        {row.staff ? (
          <span className="block truncate text-ds-text-primary">{row.staff}</span>
        ) : (
          <span className="text-ds-text-muted">—</span>
        )}
        {row.team ? <span className="block text-xs text-ds-text-muted">{row.team}</span> : null}
      </td>
      <td className={cn("px-2 py-1.5", hideCell("xl"))}>
        <span className="block truncate" title={row.payerSuggestion ? "Gợi ý " + row.payerSuggestion : row.agency}>
          {row.agencyLabel}
        </span>
        {row.payerSuggestion && <span className="block truncate text-xs text-ds-warning-text">Gợi ý {row.payerSuggestion}</span>}
      </td>
      <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{fmtPoints(row.points)}</td>
      <td className="px-2 py-1.5">
        {row.pendingLicenseCodes?.length > 0 && (
          <span className="mr-1 inline-flex rounded-full bg-ds-warning-soft px-2 py-0.5 text-xs font-medium text-ds-warning-text"
            title={"Chờ xác nhận bên thuê cho mã " + row.pendingLicenseCodes.join(", ")}>
            KPI tạm tính
          </span>
        )}
        {(row.badges ?? []).map((badge) => (
          <span
            key={badge}
            className={cn(
              "mr-1 inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
              BADGE_STYLE[badge] ?? "bg-ds-surface-muted text-ds-text-secondary",
            )}
          >
            {BADGES[badge] ?? badge}
          </span>
        ))}
        <OperatorStateBadge row={row} />
      </td>
    </tr>
  );
}

export default function DeclTable({
  rows = [],
  loading = false,
  error = null,
  onReload = () => {},
  total = 0,
  page = 1,
  pageSize = 50,
  onPageChange = () => {},
  onPageSizeChange = () => {},
  sort = "date_desc",
  onSortChange = () => {},
  canSelect = false,
  selection = new Set(),
  onToggleRow = () => {},
  onToggleAll = () => {},
  onOpenDecl = () => {},
  emptyKind = null, // 'month' | 'filtered' | null
  monthLabelText = "",
  emptyText = "",
  jumpLabel = undefined,
  onJumpPrevMonth = () => {},
  canOpenImport = false,
  onOpenImport = () => {},
  onClearFilters = () => {},
}) {
  const skeleton = loading && rows.length === 0 && !error;
  const showEmpty = !loading && !error && rows.length === 0 && emptyKind;
  const pageCount = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const visibleKeys = rows.map((row) => row.key);
  const allVisibleSelected = visibleKeys.length > 0 && visibleKeys.every((key) => selection.has(key));

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-md border border-ds-border-subtle bg-ds-surface-card px-4 py-10">
        <p className="text-sm text-ds-text-secondary">{EMPTY.loadError}</p>
        <Button type="button" variant="secondary" size="sm" onClick={onReload}>
          {EMPTY.reload}
        </Button>
      </div>
    );
  }

  if (showEmpty) {
    return (
      <EmptyPanel
        kind={emptyKind}
        monthLabelText={monthLabelText}
        emptyText={emptyText}
        jumpLabel={jumpLabel}
        canOpenImport={canOpenImport}
        onJumpPrevMonth={onJumpPrevMonth}
        onOpenImport={onOpenImport}
        onClearFilters={onClearFilters}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2" data-testid="decl-table">
      <div data-testid="decl-table-scroll" className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
        <table className="w-full table-fixed border-collapse text-sm md:min-w-[840px] lg:min-w-[1050px] xl:min-w-[1160px]">
          <colgroup>
            {canSelect ? <col className="w-10" /> : null}
            {COLUMNS_DEF.map((col) => (
              <col key={col.key} className={cn(col.colWidth, hideCol(col.width)) || undefined} />
            ))}
          </colgroup>
          <thead className="bg-ds-surface-muted">
            <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-muted">
              {canSelect ? (
                <th className="px-2 py-2">
                  <input
                    type="checkbox"
                    aria-label="Chọn cả trang"
                    checked={allVisibleSelected}
                    onChange={() => onToggleAll(rows)}
                    className="h-4 w-4 accent-ds-accent"
                  />
                </th>
              ) : null}
              {COLUMNS_DEF.map((col) => (
                <SortableTh key={col.key} col={col} sort={sort} onSortChange={onSortChange} />
              ))}
            </tr>
          </thead>
          <tbody className={cn(loading && rows.length > 0 && "opacity-60")}>
            {skeleton ? (
              <SkeletonRows canSelect={canSelect} />
            ) : (
              rows.map((row) => (
                <DeclRow
                  key={row.key}
                  row={row}
                  canSelect={canSelect}
                  selected={selection.has(row.key)}
                  onToggleRow={onToggleRow}
                  onOpenDecl={onOpenDecl}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
      {!skeleton && rows.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ds-text-muted">
            {fillCopy(FOOTER.range, { a: fmtInt(from), b: fmtInt(to), total: fmtInt(total) })}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <select
              aria-label={fillCopy(FOOTER.perPage, { n: pageSize })}
              className="h-8 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary"
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
            >
              {[25, 50, 100, 200].map((n) => (
                <option key={n} value={n}>
                  {fillCopy(FOOTER.perPage, { n })}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1 text-sm">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={FOOTER.prevPage}
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
              >
                ‹
              </Button>
              <span className="tabular-nums text-ds-text-secondary">
                {fillCopy(FOOTER.pageOf, { p: page, pages: pageCount })}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={FOOTER.nextPage}
                disabled={page >= pageCount}
                onClick={() => onPageChange(page + 1)}
              >
                ›
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
