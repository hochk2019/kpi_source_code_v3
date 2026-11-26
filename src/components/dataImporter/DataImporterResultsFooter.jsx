import React from "react";

const FIELD_CLASS =
  "h-9 rounded-md border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 text-sm text-[color:var(--ds-text-primary)]";
const NAV_CLASS =
  "inline-flex h-9 min-w-9 items-center justify-center rounded-md border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-3 text-sm font-medium text-[color:var(--ds-text-primary)] transition hover:bg-[color:var(--ds-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50";

/** Chân bảng: tổng dòng, chọn tất cả kết quả lọc, số dòng/trang, phân trang. */
export default function DataImporterResultsFooter({
  total = 0,
  shouldUseServerSearch = false,
  serverSearchState = null,
  safePage = 1,
  maxPage = 1,
  pageSize = 10,
  pageSizeMode = "preset",
  pageSizeCustomInput = "",
  pageSizeOptions = [],
  filteredKeysLength = 0,
  filteredSelected = false,
  onSelectFiltered,
  onChangePageSizeSelect,
  onChangePageSizeCustomInput,
  onPreviousPage,
  onNextPage,
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[color:var(--ds-border-subtle)] pt-2 text-sm text-[color:var(--ds-text-muted)]"
      aria-label="Phân trang danh sách tờ khai"
    >
      <span className="font-medium text-[color:var(--ds-text-primary)]">{total} dòng</span>
      {shouldUseServerSearch ? (
        <span className="text-xs" role="status">
          {serverSearchState?.loading
            ? "Đang lọc trên máy chủ…"
            : serverSearchState?.error
              ? `Lọc máy chủ lỗi: ${serverSearchState.error}`
              : "Đang lọc trên máy chủ"}
        </span>
      ) : null}

      {filteredKeysLength > 0 && !filteredSelected ? (
        <button
          type="button"
          onClick={onSelectFiltered}
          className="text-xs font-medium text-[color:var(--ds-accent)] hover:underline"
          data-tooltip={
            shouldUseServerSearch
              ? "Chỉ chọn các tờ khai trên trang hiện tại khi đang lọc trên máy chủ"
              : "Chọn toàn bộ tờ khai phù hợp với bộ lọc hiện tại"
          }
        >
          Chọn tất cả kết quả lọc
        </button>
      ) : null}

      <div className="ml-auto flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs">
          <span className="sr-only">Số dòng mỗi trang</span>
          <select
            aria-label="Số dòng mỗi trang"
            className={FIELD_CLASS}
            value={pageSizeMode === "custom" ? "custom" : String(pageSize)}
            onChange={(event) => onChangePageSizeSelect?.(event.target.value)}
          >
            {pageSizeOptions.map((option) => (
              <option key={option} value={String(option)}>
                {option}/trang
              </option>
            ))}
            <option value="custom">Tùy chọn…</option>
          </select>
        </label>
        {pageSizeMode === "custom" ? (
          <input
            type="number"
            min={1}
            aria-label="Nhập số dòng mỗi trang"
            className={`${FIELD_CLASS} w-20`}
            value={pageSizeCustomInput}
            onChange={(event) => onChangePageSizeCustomInput?.(event.target.value)}
          />
        ) : null}

        <button
          type="button"
          onClick={onPreviousPage}
          disabled={safePage <= 1}
          className={NAV_CLASS}
          aria-label="Trang trước"
        >
          « Trước
        </button>
        <span className="text-xs" aria-live="polite">
          Trang {safePage}/{maxPage}
        </span>
        <button
          type="button"
          onClick={onNextPage}
          disabled={safePage >= maxPage}
          className={NAV_CLASS}
          aria-label="Trang sau"
        >
          Sau »
        </button>
      </div>
    </div>
  );
}
