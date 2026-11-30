import React from "react";

import { MST_PERIODS_COPY, fillCopyTemplate } from "./mstPeriodsCopy.js";
import { rangeText } from "./model/periodDisplay.js";

const copy = MST_PERIODS_COPY;
const DATE_FIELDS = new Set(["effective_from", "effective_to"]);

const displayDate = (isoDate) => {
  const datePart = String(isoDate ?? "").slice(0, 10);
  return datePart ? datePart.split("-").reverse().join("/") : "";
};

const historyTimeText = (timestamp) => {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
};

const fieldValueText = (field, value) => {
  const text = String(value ?? "").trim();
  if (!text) return copy.panel.history.emptyValue;
  return DATE_FIELDS.has(field) ? displayDate(text) : text;
};

const periodSuffix = (entry) => {
  if (entry.field === "origin") return "";
  const parts = String(entry.rowKey ?? "").split("__");
  if (parts.length < 3) return "";
  const range = rangeText({ effective_from: parts[1] ?? "", effective_to: parts[2] ?? "" });
  return ` ${fillCopyTemplate(copy.panel.history.periodSuffix, { range })}`;
};

const entryText = (entry) => {
  const label = copy.historyFields[entry.field] ?? entry.field;
  if (entry.field === "origin") {
    const value = copy.historyFields.originValues[entry.to] ?? fieldValueText(entry.field, entry.to);
    return fillCopyTemplate(copy.panel.history.originLine, { label, value });
  }
  return fillCopyTemplate(copy.panel.history.changeLine, {
    label,
    from: fieldValueText(entry.field, entry.from),
    to: fieldValueText(entry.field, entry.to),
  });
};

// Lịch sử của một MST trong panel (R8.4). Server đã trả mới nhất trước; UI giữ nguyên thứ tự đó.
export default function MstHistoryList({ entries = [] }) {
  const orderedEntries = Array.isArray(entries) ? entries : [];

  return (
    <ul className="mt-2 divide-y divide-ds-border-subtle text-sm leading-5 text-ds-text-secondary">
      {orderedEntries.map((entry) => {
        const time = historyTimeText(entry.timestamp);
        return (
          <li key={entry.id || `${entry.timestamp}-${entry.field}-${entry.to}`} className="py-1.5 first:pt-0">
            {time ? (
              <time dateTime={entry.timestamp} className="font-medium text-ds-text-primary">
                {time}
              </time>
            ) : null}
            {time ? ", " : ""}
            {entry.actor || copy.panel.periodLines.empty}: {entryText(entry)}
            {periodSuffix(entry)}
          </li>
        );
      })}
    </ul>
  );
}
