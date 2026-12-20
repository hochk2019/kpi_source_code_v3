import React from "react";

const pad2 = (value) => String(value).padStart(2, "0");

function formatDateTime(iso) {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())} ${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/**
 * Dòng dưới thanh công cụ: giờ cập nhật ECUS (chỉ người đăng nhập) và số tờ khai về muộn
 * sau khi tháng đã chốt. Kỳ đang xem đã nằm ở hai ô Từ / Đến.
 */
export function ReportFreshLine({ loggedIn = false, syncedAt = "", lateCount = 0, lateHref = "" }) {
  const syncedText = loggedIn ? formatDateTime(syncedAt) : "";
  const late = Number(lateCount) > 0 ? Math.floor(Number(lateCount)) : 0;

  if (!syncedText && !late) return null;

  return (
    <p className="text-xs text-[color:var(--ds-text-muted)] print:hidden">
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
