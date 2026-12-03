import React from "react";

import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { TOOLBAR as copy, fillCopy } from "./teamRosterCopy.js";

// Thanh công cụ một hàng của trang Tổ đội (design 6.1): tìm kiếm, công tắc người đã nghỉ,
// Lịch sử, Xuất Excel; hai nút thêm ở đầu phải chỉ khi có quyền ghi.

export default function TeamToolbar({
  query,
  onQueryChange,
  departedCount = 0,
  showDeparted = false,
  onToggleDeparted = () => {},
  onOpenHistory = () => {},
  onExport = () => {},
  canEdit = false,
  onAddTeam = () => {},
  onAddMember = () => {},
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="team-toolbar">
      <SearchField
        label={copy.searchPlaceholder}
        hideLabel
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onClear={() => onQueryChange("")}
        placeholder={copy.searchPlaceholder}
        className="w-56"
        aria-label={copy.searchPlaceholder}
      />
      <label className="flex items-center gap-2 text-sm text-ds-text-secondary">
        <Switch
          checked={showDeparted}
          onCheckedChange={(checked) => onToggleDeparted(Boolean(checked))}
          aria-label={fillCopy(copy.showDeparted, { n: departedCount })}
        />
        {fillCopy(copy.showDeparted, { n: departedCount })}
      </label>
      <Button type="button" variant="ghost" size="sm" onClick={onOpenHistory}>
        {copy.history}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onExport}>
        {copy.exportExcel}
      </Button>
      {canEdit ? (
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onAddTeam}>
            {copy.addTeam}
          </Button>
          <Button type="button" size="sm" onClick={onAddMember}>
            {copy.addMember}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
