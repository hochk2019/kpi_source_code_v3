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
    <div className="flex flex-col gap-2">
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
          <div key={`${event.at}-${index}`} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="shrink-0 text-ds-text-secondary">
              {timeText(event.at)}
              {event.actor ? ` · ${event.actor}` : ""}
            </span>
            <span className="min-w-0 flex-1 text-right text-ds-text-primary">
              {lines.map((line, lineIndex) => (
                <span key={lineIndex} className="block">
                  {line}
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}
