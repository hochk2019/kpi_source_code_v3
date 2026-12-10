import React from "react";
import { StatStrip } from "@/components/reporting/shared/StatStrip.jsx";

// R1 — dải số đầu tab Điểm cộng trừ (spec report-adjustments-stats design mục 5):
// cộng/trừ/ròng (kèm % tổng KPI và so với kỳ trước), phiếu đã duyệt (kèm chờ/từ chối + link Duyệt phiếu),
// tỉ lệ từ chối. Thuần hiển thị: mọi tính toán nằm ở adjustmentsStats.js.
// Tỉ lệ (phần trăm) hiển thị 1 số lẻ theo design mục 5, locale vi-VN (dấu phẩy) như formatDecimal của trang.
const rateFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatRate = (value) => rateFormat.format(Number(value || 0));

function signedDelta(value, format) {
  if (!value) return "ngang kỳ trước";
  return `${value > 0 ? "+" : "−"}${format(Math.abs(value))} so với kỳ trước`;
}

export function AdjustmentKeyNumbers({ numbers, pendingHref, formatDecimal, formatInt }) {
  if (!numbers) return null;
  const netTone = numbers.net > 0 ? "up" : numbers.net < 0 ? "down" : undefined;
  const items = [
    {
      key: "positive",
      label: "Điểm cộng",
      value: `+${formatDecimal(numbers.positive)}`,
      tone: "up",
      sub: numbers.delta ? signedDelta(numbers.delta.positive, formatDecimal) : null,
    },
    {
      key: "negative",
      label: "Điểm trừ",
      value: `−${formatDecimal(numbers.negative)}`,
      tone: numbers.negative > 0 ? "down" : undefined,
      sub: numbers.delta ? signedDelta(numbers.delta.negative, formatDecimal) : null,
    },
    {
      key: "net",
      label: "Điểm ròng",
      value: `${numbers.net > 0 ? "+" : numbers.net < 0 ? "−" : ""}${formatDecimal(Math.abs(numbers.net))}`,
      tone: netTone,
      sub: numbers.netShare === null ? null : `${formatRate(numbers.netShare)}% tổng điểm KPI`,
      title: "Điểm cộng trừ điểm trừ của các phiếu đã duyệt trong kỳ",
    },
    {
      key: "count",
      label: "Phiếu đã duyệt",
      value: formatInt(numbers.approvedCount),
      sub: (
        <>
          {formatInt(numbers.pendingCount)} chờ duyệt · {formatInt(numbers.rejectedCount)} từ chối
          {pendingHref && numbers.pendingCount > 0 ? (
            <>
              {" · "}
              <a href={pendingHref} className="text-[color:var(--ds-primary)] underline underline-offset-2">
                Duyệt phiếu
              </a>
            </>
          ) : null}
        </>
      ),
    },
    {
      key: "rejectRate",
      label: "Tỉ lệ từ chối",
      value: numbers.rejectRate === null ? "—" : `${formatRate(numbers.rejectRate)}%`,
      title: "Tỉ lệ phiếu bị từ chối trên tổng phiếu đã xử lý (đã duyệt + từ chối)",
    },
  ];
  return <StatStrip items={items} />;
}

export default AdjustmentKeyNumbers;
