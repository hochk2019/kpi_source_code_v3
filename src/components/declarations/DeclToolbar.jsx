import React, { useState } from "react";
import { X } from "lucide-react";

import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import { cn } from "@/lib/utils";
import useFilterPresets from "@/hooks/useFilterPresets.js";
import { SEARCH, FILTERS as copy, TOOLS, PRESETS, fillCopy } from "./declarationsCopy.js";
import { buildPresetApplyPatch, presetFiltersFromParams } from "./declToolbarPresets.js";

// Thanh công cụ trang Tờ khai: ô tìm, nhân viên (lọc hay dùng), nút Bộ lọc gom
// tổ / loại hình / chi cục / nhập-xuất và bộ lọc đã lưu. Công cụ và Xuất Excel ở mép phải.

const SELECT_CLASS =
  "h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

const BUTTON_CLASS =
  "h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm font-medium text-ds-text-primary hover:bg-ds-surface-muted disabled:cursor-not-allowed disabled:opacity-60";

const PRESET_SAVE_VALUE = "__save__";

const allOption = (name) => `${name}: ${copy.all}`;

const hqChipLabel = (hq, offices) => {
  if (hq === "__none__") return copy.hqUnknown;
  const office = offices.find((entry) => entry.code === hq);
  if (!office || office.name === office.code) return hq;
  return office.code;
};

export default function DeclToolbar({
  query = "",
  onQueryChange = () => {},
  staff = "",
  team = "",
  type = "",
  hq = "",
  kind = "",
  onFilterChange = () => {}, // (key: 'staff'|'team'|'type'|'hq'|'kind', value)
  options = null, // { staff: [], teams: [], types: [], offices: [{ code, name }] } từ API page; null khi chưa tải
  urlParams = {},
  onApplyParams = () => {}, // (patch) — ghi tham số URL (áp preset, bật tờ đã xoá, xoá bộ lọc gom)
  onReload = () => {},
  onExport = () => {},
  exportProgress = null, // chuỗi "Đang xuất …" khi đang xuất; null = rảnh
  listLoading = false,
  listError = false,
  canSavePresets = true, // khách (chưa đăng nhập): không có bộ lọc đã lưu, không gọi máy chủ
  onOpenOperatorReview,
  onOpenPayers,
}) {
  const staffOptions = options?.staff ?? [];
  const teamOptions = options?.teams ?? [];
  const typeOptions = options?.types ?? [];
  const officeOptions = options?.offices ?? [];

  const { presets, createPreset, deletePreset } = useFilterPresets("declarations-list", { enabled: canSavePresets });
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [savingOpen, setSavingOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [toolsValue, setToolsValue] = useState("");

  const selectedPreset = presets.find((preset) => preset.id === selectedPresetId) ?? null;
  const deletedActive = urlParams.deleted === "1";

  const chips = [
    team ? { key: "team", label: team } : null,
    type ? { key: "type", label: type } : null,
    hq ? { key: "hq", label: hqChipLabel(hq, officeOptions) } : null,
    kind ? { key: "kind", label: kind === "import" ? copy.kindImport : copy.kindExport } : null,
  ].filter(Boolean);

  const filterButtonLabel = chips.length ? fillCopy(copy.menuCount, { n: chips.length }) : copy.menu;

  const handlePresetChange = (value) => {
    if (value === PRESET_SAVE_VALUE) {
      setSavingOpen(true);
      setPresetName("");
      return;
    }
    setDeleteArmed(false);
    if (!value) {
      setSelectedPresetId("");
      return;
    }
    const preset = presets.find((entry) => entry.id === value);
    if (!preset) return;
    setSelectedPresetId(value);
    onApplyParams(buildPresetApplyPatch(preset.filters));
  };

  const handleSavePreset = async () => {
    const name = presetName.trim();
    if (!name) return;
    await createPreset({ name, filters: presetFiltersFromParams(urlParams) });
    setSavingOpen(false);
    setPresetName("");
  };

  const handleDeletePreset = async () => {
    if (!selectedPreset) return;
    if (!deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    await deletePreset(selectedPreset.id);
    setSelectedPresetId("");
    setDeleteArmed(false);
  };

  const handleToolsChange = (value) => {
    setToolsValue("");
    if (value === "deleted") {
      onApplyParams(deletedActive ? { deleted: "", page: "" } : { deleted: "1", page: "" });
    } else if (value === "payers") {
      onOpenPayers?.();
    } else if (value === "operatorReview") {
      onOpenOperatorReview?.();
    } else if (value === "reload") {
      onReload();
    }
  };

  const clearGrouped = () => {
    onApplyParams({ team: "", type: "", hq: "", kind: "" });
  };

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

      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(BUTTON_CLASS, chips.length > 0 && "border-ds-accent bg-ds-accent-soft")}
            aria-label={filterButtonLabel}
          >
            {filterButtonLabel}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" aria-label={copy.menu} className="w-80 space-y-3 p-3">
          <FilterSelect label={copy.team} value={team} onChange={(value) => onFilterChange("team", value)}>
            <option value="">{allOption(copy.team)}</option>
            {teamOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label={copy.type} value={type} onChange={(value) => onFilterChange("type", value)}>
            <option value="">{allOption(copy.type)}</option>
            {typeOptions.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label={copy.hq} value={hq} onChange={(value) => onFilterChange("hq", value)}>
            <option value="">{allOption(copy.hq)}</option>
            {officeOptions.map((office) => (
              <option key={office.code} value={office.code}>
                {office.name === office.code ? office.code : `${office.code} · ${office.name}`}
              </option>
            ))}
            <option value="__none__">{copy.hqUnknown}</option>
          </FilterSelect>
          <FilterSelect label={copy.kind} value={kind} onChange={(value) => onFilterChange("kind", value)}>
            <option value="">{allOption(copy.kind)}</option>
            <option value="import">{copy.kindImport}</option>
            <option value="export">{copy.kindExport}</option>
          </FilterSelect>

          {canSavePresets ? (
            <div className="space-y-2 border-t border-ds-border-subtle pt-3">
              <select
                aria-label={PRESETS.title}
                className={`${SELECT_CLASS} w-full`}
                value={savingOpen ? "" : selectedPresetId}
                onChange={(event) => handlePresetChange(event.target.value)}
              >
                <option value="">{PRESETS.title}</option>
                {presets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
                <option value={PRESET_SAVE_VALUE}>{PRESETS.saveCurrent}</option>
              </select>
              {selectedPreset ? (
                <button
                  type="button"
                  className={BUTTON_CLASS}
                  aria-label={deleteArmed ? PRESETS.deleteConfirm : PRESETS.delete}
                  onClick={handleDeletePreset}
                >
                  {deleteArmed ? PRESETS.deleteConfirm : PRESETS.delete}
                </button>
              ) : null}
              {savingOpen ? (
                <span className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    className={`${SELECT_CLASS} min-w-0 flex-1`}
                    placeholder={PRESETS.name}
                    aria-label={PRESETS.name}
                    value={presetName}
                    onChange={(event) => setPresetName(event.target.value)}
                  />
                  <button type="button" className={BUTTON_CLASS} onClick={handleSavePreset}>
                    {PRESETS.save}
                  </button>
                  <button type="button" className={BUTTON_CLASS} onClick={() => setSavingOpen(false)}>
                    {PRESETS.cancel}
                  </button>
                </span>
              ) : null}
            </div>
          ) : null}
        </PopoverContent>
      </Popover>

      {chips.map((chip) => (
        <span
          key={chip.key}
          data-testid="decl-filter-chip"
          className="inline-flex h-9 items-center gap-1 rounded-full bg-ds-accent-soft px-2.5 text-xs font-medium text-ds-accent-strong"
        >
          {chip.label}
          <button
            type="button"
            className="inline-flex h-5 w-5 items-center justify-center rounded-full text-current opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            aria-label={fillCopy(copy.removeChip, { label: chip.label })}
            onClick={() => onFilterChange(chip.key, "")}
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </span>
      ))}
      {chips.length > 0 ? (
        <button type="button" className={BUTTON_CLASS} onClick={clearGrouped}>
          {copy.clear}
        </button>
      ) : null}

      <span className="grow" />

      <select
        aria-label={TOOLS.menu}
        className={SELECT_CLASS}
        value={toolsValue}
        onChange={(event) => handleToolsChange(event.target.value)}
      >
        <option value="">{TOOLS.menu}</option>
        {onOpenOperatorReview && <option value="operatorReview">Xử lý lệch ECUS</option>}
        {onOpenPayers && <option value="payers">Xác nhận bên thuê</option>}
        <option value="deleted">{deletedActive ? TOOLS.hideDeleted : TOOLS.showDeleted}</option>
        <option value="reload">{TOOLS.reloadList}</option>
      </select>
      <button
        type="button"
        className={BUTTON_CLASS}
        disabled={exportProgress !== null || listLoading || listError}
        onClick={onExport}
      >
        {exportProgress ?? TOOLS.exportExcel}
      </button>
    </div>
  );
}

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-ds-text-muted">
      {label}
      <select
        className={`${SELECT_CLASS} w-full`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {children}
      </select>
    </label>
  );
}
