import React, { useMemo } from "react";

const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours

function isStale(runAt) {
  if (!runAt) return false;
  const timestamp = new Date(runAt).getTime();
  if (!Number.isFinite(timestamp)) return false;
  return Date.now() - timestamp > STALE_THRESHOLD_MS;
}

function formatStaleDuration(runAt) {
  const timestamp = new Date(runAt).getTime();
  if (!Number.isFinite(timestamp)) return "";
  const hours = Math.floor((Date.now() - timestamp) / (60 * 60 * 1000));
  if (hours < 24) return `${hours} giờ`;
  const days = Math.floor(hours / 24);
  return `${days} ngày`;
}

export default function DataImporterLastSyncSummaryCard({
  visible = false,
  rangeLabel = "",
  runAtLabel = "",
  runAt = "",
  fetched = 0,
  inserted = 0,
  updated = 0,
  skipped = 0,
  total = 0,
}) {
  const stale = useMemo(() => isStale(runAt), [runAt]);
  const staleDuration = useMemo(() => formatStaleDuration(runAt), [runAt]);

  if (!visible) {
    return null;
  }

  const bgColor = stale ? "bg-[color:var(--ds-warning-soft)]" : "bg-[color:var(--ds-success-soft)]";
  const textColor = stale ? "text-[color:var(--ds-warning-text)]" : "text-[color:var(--ds-success-text)]";
  const headingColor = stale ? "text-[color:var(--ds-warning-text)]" : "text-[color:var(--ds-success-text)]";

  return (
    <div className={`rounded border border-[color:var(--ds-border-subtle)] p-2 text-xs ${bgColor} ${textColor}`}>
      <div className={`font-medium ${headingColor}`}>
        {stale ? "Cảnh báo: dữ liệu đồng bộ đã cũ" : "Kết quả đồng bộ gần nhất"}
      </div>
      {stale && (
        <div className="mt-1 text-[color:var(--ds-warning)]">
          Dữ liệu được đồng bộ cách đây {staleDuration}. Hãy đồng bộ lại để đảm bảo dữ liệu mới nhất.
        </div>
      )}
      <div className="mt-1 flex flex-wrap gap-3">
        {rangeLabel ? <span>Khoảng: {rangeLabel}</span> : null}
        {runAtLabel ? <span>Run: {runAtLabel}</span> : null}
        <span>Thu thập: {fetched.toLocaleString("vi-VN")}</span>
        <span>Thêm mới: {inserted.toLocaleString("vi-VN")}</span>
        <span>Cập nhật: {updated.toLocaleString("vi-VN")}</span>
        <span>Bỏ qua: {skipped.toLocaleString("vi-VN")}</span>
        <span>Tổng: {total.toLocaleString("vi-VN")}</span>
      </div>
    </div>
  );
}
