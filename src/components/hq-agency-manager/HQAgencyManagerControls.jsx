import React from "react";

import { FilterSelect } from "@/components/designSystem/primitives.jsx";
import { STATUS_FILTER_OPTIONS, formatHistoryTimestamp } from "@/components/hq-agency-manager/hqAgencyManagerModel.js";

export default function HQAgencyManagerControls({
  agencyFilter,
  agencySelectOptions,
  canEdit,
  dirty,
  fileRef,
  filteredCount,
  hasRows,
  historyOverview,
  isReadOnly,
  loadError,
  onAddRow,
  onAgencyFilterChange,
  onFilePick,
  onImport,
  onNextPage,
  onPrevPage,
  onRefreshHistory,
  onReload,
  onResetFilters,
  onSave,
  onSearchChange,
  onStatusFilterChange,
  safePage,
  search,
  selectedFile,
  statusFilter,
  totalPages,
}) {
  return (
    <div className="hq-agency-controls mb-6 group/hq-header relative">
      <div className="relative overflow-hidden rounded-2xl border border-ds-border-subtle bg-ds-surface-card p-5 shadow-sm transition-colors hover:border-ds-border-strong hover:bg-ds-surface-muted">
        <div className="pointer-events-none absolute inset-0" />

        <div className="relative z-10 flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="flex flex-col gap-1.5 max-w-2xl">
            <h2 className="text-xl font-bold tracking-tight text-ds-text-primary flex items-center gap-2">
              Danh sách Đại lý Hải quan
              {dirty && <span className="flex h-2 w-2 rounded-full bg-ds-warning animate-pulse" title="Có thay đổi chưa lưu" />}
            </h2>
            <p className="text-sm leading-relaxed text-ds-text-muted">
              Gán Đại lý tự động cho các tờ khai import. Hỗ trợ nhập liệu nhiều đại lý bằng dấu phẩy (,).
            </p>

            {/* Quick Stats / History Snippet */}
            {historyOverview.total > 0 && (
              <div className="mt-2 flex items-center gap-3 text-[0.8rem] text-ds-text-muted">
                <span className="flex items-center gap-1.5 rounded-full bg-ds-surface-muted px-2.5 py-0.5 border border-ds-border-subtle">
                  <span className="font-semibold text-ds-text-primary">{historyOverview.total}</span> bản ghi
                </span>
                <span className="flex items-center gap-1.5 rounded-full bg-ds-surface-muted px-2.5 py-0.5 border border-ds-border-subtle">
                  <span className="font-semibold text-ds-text-primary">+{historyOverview.last24h}</span> / 24h
                </span>
                {historyOverview.lastTimestamp && (
                  <span className="hidden sm:inline-block">
                    Update: <span className="font-medium text-ds-text-primary">{formatHistoryTimestamp(historyOverview.lastTimestamp)}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={onRefreshHistory}
                  className="hover:text-primary hover:underline transition-colors ml-1"
                >
                  Làm mới
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="file"
              className="hidden"
              data-testid="hq-file-input"
              ref={fileRef}
              accept=".xls,.xlsx"
              onChange={onFilePick}
              disabled={isReadOnly}
            />

            {canEdit && (
              <div className="flex items-center gap-2 bg-ds-surface-card border border-ds-border-subtle rounded-xl p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="px-3 py-1.5 text-sm font-medium text-ds-text-primary hover:text-ds-text-primary hover:bg-ds-surface-muted rounded-lg transition-colors"
                  title={selectedFile ? `Đã chọn: ${selectedFile}` : 'Upload file Excel (MST, Công ty, Đại lý HQ)'}
                >
                  {selectedFile ? 'Đổi File' : 'Chọn File XLS'}
                </button>
                <button
                  type="button"
                  onClick={onImport}
                  className="px-3 py-1.5 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={isReadOnly || !selectedFile}
                >
                  Import
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              {canEdit && (
                <button
                  type="button"
                  onClick={onAddRow}
                  className="rounded-xl border border-ds-border-subtle px-4 py-1.5 text-sm font-medium text-ds-text-primary bg-ds-surface-card hover:bg-ds-surface-muted transition-colors shadow-sm"
                >
                  + Thêm dòng
                </button>
              )}

              <button
                type="button"
                onClick={onReload}
                className="rounded-xl border border-ds-border-subtle px-4 py-1.5 text-sm font-medium text-ds-text-primary bg-ds-surface-card hover:bg-ds-surface-muted transition-colors shadow-sm"
              >
                Tải lại
              </button>

              {canEdit && (
                <button
                  type="button"
                  onClick={onSave}
                  className="rounded-xl bg-primary px-5 py-1.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 focus:ring-2 focus:ring-ds-accent-ring transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={!hasRows}
                >
                  Lưu cấu hình
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Warning / Error Banners */}
        {(isReadOnly || loadError) && (
          <div className="relative z-10 mt-4 rounded-xl border border-ds-warning bg-ds-warning-soft p-3 text-sm text-ds-warning-text">
            {isReadOnly ? "Chế độ chỉ xem. Cần quyền quản trị để chỉnh sửa." : loadError}
          </div>
        )}

        {/* Filter Bar */}
        <div className="relative z-10 mt-5 pt-5 border-t border-ds-border-subtle flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <input
                className="w-full rounded-xl border border-ds-border-subtle bg-ds-surface-card px-3 py-1.5 pl-9 text-sm text-ds-text-primary placeholder:text-ds-text-muted focus:border-ds-accent focus:bg-ds-surface-card focus:outline-none focus:ring-2 focus:ring-ds-accent-ring transition-colors"
                placeholder="Tìm MST, Công ty..."
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
              />
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ds-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
          </div>

          <FilterSelect
            value={agencyFilter}
            onChange={onAgencyFilterChange}
            options={agencySelectOptions}
            emptyLabel="Tất cả đại lý"
            placeholder="Lọc đại lý"
            triggerClassName="min-w-[160px] rounded-xl border-ds-border-subtle bg-ds-surface-card hover:bg-ds-surface-muted"
          />

          <FilterSelect
            value={statusFilter}
            onChange={onStatusFilterChange}
            options={STATUS_FILTER_OPTIONS}
            placeholder="Trạng thái"
            triggerClassName="min-w-[160px] rounded-xl border-ds-border-subtle bg-ds-surface-card hover:bg-ds-surface-muted"
          />

          <button
            type="button"
            onClick={onResetFilters}
            className="rounded-xl px-3 py-1.5 text-sm font-medium text-ds-text-muted hover:text-ds-text-primary hover:bg-ds-surface-muted transition-colors"
          >
            Xóa lọc
          </button>

          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs font-medium text-ds-text-muted bg-ds-surface-muted px-2.5 py-1 rounded-lg border border-ds-border-subtle">
              {filteredCount} mục • {safePage}/{totalPages}
            </span>
            <div className="flex rounded-xl border border-ds-border-subtle bg-ds-surface-card shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={onPrevPage}
                disabled={safePage <= 1}
                className="px-3 py-1 text-sm text-ds-text-secondary hover:bg-ds-surface-muted disabled:opacity-30 transition-colors border-r border-ds-border-subtle"
              >
                «
              </button>
              <button
                type="button"
                onClick={onNextPage}
                disabled={safePage >= totalPages}
                className="px-3 py-1 text-sm text-ds-text-secondary hover:bg-ds-surface-muted disabled:opacity-30 transition-colors"
              >
                »
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
