import React from "react";
import { X } from "lucide-react";

import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { SLIP_GROUPS } from "../../../packages/domain/src/slipPoints.js";
import { groupsFromPageTypes } from "./model/slipCatalogModel.js";
import { CATALOG, TOOLBAR as copy, NAMES, CHECKS, fillCopy } from "./pointSlipsCopy.js";

// Thanh công cụ một hàng (design 5.3). Các nút của tính năng task sau vẫn render và gọi prop;
// trang truyền handler "chưa mở gì" cho những cái chưa xây ở C2.

const SELECT_CLASS =
  "h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

export default function SlipToolbar({
  query = "",
  onQueryChange = () => {},
  status = "",
  onStatusChange = () => {},
  team = "",
  onTeamChange = () => {},
  group = "",
  onGroupChange = () => {},
  teams = [],
  types = [],
  staff = "",
  onClearStaff = () => {},
  showMine = false,
  mine = true,
  onMineChange = () => {},
  canWrite = false,
  isApprover = false,
  noLinkedMember = false,
  autoApproveEnabled = false,
  onImportExcel = () => {},
  onExportExcel = () => {},
  onOpenRates = () => {},
  onToggleAutoApprove = () => {},
  onGradeTeam = () => {},
  onAddSlip = () => {},
}) {
  const filterGroups = groupsFromPageTypes(types, { includeArchived: true });
  const hasCatalogTypes = Array.isArray(types) && types.length > 0;

  return (
    <div className="flex flex-col gap-1" data-testid="slip-toolbar">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          label={copy.searchPlaceholder}
          hideLabel
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onClear={() => onQueryChange("")}
          placeholder={copy.searchPlaceholder}
          className="w-64"
          aria-label={copy.searchPlaceholder}
        />
        <select
          aria-label={copy.filterStatusAria}
          className={SELECT_CLASS}
          value={status}
          onChange={(event) => onStatusChange(event.target.value)}
        >
          <option value="">{copy.everyStatus}</option>
          <option value="pending">{NAMES.statusPending}</option>
          <option value="approved">{NAMES.statusApproved}</option>
          <option value="rejected">{NAMES.statusRejected}</option>
        </select>
        <select
          aria-label={copy.filterTeamAria}
          className={SELECT_CLASS}
          value={team}
          onChange={(event) => onTeamChange(event.target.value)}
        >
          <option value="">{copy.everyTeam}</option>
          {teams.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label={copy.filterGroupAria}
          className={SELECT_CLASS}
          value={group}
          onChange={(event) => onGroupChange(event.target.value)}
        >
          <option value="">{copy.everyGroup}</option>
          {hasCatalogTypes
            ? filterGroups.map((entry) => (
                <optgroup key={entry.key} label={entry.label}>
                  <option value={entry.key}>{entry.label}</option>
                  {entry.options.map((option) => (
                    <option key={option.optionKey} value={option.optionKey}>
                      {option.name}
                      {option.status === "archived" ? CATALOG.archivedFilterSuffix : ""}
                    </option>
                  ))}
                </optgroup>
              ))
            : SLIP_GROUPS.map((entry) => (
                <option key={entry.key} value={entry.key}>
                  {entry.label}
                </option>
              ))}
        </select>
        {staff ? (
          <span
            data-testid="slip-staff-chip"
            className="inline-flex items-center gap-1 rounded-full bg-ds-accent-soft px-2.5 py-1 text-xs font-medium text-ds-accent-strong"
          >
            {fillCopy(copy.staffChip, { name: staff })}
            <button
              type="button"
              className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-current opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent-ring"
              aria-label={fillCopy(copy.clearStaffAria, { name: staff })}
              onClick={onClearStaff}
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </span>
        ) : null}
        {showMine ? (
          <label className="flex items-center gap-2 text-sm text-ds-text-secondary">
            <Checkbox checked={mine} onCheckedChange={(checked) => onMineChange(Boolean(checked))} aria-label={copy.mineOnly} />
            {copy.mineOnly}
          </label>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="sm">
                {copy.tools}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canWrite ? <DropdownMenuItem onSelect={onImportExcel}>{copy.menuImport}</DropdownMenuItem> : null}
              <DropdownMenuItem onSelect={onExportExcel}>{copy.menuExport}</DropdownMenuItem>
              <DropdownMenuItem onSelect={onOpenRates}>{copy.menuRates}</DropdownMenuItem>
              {isApprover ? (
                <DropdownMenuItem onSelect={onToggleAutoApprove}>
                  {autoApproveEnabled ? copy.menuAutoApproveOff : copy.menuAutoApproveOn}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
          {isApprover ? (
            <Button type="button" variant="secondary" size="sm" onClick={onGradeTeam}>
              {copy.gradeTeam}
            </Button>
          ) : null}
          {canWrite && !noLinkedMember ? (
            <Button type="button" size="sm" onClick={onAddSlip}>
              {copy.addSlip}
            </Button>
          ) : null}
        </div>
      </div>
      {noLinkedMember ? <p className="text-sm text-ds-warning-text">{CHECKS.noLinkedMember}</p> : null}
    </div>
  );
}
