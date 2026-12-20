import { METRIC_TIP as copy, fillCopy } from "../teamRosterCopy.js";

const fmtInt = new Intl.NumberFormat("vi-VN");
const fmtPoint = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const num = (value, point) => (point ? fmtPoint.format(value) : fmtInt.format(value));

const deltaOf = (current, previous, point) => {
  const raw = current - previous;
  return point ? Math.round(raw * 10) / 10 : raw;
};

/** Tooltip chỉ số: tháng này, tháng trước, mức tăng giảm. Tháng trước thiếu thì chỉ còn tháng này. */
export function metricTip({ months, current, previous, point = false }) {
  if (!Number.isFinite(current)) return undefined;
  const lines = [
    fillCopy(point ? copy.currentKpi : copy.currentDecls, { m: months.cur, n: num(current, point) }),
  ];
  if (!Number.isFinite(previous)) return lines[0];
  lines.push(fillCopy(point ? copy.prevKpi : copy.prevDecls, { p: months.prev, n: num(previous, point) }));
  const delta = deltaOf(current, previous, point);
  if (delta === 0) {
    lines.push(fillCopy(point ? copy.sameKpi : copy.sameDecls, { p: months.prev }));
  } else if (delta > 0) {
    lines.push(fillCopy(point ? copy.upKpi : copy.upDecls, { n: num(delta, point), p: months.prev }));
  } else {
    lines.push(fillCopy(point ? copy.downKpi : copy.downDecls, { n: num(Math.abs(delta), point), p: months.prev }));
  }
  return lines.join("\n");
}
