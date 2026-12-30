import React from "react";

import { COLUMNS, FILTERS, HISTORY } from "./declarationsCopy.js";

// Tab Lịch sử của panel chi tiết (design 7.4): sự kiện mới nhất trước — giờ, người làm,
// từng thay đổi dạng "Nhân viên: — → Lê Thị Mai". Khách chỉ thấy câu đăng nhập (7.8).

const FIELD_LABELS = {
  nhan_vien: FILTERS.staff,
  staff_name_snapshot: FILTERS.staff,
  team: FILTERS.team,
  team_name_snapshot: FILTERS.team,
  agency: COLUMNS.agency,
  licenses: COLUMNS.license,
  license_count: COLUMNS.license,
};

// Loại sự kiện không mang thay đổi trường nào — câu theo mockup panel lịch sử.
const TYPE_TEXT = {
  import: "Thêm từ ECUS",
  sync: "Thêm từ ECUS",
};

const timeText = (at) => {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const valueText = (value) => (value === null || value === undefined || value === "" ? "—" : String(value));

export default function DeclHistoryTab({ events = [], eventsHidden = false }) {
  if (eventsHidden) {
    return <p className="text-sm text-ds-text-secondary">{HISTORY.guest}</p>;
  }
  const ordered = [...events].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  if (!ordered.length) {
    return <p className="text-sm text-ds-text-secondary">{HISTORY.empty}</p>;
  }
  return (
    <ol aria-label="Các thay đổi của tờ khai" className="divide-y divide-ds-border-subtle">
      {ordered.map((event, index) => {
        const changes = Array.isArray(event.changes) ? event.changes : [];
        const lines = changes.map(
          (change) =>
            `${FIELD_LABELS[change.field] ?? change.field}: ${valueText(change.before)} → ${valueText(change.after)}`,
        );
        if (!lines.length) {
          lines.push(TYPE_TEXT[event.type] ?? event.type ?? "");
        }
        return (
          <li key={`${event.at}-${index}`} className="grid gap-1.5 py-2.5 first:pt-0">
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-ds-text-secondary">
              <time dateTime={event.at} className="tabular-nums">{timeText(event.at)}</time>
              {event.actor && <span className="break-all">{event.actor}</span>}
            </div>
            <ul className="text-sm text-ds-text-primary [overflow-wrap:anywhere]">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>
                  {line}
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
