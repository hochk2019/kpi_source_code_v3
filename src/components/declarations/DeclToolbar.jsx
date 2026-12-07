import React from "react";

import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import { SEARCH, FILTERS as copy } from "./declarationsCopy.js";

// Thanh công cụ trang Tờ khai (design 7.1 dòng ba), mẫu point-slips/SlipToolbar.
// Phạm vi C3: ô tìm kiếm + bốn select (nhân viên, tổ, loại hình, nhập/xuất).
// Bộ lọc đã lưu, menu Công cụ và Xuất Excel được task C8 mở rộng thêm vào file này.

const SELECT_CLASS =
  "h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

const allOption = (name) => `${name}: ${copy.all}`;

export default function DeclToolbar({
  query = "",
  onQueryChange = () => {},
  staff = "",
  team = "",
  type = "",
  kind = "",
  onFilterChange = () => {}, // (key: 'staff'|'team'|'type'|'kind', value)
  options = null, // { staff: [], teams: [], types: [] } từ API page; null khi chưa tải
}) {
  const staffOptions = options?.staff ?? [];
  const teamOptions = options?.teams ?? [];
  const typeOptions = options?.types ?? [];
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="decl-toolbar">
      <SearchField
        label={SEARCH.placeholder}
        hideLabel
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onClear={() => onQueryChange("")}
        placeholder={SEARCH.placeholder}
        className="w-64"
        aria-label={SEARCH.placeholder}
      />
      <select
        aria-label={copy.staff}
        className={SELECT_CLASS}
        value={staff}
        onChange={(event) => onFilterChange("staff", event.target.value)}
      >
        <option value="">{allOption(copy.staff)}</option>
        {staffOptions.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <select
        aria-label={copy.team}
        className={SELECT_CLASS}
        value={team}
        onChange={(event) => onFilterChange("team", event.target.value)}
      >
        <option value="">{allOption(copy.team)}</option>
        {teamOptions.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <select
        aria-label={copy.type}
        className={SELECT_CLASS}
        value={type}
        onChange={(event) => onFilterChange("type", event.target.value)}
      >
        <option value="">{allOption(copy.type)}</option>
        {typeOptions.map((code) => (
          <option key={code} value={code}>
            {code}
          </option>
        ))}
      </select>
      <select
        aria-label={copy.kind}
        className={SELECT_CLASS}
        value={kind}
        onChange={(event) => onFilterChange("kind", event.target.value)}
      >
        <option value="">{copy.kind}</option>
        <option value="import">{copy.kindImport}</option>
        <option value="export">{copy.kindExport}</option>
      </select>
    </div>
  );
}
