import React from "react";

const pad2 = (value) => String(value).padStart(2, "0");

function formatDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

function formatDateTime(iso) {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())} ${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/**
 * Dòng dưới thanh công cụ (spec report-page-upgrade design mục 11): kỳ đang xem, giờ cập nhật ECUS
 * (chỉ người đăng nhập) và số tờ khai về muộn sau khi tháng đã chốt.
 */
export function ReportFreshLine({ from, to, loggedIn = false, syncedAt = "", lateCount = 0, lateHref = "" }) {
  const fromText = formatDate(from);
  const toText = formatDate(to);
  const syncedText = loggedIn ? formatDateTime(syncedAt) : "";
  const late = Number(lateCount) > 0 ? Math.floor(Number(lateCount)) : 0;

  if (!(fromText && toText) && !syncedText && !late) return null;

  return (
    <p className="text-xs text-[color:var(--ds-text-muted)] print:hidden">
      {fromText && toText ? <>Kỳ đang xem: {fromText} đến {toText}. </> : null}
      {syncedText ? <>Dữ liệu ECUS cập nhật lúc {syncedText}. </> : null}
      {late ? (
        <>
          Kỳ này có{" "}
          {lateHref ? (
            <a href={lateHref} className="font-medium text-[color:var(--ds-accent)] hover:underline">
              {late} tờ khai về muộn
            </a>
          ) : (
            <span>{late} tờ khai về muộn</span>
          )}{" "}
          sau khi tháng đã chốt.
        </>
      ) : null}
    </p>
  );
}

export default ReportFreshLine;
