import React, { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { FILTERS, PANEL, SAVE, fillCopy } from "./declarationsCopy.js";

// Form sửa tờ khai trong panel (design 7.4): nhân viên/tổ chọn từ danh mục nạp lười,
// số giấy phép nhập tay. Theo dõi "bẩn" từng trường — chỉ trường người dùng đổi mới được gửi
// lên (đổi nhân viên mà không đụng tổ thì KHÔNG gửi team, máy chủ tự tính tổ theo ngày của
// tờ khai — design 4.2). Giá trị ban đầu lấy từ tờ khai; Hoàn tác trả về giá trị đó.
// Panel giữ quyền định tuyến ghi (bulk hay PATCH) qua onSubmit(dirty).

const SELECT_CLASS =
  "min-h-9 w-full rounded-md border border-ds-border-subtle bg-ds-surface-card px-2 py-1.5 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring pointer-coarse:min-h-11";

const asText = (value) => (value === null || value === undefined ? "" : String(value));

export default function DeclEditForm({
  row = {},
  staffNames = [],
  teams = [],
  busy = false,
  error = "",
  onDirtyChange,
  onCancel,
  onSubmit = async () => {},
}) {
  const initial = useMemo(
    () => ({
      staff: asText(row.nhan_vien ?? row.staff_name_snapshot),
      team: asText(row.team ?? row.team_name_snapshot),
      licenses: asText(row.license_count ?? ""),
    }),
    [row],
  );
  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState({});
  const staffSelect = useRef(null);

  useEffect(() => { staffSelect.current?.focus(); }, []);

  // Tờ khai tải lại sau khi lưu thành công → form đồng bộ lại giá trị mới.
  useEffect(() => {
    setValues(initial);
    setTouched({});
  }, [initial]);

  const change = (field, value) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setTouched((previous) => ({ ...previous, [field]: true }));
  };

  const dirty = useMemo(() => {
    const patch = {};
    if (touched.staff && values.staff !== initial.staff) patch.nhan_vien = values.staff;
    if (touched.team && values.team !== initial.team) patch.team = values.team;
    if (touched.licenses && values.licenses !== initial.licenses) {
      patch.licenses = values.licenses === "" ? "" : Number(values.licenses);
    }
    return patch;
  }, [touched, values, initial]);

  const hasChanges = Object.keys(dirty).length > 0;
  useEffect(() => { onDirtyChange(hasChanges); }, [hasChanges, onDirtyChange]);

  // Giữ giá trị hiện tại trong options kể cả khi danh mục chưa có (tờ cũ, tên đã nghỉ).
  const withCurrent = (list, current) => {
    const names = list.filter(Boolean);
    if (current && !names.includes(current)) return [current, ...names];
    return names;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!hasChanges || busy) return;
    await onSubmit(dirty);
  };

  return (
    <form aria-label="Chỉnh sửa tờ khai" className="grid gap-3" onSubmit={submit}>
      <h3 className="text-sm font-semibold text-ds-text-primary">Chỉnh sửa tờ khai</h3>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium text-ds-text-primary">
          {FILTERS.staff}
          <select
            aria-label={FILTERS.staff}
            ref={staffSelect}
            name="nhan_vien"
            value={values.staff}
            onChange={(event) => change("staff", event.target.value)}
            className={SELECT_CLASS}
            disabled={busy}
          >
            <option value="">{FILTERS.unassigned}</option>
            {withCurrent(staffNames, initial.staff).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium text-ds-text-primary">
          {FILTERS.team}
          <select
            aria-label={FILTERS.team}
            name="team"
            value={values.team}
            onChange={(event) => change("team", event.target.value)}
            className={SELECT_CLASS}
            disabled={busy}
          >
            <option value="">{FILTERS.unassigned}</option>
            {withCurrent(teams, initial.team).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex w-32 flex-col gap-1 text-sm font-medium text-ds-text-primary">
        {PANEL.licenseCount}
        <input
          aria-label={PANEL.licenseCount}
          type="number"
          name="licenses"
          min="0"
          value={values.licenses}
          onChange={(event) => change("licenses", event.target.value)}
          className={SELECT_CLASS}
          disabled={busy}
        />
      </label>
      {error && <p role="alert" className="text-sm text-ds-destructive-text">{fillCopy(SAVE.error, { reason: error })}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || !hasChanges}>
          {busy ? SAVE.saving : SAVE.button}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy || !hasChanges}
          onClick={() => {
            setValues(initial);
            setTouched({});
          }}
        >
          {SAVE.undo}
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Về thông tin</Button>
      </div>
    </form>
  );
}
