import React, { useState } from "react";

import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import useFilterPresets from "@/hooks/useFilterPresets.js";
import { SEARCH, FILTERS as copy, TOOLS, PRESETS } from "./declarationsCopy.js";
import { buildPresetApplyPatch, presetFiltersFromParams } from "./declToolbarPresets.js";

// Thanh công cụ trang Tờ khai (design 7.1 dòng ba), mẫu point-slips/SlipToolbar.
// C3: ô tìm kiếm + bốn select (nhân viên, tổ, loại hình, nhập/xuất).
// C8: bộ lọc đã lưu (scope declarations-list, query trừ page/decl/dtab), menu Công cụ, nút Xuất Excel.

const SELECT_CLASS =
  "h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

const BUTTON_CLASS =
  "h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm font-medium text-ds-text-primary hover:bg-ds-surface-muted disabled:cursor-not-allowed disabled:opacity-60";

const PRESET_SAVE_VALUE = "__save__";

const allOption = (name) => `${name}: ${copy.all}`;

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
  // C8 — phần mở rộng; mặc định no-op để test/dùng cũ không vỡ
  urlParams = {},
  onApplyParams = () => {}, // (patch) — ghi tham số URL (áp preset, bật tờ đã xoá)
  onReload = () => {},
  onExport = () => {},
  exportProgress = null, // chuỗi "Đang xuất …" khi đang xuất; null = rảnh
  canSavePresets = true, // khách (chưa đăng nhập): không có bộ lọc đã lưu, không gọi máy chủ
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
    } else if (value === "reload") {
      onReload();
    }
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
        aria-label={copy.hq}
        className={SELECT_CLASS}
        value={hq}
        onChange={(event) => onFilterChange("hq", event.target.value)}
      >
        <option value="">{allOption(copy.hq)}</option>
        {officeOptions.map((office) => (
          <option key={office.code} value={office.code}>
            {office.name === office.code ? office.code : `${office.code} · ${office.name}`}
          </option>
        ))}
        <option value="__none__">{copy.hqUnknown}</option>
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

      {canSavePresets ? (
        <>
          <select
            aria-label={PRESETS.title}
            className={SELECT_CLASS}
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
            <span className="flex items-center gap-2">
              <input
                type="text"
                className={SELECT_CLASS}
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
        </>
      ) : null}

      <span className="grow" />

      <select
        aria-label={TOOLS.menu}
        className={SELECT_CLASS}
        value={toolsValue}
        onChange={(event) => handleToolsChange(event.target.value)}
      >
        <option value="">{TOOLS.menu}</option>
        <option value="deleted">{deletedActive ? TOOLS.hideDeleted : TOOLS.showDeleted}</option>
        <option value="reload">{TOOLS.reloadList}</option>
      </select>
      <button
        type="button"
        className={BUTTON_CLASS}
        disabled={exportProgress !== null}
        onClick={onExport}
      >
        {exportProgress ?? TOOLS.exportExcel}
      </button>
    </div>
  );
}
