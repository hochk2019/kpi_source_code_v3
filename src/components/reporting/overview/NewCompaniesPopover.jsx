import React from "react";

// yyyy-mm-dd -> dd/mm/yyyy (chuẩn hiển thị của app). Input đã là ISO nhờ
// buildCompanyInsights chuẩn hoá; chuỗi lạ thì trả nguyên.
function formatDateDDMMYYYY(iso) {
  const parts = String(iso || "").split("-");
  if (parts.length !== 3) return String(iso || "—");
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

// Nội dung popover của ô "Doanh nghiệp" trên strip (spec ui-refresh-2026 task 2.5):
// danh sách doanh nghiệp mới trong kỳ — tên, MST, ngày đầu tiên, số tờ khai.
export function NewCompaniesPopover({ items = [] }) {
  const list = Array.isArray(items) ? items : [];

  return (
    <div data-testid="new-companies-popover" className="min-w-[260px] max-w-[340px]">
      <p className="px-3 pb-1.5 pt-2.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-muted)]">
        Doanh nghiệp mới trong kỳ
      </p>

      {list.length === 0 ? (
        <p className="px-3 pb-3 text-sm text-[color:var(--ds-text-secondary)]">
          Không có doanh nghiệp mới trong kỳ này.
        </p>
      ) : (
        <ul className="max-h-[280px] overflow-y-auto pb-1.5">
          {list.map((item) => (
            <li
              key={item.mst}
              className="border-t border-[color:var(--ds-border-subtle)] px-3 py-2 first:border-t-0"
            >
              <span className="block text-sm font-medium text-[color:var(--ds-text-primary)]">
                {item.name}
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[color:var(--ds-text-secondary)]">
                <span>MST: {item.mst}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDateDDMMYYYY(item.firstDate)}</span>
                <span aria-hidden="true">·</span>
                <span>{item.decls} tờ khai</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default NewCompaniesPopover;
