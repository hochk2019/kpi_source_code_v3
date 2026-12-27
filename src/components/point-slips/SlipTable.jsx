import React, { useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import usePagination from "@/hooks/usePagination.js";
import PageSizeControl from "@/components/mst-assignment/table/PageSizeControl.jsx";
import { Button } from "@/components/ui/button.tsx";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { formatPoints, resolveSlipFullLabel } from "./model/slipView.js";
import { TABLE as copy, TOOLBAR as toolbarCopy, NAMES, fillCopy } from "./pointSlipsCopy.js";

// Bảng phiếu của tháng (design 5.4): table-fixed với colgroup, dòng 38px, cả dòng bấm được,
// ô đầu là button thật tên người. Checkbox chỉ ở dòng can.decide và chỉ approver có cột.
// Phân trang usePagination 25 mặc định + PageSizeControl.
// R10.2 (trang không bao giờ cuộn ngang): "Người tạo" ẩn dưới lg, "Tờ khai, công ty" ẩn dưới md —
// cả <col> lẫn ô th/td đều hidden để cột biến khỏi lưới table-fixed; dưới lg cột nhân viên/loại
// phiếu co giãn thay vì khóa 190/230px. Từ lg trở lên bề rộng đúng nguyên bản design 5.4.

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

function gradeLabelOf(row, types) {
  const type = (types ?? []).find((entry) => entry.optionKey === row.optionKey);
  const grade = type?.grades?.find((entry) => entry.value === row.grade);
  return grade?.label ? grade.label.toLowerCase() : "";
}

function DeclarationCell({ row, types }) {
  const refs = Array.isArray(row.references) ? row.references : [];
  if (refs.length > 0) {
    return (
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <span className="font-mono text-xs text-ds-text-primary">{refs[0]}</span>
        {refs.length > 1 ? (
          <span className="text-xs text-ds-text-muted">{fillCopy(copy.moreDeclarations, { n: refs.length - 1 })}</span>
        ) : null}
        {row.companyName ? <span className="truncate text-xs text-ds-text-muted">{row.companyName}</span> : null}
      </span>
    );
  }
  if (row.kind === "grade") {
    const label = gradeLabelOf(row, types);
    return (
      <span className="min-w-0 truncate text-ds-text-secondary">
        {label ? fillCopy(copy.gradeLevel, { gradeLabel: label }) : ""}
        {label && row.note ? " — " : ""}
        {row.note ?? ""}
      </span>
    );
  }
  if (row.note) return <span className="min-w-0 truncate text-ds-text-secondary">{row.note}</span>;
  return <span className="text-ds-text-muted">{copy.noDeclaration}</span>;
}

export default function SlipTable({
  rows = [],
  monthCount = 0,
  types = [],
  isApprover = false,
  loading = false,
  error = null,
  onReload = () => {},
  emptyMonth = null, // { monthLabelText, jump: { label, onJump } | null, onAddSlip }
  filteredEmpty = false,
  onClearFilters = () => {},
  onOpenSlip = () => {},
  onBulkApprove = () => {},
  onBulkReject = () => {},
}) {
  const [selected, setSelected] = useState(() => new Set());
  const pagination = usePagination(rows, { initialPageSize: 25 });
  const pageRows = pagination.currentPageItems;

  const toggleRow = (row) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(row.id)) next.delete(row.id);
      else next.add(row.id);
      return next;
    });
  };
  const clearSelection = () => setSelected(new Set());
  const selectableVisible = pageRows.filter((row) => row.can?.decide);
  const selectedRows = rows.filter((row) => selected.has(row.id) && row.can?.decide);
  const allVisibleSelected = selectableVisible.length > 0 && selectableVisible.every((row) => selected.has(row.id));
  const toggleAllVisible = () => {
    setSelected((current) => {
      const next = new Set(current);
      if (allVisibleSelected) selectableVisible.forEach((row) => next.delete(row.id));
      else selectableVisible.forEach((row) => next.add(row.id));
      return next;
    });
  };

  const skeleton = loading && rows.length === 0 && !error;

  const footerText = useMemo(() => {
    if (!rows.length) return "";
    if (rows.length === monthCount) return fillCopy(copy.footerCount, { n: rows.length });
    return fillCopy(copy.footerCountOf, { n: rows.length, m: monthCount });
  }, [rows.length, monthCount]);

  return (
    <div className="flex flex-col gap-2" data-testid="slip-table">
      {selectedRows.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-ds-border-subtle bg-ds-surface-card px-3 py-2">
          <span className="text-sm font-medium text-ds-text-primary">
            {fillCopy(toolbarCopy.bulkSelected, { n: selectedRows.length })}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={clearSelection}>
              {toolbarCopy.bulkClear}
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => { onBulkReject(selectedRows); clearSelection(); }}>
              {fillCopy(toolbarCopy.bulkReject, { n: selectedRows.length })}
            </Button>
            <Button type="button" size="sm" onClick={() => { onBulkApprove(selectedRows); clearSelection(); }}>
              {fillCopy(toolbarCopy.bulkApprove, { n: selectedRows.length })}
            </Button>
          </div>
        </div>
      ) : null}
      {error ? (
        <div className="flex flex-col items-center gap-3 rounded-md border border-ds-border-subtle bg-ds-surface-card px-4 py-10">
          <p className="text-sm text-ds-text-secondary">{error?.message ?? String(error)}</p>
          <Button type="button" variant="secondary" size="sm" onClick={onReload}>
            {copy.reload}
          </Button>
        </div>
      ) : emptyMonth ? (
        <div className="flex flex-col items-center gap-3 rounded-md border border-ds-border-subtle bg-ds-surface-card px-4 py-10">
          <p className="text-sm text-ds-text-secondary">{emptyMonth.text}</p>
          <div className="flex flex-wrap items-center gap-2">
            {emptyMonth.onAddSlip ? (
              <Button type="button" size="sm" onClick={emptyMonth.onAddSlip}>
                {copy.emptyMonthAdd}
              </Button>
            ) : null}
            {emptyMonth.jump ? (
              <Button type="button" variant="secondary" size="sm" onClick={emptyMonth.jump.onJump}>
                {emptyMonth.jump.label}
              </Button>
            ) : null}
          </div>
        </div>
      ) : filteredEmpty && !loading ? (
        <div className="flex flex-col items-center gap-3 rounded-md border border-ds-border-subtle bg-ds-surface-card px-4 py-10">
          <p className="text-sm text-ds-text-secondary">{copy.emptyFiltered}</p>
          <Button type="button" variant="secondary" size="sm" onClick={onClearFilters}>
            {copy.clearFilters}
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
          <table className="w-full table-fixed border-collapse text-sm">
          <colgroup>
            {isApprover ? <col className="w-10" /> : null}
            <col className="lg:w-[190px]" />
            <col className="lg:w-[230px]" />
            <col className="hidden md:table-column" />
            <col className="w-16 lg:w-[90px]" />
            <col className="w-24 lg:w-[110px]" />
            <col className="hidden lg:table-column lg:w-[170px]" />
          </colgroup>
          <thead className="bg-ds-surface-muted">
            <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-muted">
              {isApprover ? (
                <th className="px-2 py-2">
                  <input
                    type="checkbox"
                    aria-label={copy.selectAllAria}
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    className="h-4 w-4 accent-ds-accent"
                  />
                </th>
              ) : null}
              <th className="px-2 py-2 font-medium">{copy.colStaff}</th>
              <th className="px-2 py-2 font-medium">{copy.colType}</th>
              <th className="hidden px-2 py-2 font-medium md:table-cell">{copy.colDeclaration}</th>
              <th className="px-2 py-2 text-right font-medium">{copy.colPoints}</th>
              <th className="px-2 py-2 font-medium">{copy.colStatus}</th>
              <th className="hidden px-2 py-2 font-medium lg:table-cell">{copy.colCreator}</th>
            </tr>
          </thead>
          <tbody>
            {skeleton
              ? Array.from({ length: 6 }, (_, index) => (
                  <tr key={`skeleton-${index}`} className="border-b border-ds-border-subtle">
                    <td colSpan={isApprover ? 7 : 6} className="px-2 py-2">
                      <div className="h-5 animate-pulse rounded bg-ds-surface-muted" />
                    </td>
                  </tr>
                ))
              : pageRows.map((row) => (
                  <tr
                    key={row.id}
                    className="h-[38px] cursor-pointer border-b border-ds-border-subtle text-[13px] transition-colors duration-(--ds-duration-fast) hover:bg-ds-surface-muted/60"
                    onClick={() => onOpenSlip(row)}
                  >
                    {isApprover ? (
                      <td className="px-2 py-1.5" onClick={(event) => event.stopPropagation()}>
                        {row.can?.decide ? (
                          <input
                            type="checkbox"
                            aria-label={fillCopy(copy.selectRowAria, { name: row.staffName })}
                            checked={selected.has(row.id)}
                            onChange={() => toggleRow(row)}
                            className="h-4 w-4 accent-ds-accent"
                          />
                        ) : null}
                      </td>
                    ) : null}
                    <td className="px-2 py-1.5">
                      <button
                        type="button"
                        className="block max-w-full truncate text-left font-medium text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenSlip(row);
                        }}
                      >
                        {row.staffName}
                      </button>
                      <div className="truncate text-xs text-ds-text-muted">{row.teamName}</div>
                    </td>
                    <td className="px-2 py-1.5">
                      <span className="block truncate text-ds-text-primary" title={resolveSlipFullLabel(row, types)}>
                        {resolveSlipFullLabel(row, types)}
                      </span>
                    </td>
                    <td className="hidden px-2 py-1.5 md:table-cell">
                      <DeclarationCell row={row} types={types} />
                      {row.customerId && (
                        <div className="truncate text-xs text-ds-text-secondary" title={[row.customerName, row.customerTaxCode].filter(Boolean).join(" · ")}>
                          Bên thuê · {row.customerName}
                        </div>
                      )}
                      {row.beneficiaryTaxCode && (
                        <div className="truncate text-xs text-ds-text-secondary" title={[row.beneficiaryName, row.beneficiaryTaxCode].filter(Boolean).join(" · ")}>
                          Doanh nghiệp được phục vụ · {row.beneficiaryName || row.beneficiaryTaxCode}
                        </div>
                      )}
                    </td>
                    <td
                      className={cn(
                        "px-2 py-1.5 text-right tabular-nums font-semibold",
                        Number(row.totalPoints) < 0 ? "text-ds-destructive-text" : "text-ds-text-primary",
                      )}
                    >
                      {formatPoints(row.totalPoints)}
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                          STATUS_STYLE[row.status] ?? "bg-ds-surface-muted text-ds-text-secondary",
                        )}
                      >
                        {STATUS_TEXT[row.status] ?? row.status}
                      </span>
                    </td>
                    <td className="hidden px-2 py-1.5 text-xs text-ds-text-secondary lg:table-cell">
                      {row.createdBy}
                      {row.createdAt ? `, ${formatDisplayDate(String(row.createdAt).slice(0, 10))}` : ""}
                    </td>
                  </tr>
                ))}
          </tbody>
          </table>
        </div>
      )}
      {!error && !emptyMonth && rows.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ds-text-muted">{footerText}</span>
          <div className="ml-auto flex items-center gap-2">
            {pagination.pageCount > 1 ? (
              <div className="flex items-center gap-1 text-sm">
                <Button type="button" variant="ghost" size="sm" disabled={pagination.page <= 1} onClick={pagination.previousPage}>
                  ‹
                </Button>
                <span className="tabular-nums text-ds-text-secondary">
                  {pagination.page}/{pagination.pageCount}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pagination.page >= pagination.pageCount}
                  onClick={pagination.nextPage}
                >
                  ›
                </Button>
              </div>
            ) : null}
            <PageSizeControl
              value={pagination.pageSize}
              onChange={pagination.setPageSize}
              selectId="point-slips-page-size"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
