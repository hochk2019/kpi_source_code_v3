import React, { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { COLUMNS, FILTERS, PANEL, SAVE } from "./declarationsCopy.js";

// Form sửa tờ khai trong panel (design 7.4): nhân viên/tổ/đại lý chọn từ danh mục nạp lười,
// số giấy phép nhập tay. Theo dõi "bẩn" từng trường — chỉ trường người dùng đổi mới được gửi
// lên (đổi nhân viên mà không đụng tổ thì KHÔNG gửi team, máy chủ tự tính tổ theo ngày của
// tờ khai — design 4.2). Giá trị ban đầu lấy từ tờ khai; Hoàn tác trả về giá trị đó.
// Panel giữ quyền định tuyến ghi (bulk hay PATCH) qua onSubmit(dirty).

const SELECT_CLASS =
  "w-full rounded-md border border-ds-border-subtle bg-ds-surface-card px-2 py-1.5 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring";

const asText = (value) => (value === null || value === undefined ? "" : String(value));

export default function DeclEditForm({
  row = {},
  staffNames = [],
  teams = [],
  agencies = [],
  busy = false,
  onSubmit = async () => {},
}) {
  const initial = useMemo(
    () => ({
      staff: asText(row.nhan_vien ?? row.staff_name_snapshot),
      team: asText(row.team ?? row.team_name_snapshot),
      agency: asText(row.agency ?? row.agency_text),
      licenses: asText(row.license_count ?? ""),
    }),
    [row],
  );
  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState({});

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
    if (touched.agency && values.agency !== initial.agency) patch.agency = values.agency;
    if (touched.licenses && values.licenses !== initial.licenses) {
      patch.licenses = values.licenses === "" ? "" : Number(values.licenses);
    }
    return patch;
  }, [touched, values, initial]);

  const hasChanges = Object.keys(dirty).length > 0;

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
    <form className="mt-4 flex flex-col gap-3" onSubmit={submit}>
      <label className="flex flex-col gap-1 text-sm font-medium text-ds-text-primary">
        {FILTERS.staff}
        <select
          aria-label={FILTERS.staff}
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
      <label className="flex flex-col gap-1 text-sm font-medium text-ds-text-primary">
        {FILTERS.team}
        <select
          aria-label={FILTERS.team}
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
      <label className="flex flex-col gap-1 text-sm font-medium text-ds-text-primary">
        {COLUMNS.agency}
        <select
          aria-label={COLUMNS.agency}
          value={values.agency}
          onChange={(event) => change("agency", event.target.value)}
          className={SELECT_CLASS}
          disabled={busy || Boolean(row.payerState)}
        >
          <option value="">{row.payerState === "pending" ? "Chờ xác nhận" : row.payerState === "direct" ? "Trực tiếp" : FILTERS.unassigned}</option>
          {withCurrent(agencies, initial.agency).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium text-ds-text-primary">
        {PANEL.licenseCount}
        <input
          aria-label={PANEL.licenseCount}
          type="number"
          min="0"
          value={values.licenses}
          onChange={(event) => change("licenses", event.target.value)}
          className={SELECT_CLASS}
          disabled={busy}
        />
      </label>
      <div className="flex gap-2">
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
      </div>
    </form>
  );
}
