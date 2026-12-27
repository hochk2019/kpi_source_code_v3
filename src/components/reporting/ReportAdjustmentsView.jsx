// ReportAdjustmentsView — tab "Điểm cộng trừ" của Báo cáo KPI (spec adjustments-tab-redo, ý tưởng B
// Lan chọn 21/12/2026). Dải 4 số + "Nhận định trong kỳ", rồi thẻ hai cột: danh sách nhân viên bên
// trái, chi tiết người đang chọn bên phải (điểm theo ngày, theo loại phiếu, phiếu gần nhất).
// Danh sách đầy đủ từng phiếu nằm ở trang Điểm cộng trừ. Mọi phép tính ở adjustmentsOverview.js.
import React, { useMemo, useState } from "react";
import { AlertTriangle, ArrowUpDown, Building2, Clock, ExternalLink, TrendingUp, User } from "lucide-react";

import { adjustmentsHref, declarationsHref } from "@/components/reporting/shared/reportLinks.js";
import { StatStrip } from "@/components/reporting/shared/StatStrip.jsx";
import { buildAdjustmentsOverview } from "@/components/reporting/adjustments/adjustmentsOverview.js";
import ReportServiceSlips from "@/components/reporting/adjustments/ReportServiceSlips.jsx";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";

const pointFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const rateFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]";
const LINK = `whitespace-nowrap rounded text-[13px] text-[color:var(--ds-accent)] underline-offset-2 hover:underline ${FOCUS_RING}`;
const PLUS_TEXT = "text-[color:var(--ds-success-text)]";
const MINUS_TEXT = "text-[color:var(--ds-destructive-text)]";
const RECENT_LIMIT = 8;
const INSIGHT_ICONS = { topPlus: TrendingUp, staffFault: AlertTriangle, worstRate: User, rankMoves: ArrowUpDown, faultCompany: Building2, pending: Clock };
const STATUS_META = {
  approved: { label: "Đã duyệt", className: PLUS_TEXT },
  pending: { label: "Chờ duyệt", className: "text-[color:var(--ds-warning-text)]" },
  rejected: { label: "Từ chối", className: MINUS_TEXT },
};

const signed = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${pointFormat.format(Math.abs(Number(value) || 0))}`;
const toneOf = (value) => (value > 0 ? PLUS_TEXT : value < 0 ? MINUS_TEXT : "text-[color:var(--ds-text-primary)]");

function formatDate(value) {
  const ts = Date.parse(String(value || ""));
  if (!Number.isFinite(ts)) return "—";
  const date = new Date(ts);
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}

function RankMove({ move }) {
  if (!move) return <span className="text-xs text-[color:var(--ds-text-muted)]">—</span>;
  return (
    <span className={`whitespace-nowrap text-xs tabular-nums ${move > 0 ? PLUS_TEXT : MINUS_TEXT}`} title={move > 0 ? "Lên hạng nhờ phiếu" : "Xuống hạng vì phiếu"}>
      {`${move > 0 ? "▲" : "▼"} ${intFormat.format(Math.abs(move))}`}
    </span>
  );
}

// Thanh ròng hai phía quanh vạch 0: cộng sang phải, trừ sang trái.
function NetBar({ net, max, active }) {
  const width = max ? (Math.abs(net) / max) * 50 : 0;
  return (
    <span aria-hidden="true" className={`relative col-span-2 block h-1 rounded-sm ${active ? "bg-[color:var(--ds-surface-card)]" : "bg-[color:var(--ds-surface-muted)]"}`}>
      <span className="absolute inset-y-[-2px] left-1/2 w-px bg-[color:var(--ds-border-strong)]" />
      {net ? (
        <span
          className={`absolute inset-y-0 rounded-sm ${net > 0 ? "bg-[color:var(--ds-chart-2)]" : "bg-[color:var(--ds-destructive)]"}`}
          style={net > 0 ? { left: "50%", width: `${width}%` } : { right: "50%", width: `${width}%` }}
        />
      ) : null}
    </span>
  );
}

function timelineKeys(unit, from, to, timeline) {
  const valid = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!valid(from) || !valid(to) || from > to) return timeline.map((item) => item.key);
  const keys = [];
  if (unit === "month") {
    let [year, month] = from.slice(0, 7).split("-").map(Number);
    for (let guard = 0; guard < 240; guard += 1) {
      const key = `${year}-${String(month).padStart(2, "0")}`;
      keys.push(key);
      if (key >= to.slice(0, 7)) break;
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }
    return keys;
  }
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  for (let guard = 0; guard < 400 && cursor <= end; guard += 1) {
    keys.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return keys;
}

function bucketLabel(key, unit) {
  const parts = key.split("-");
  return unit === "month" ? `${parts[1]}/${parts[0]}` : `${parts[2]}/${parts[1]}`;
}

function PointsChart({ person, unit, from, to }) {
  const values = new Map(person.timeline.map((item) => [item.key, item.points]));
  const keys = timelineKeys(unit, from, to, person.timeline);
  if (!keys.length) return null;
  const max = Math.max(1, ...keys.map((key) => Math.abs(values.get(key) || 0)));
  const middle = keys[Math.floor((keys.length - 1) / 2)];
  return (
    <div>
      <div className="mb-1 text-xs text-[color:var(--ds-text-muted)]">
        {unit === "month" ? "Điểm theo tháng của phiếu" : "Điểm theo ngày làm dịch vụ hoặc ngày ghi phiếu"}
      </div>
      <div className="flex h-14 items-end gap-[3px] border-b border-[color:var(--ds-border-subtle)]" aria-hidden="true">
        {keys.map((key) => {
          const value = values.get(key) || 0;
          return (
            <span
              key={key}
              title={`${bucketLabel(key, unit)}: ${signed(value)} điểm`}
              className={`block min-h-[2px] flex-1 rounded-t-sm ${value < 0 ? "bg-[color:var(--ds-destructive)]" : "bg-[color:var(--ds-chart-2)]"}`}
              style={{ height: `${(Math.abs(value) / max) * 100}%`, opacity: value ? 1 : 0.25 }}
            />
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[11px] tabular-nums text-[color:var(--ds-text-muted)]">
        <span>{bucketLabel(keys[0], unit)}</span>
        {keys.length > 2 ? <span>{bucketLabel(middle, unit)}</span> : null}
        {keys.length > 1 ? <span>{bucketLabel(keys[keys.length - 1], unit)}</span> : null}
      </div>
      {person.outsideCount > 0 ? (
        <p className="mt-1 text-xs text-[color:var(--ds-text-muted)]">{`${intFormat.format(person.outsideCount)} phiếu ghi ngoài kỳ không vẽ trên biểu đồ.`}</p>
      ) : null}
    </div>
  );
}

function TypeBars({ types }) {
  if (!types.length) return <p className="text-[13px] text-[color:var(--ds-text-muted)]">Chưa có phiếu đã duyệt trong kỳ.</p>;
  const max = Math.max(1, ...types.map((type) => Math.abs(type.points)));
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)_4rem_3.5rem_3.5rem] items-center gap-x-2 gap-y-1 text-[13px] sm:grid-cols-[minmax(0,1fr)_7rem_4rem_4rem]">
      {types.map((type) => (
        <li key={type.key} className="contents">
          <span className="min-w-0 truncate text-[color:var(--ds-text-secondary)]" title={type.label}>
            {type.label}
          </span>
          <span className="h-1.5 overflow-hidden rounded-sm bg-[color:var(--ds-surface-muted)]" aria-hidden="true">
            <span
              className={`block h-full ${type.points < 0 ? "bg-[color:var(--ds-destructive)]" : "bg-[color:var(--ds-chart-2)]"}`}
              style={{ width: `${(Math.abs(type.points) / max) * 100}%` }}
            />
          </span>
          <span className={`text-right tabular-nums ${toneOf(type.points)}`}>{signed(type.points)}</span>
          <span className="whitespace-nowrap text-right text-xs tabular-nums text-[color:var(--ds-text-muted)]">{`${intFormat.format(type.count)} phiếu`}</span>
        </li>
      ))}
    </ul>
  );
}

function PersonDetail({ person, avgErrRate, unit, from, to, pageHref, onSelectStaff }) {
  const headingId = `adj-person-${String(person.key).replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const highError = avgErrRate !== null && person.errRate !== null && person.staffErrors >= 2 && person.errRate > avgErrRate * 2;
  const recent = person.slips.slice(0, RECENT_LIMIT);
  const cells = [
    {
      label: "Điểm ròng",
      value: <span className={toneOf(person.net)}>{signed(person.net)}</span>,
      sub: (
        <>
          <span className={PLUS_TEXT}>{signed(person.plus)}</span>
          {" · "}
          <span className={MINUS_TEXT}>{signed(-person.minus)}</span>
        </>
      ),
    },
    {
      label: "Lỗi / 100 tờ",
      value: <span className={highError ? "text-[color:var(--ds-warning-text)]" : ""}>{person.errRate === null ? "—" : rateFormat.format(person.errRate)}</span>,
      sub: `${intFormat.format(person.staffErrors)} tờ lỗi / ${intFormat.format(person.decls)} tờ${avgErrRate === null ? "" : ` · chung ${rateFormat.format(avgErrRate)}`}`,
    },
    {
      label: "Hạng",
      value: person.rank ?? "—",
      sub: person.move ? `${person.move > 0 ? "lên" : "xuống"} ${intFormat.format(Math.abs(person.move))} bậc nhờ phiếu` : "Phiếu không đổi hạng",
    },
    {
      label: "Phiếu",
      value: intFormat.format(person.slips.length),
      sub: `${intFormat.format(person.pendingCount)} chờ duyệt${person.rejectedCount ? ` · ${intFormat.format(person.rejectedCount)} từ chối` : ""}`,
    },
  ];
  return (
    <section aria-labelledby={headingId} className="grid min-w-0 content-start gap-4 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={headingId} className="text-base font-semibold text-[color:var(--ds-text-primary)]">
          {person.name}
          {person.team ? <span className="ml-1.5 text-[13px] font-normal text-[color:var(--ds-text-muted)]">{person.team}</span> : null}
        </h3>
        {person.inStaffList && onSelectStaff ? (
          <button type="button" onClick={() => onSelectStaff(person.key)} className={LINK}>
            Xem phiếu điểm
          </button>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-0">
        {cells.map((cell, index) => (
          <div key={cell.label} className={`min-w-0 ${index > 0 ? "sm:border-l sm:border-[color:var(--ds-border-subtle)] sm:pl-3" : ""}`}>
            <dt className="text-xs text-[color:var(--ds-text-muted)]">{cell.label}</dt>
            <dd className="text-base font-semibold tabular-nums text-[color:var(--ds-text-primary)]">{cell.value}</dd>
            <dd className="text-xs text-[color:var(--ds-text-muted)]">{cell.sub}</dd>
          </div>
        ))}
      </dl>

      <PointsChart person={person} unit={unit} from={from} to={to} />

      <div>
        <h4 className="mb-1.5 text-xs font-semibold text-[color:var(--ds-text-secondary)]">Theo loại phiếu</h4>
        <TypeBars types={person.types} />
      </div>

      <div className="min-w-0">
        <h4 className="mb-1.5 text-xs font-semibold text-[color:var(--ds-text-secondary)]">Phiếu gần nhất</h4>
        {recent.length ? (
          <div className="overflow-x-auto">
            <table aria-label={`Phiếu gần nhất của ${person.name}`} className="w-full min-w-[32rem] text-[13px]">
              <thead>
                <tr className="border-b border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] text-xs text-[color:var(--ds-text-muted)]">
                  <th className="px-2 py-1.5 text-left font-medium">Ngày</th>
                  <th className="px-2 py-1.5 text-left font-medium">Loại phiếu</th>
                  <th className="px-2 py-1.5 text-right font-medium">Số lượng</th>
                  <th className="px-2 py-1.5 text-right font-medium">Điểm</th>
                  <th className="px-2 py-1.5 text-left font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((slip, index) => {
                  const status = STATUS_META[slip.status] || STATUS_META.pending;
                  const points = Number(slip.totalPoints) || 0;
                  return (
                    <tr key={slip.id || index} className="border-b border-[color:var(--ds-border-subtle)] last:border-0">
                      <td className="whitespace-nowrap px-2 py-1.5 tabular-nums text-[color:var(--ds-text-secondary)]">
                        {slip.serviceDate ? formatDisplayDate(slip.serviceDate) : formatDate(slip.createdAt)}
                      </td>
                      <td className="max-w-[18rem] truncate px-2 py-1.5 text-[color:var(--ds-text-primary)]" title={slip.note || slip.label || undefined}>
                        {slip.label || slip.category || "—"}
                        {slip.customerName && (
                          <span className="block truncate text-xs text-ds-text-secondary" title={[slip.customerName, slip.customerTaxCode].filter(Boolean).join(" · ")}>
                            Bên thuê {slip.customerName}
                          </span>
                        )}
                        {slip.beneficiaryTaxCode && (
                          <span className="block truncate text-xs text-ds-text-secondary" title={[slip.beneficiaryName, slip.beneficiaryTaxCode].filter(Boolean).join(" · ")}>
                            Doanh nghiệp được phục vụ {slip.beneficiaryName || slip.beneficiaryTaxCode}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{intFormat.format(Number(slip.quantity) || 0)}</td>
                      <td className={`px-2 py-1.5 text-right tabular-nums ${toneOf(points)}`}>{signed(points)}</td>
                      <td className={`whitespace-nowrap px-2 py-1.5 text-xs ${status.className}`}>{status.label}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-[13px] text-[color:var(--ds-text-muted)]">Chưa có phiếu nào trong kỳ.</p>
        )}
        {person.slips.length > RECENT_LIMIT && pageHref ? (
          <p className="mt-1 text-xs text-[color:var(--ds-text-muted)]">
            {`và ${intFormat.format(person.slips.length - RECENT_LIMIT)} phiếu khác · `}
            <a href={pageHref} className={LINK}>
              Xem tất cả ở trang Điểm cộng trừ
            </a>
          </p>
        ) : null}
      </div>
    </section>
  );
}

export function ReportAdjustmentsView({ adjustmentsReport, reportRange = null, staffList = [], summaryKpi = 0, onNavigate, onSelectStaff, now = undefined }) {
  const overview = useMemo(
    () => buildAdjustmentsOverview({ list: adjustmentsReport?.list, staffList, range: reportRange, summaryKpi, now }),
    [adjustmentsReport, staffList, reportRange, summaryKpi, now],
  );
  // Người đang chọn là state cục bộ (D2): mặc định người đầu danh sách.
  const [selected, setSelected] = useState(null);
  const from = reportRange?.from;
  const to = reportRange?.to;
  const pageHref = typeof onNavigate === "function" ? adjustmentsHref({ from, to }) : null;
  const pendingHref = adjustmentsHref({ from, to, status: "pending" });
  const { strip, insights, people, avgErrRate, timelineUnit } = overview;
  const slipCount = strip.approvedCount + strip.pendingCount + strip.rejectedCount;

  const pageLink = pageHref ? (
    <p className="text-xs text-[color:var(--ds-text-muted)]">
      {"Danh sách từng phiếu nằm ở trang Điểm cộng trừ. "}
      <a href={pageHref} className={`inline-flex items-center gap-1 ${LINK}`}>
        <ExternalLink size={12} aria-hidden="true" />
        Mở trang Điểm cộng trừ
      </a>
    </p>
  ) : null;

  if (slipCount === 0) {
    return (
      <div className="flex flex-col gap-3" data-testid="report-adjustments-view">
        <p className="px-2 py-8 text-center text-sm text-[color:var(--ds-text-secondary)]">Chưa có phiếu nào trong kỳ</p>
        {pageLink}
      </div>
    );
  }

  const current = people.find((person) => person.key === selected) || people[0];
  const maxNet = Math.max(0, ...people.map((person) => Math.abs(person.net)));
  const stripItems = [
    { key: "plus", label: "Điểm cộng", value: signed(strip.positive), tone: strip.positive ? "up" : undefined, sub: `${intFormat.format(strip.positiveCount)} phiếu đã duyệt` },
    { key: "minus", label: "Điểm trừ", value: signed(-strip.negative), tone: strip.negative ? "down" : undefined, sub: `${intFormat.format(strip.negativeCount)} phiếu đã duyệt` },
    {
      key: "net",
      label: "Điểm ròng",
      value: signed(strip.net),
      sub: strip.netShare === null ? undefined : `${rateFormat.format(strip.netShare)}% tổng điểm KPI của kỳ`,
    },
    {
      key: "pending",
      label: "Chờ duyệt",
      value: intFormat.format(strip.pendingCount),
      sub: (
        <>
          {`${intFormat.format(strip.rejectedCount)} từ chối`}
          {strip.pendingCount > 0 ? (
            <>
              {" · "}
              <a href={pendingHref} className={LINK}>
                Duyệt phiếu
              </a>
            </>
          ) : null}
        </>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-3" data-testid="report-adjustments-view">
      <StatStrip items={stripItems} />
      <ReportServiceSlips slips={adjustmentsReport?.list} range={reportRange} />

      {insights.length ? (
        <section
          aria-labelledby="adj-insights-title"
          className="rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3"
        >
          <h3 id="adj-insights-title" className="mb-1.5 text-sm font-semibold text-[color:var(--ds-text-primary)]">
            Nhận định trong kỳ
          </h3>
          <ul className="grid gap-1.5">
            {insights.map((item) => {
              const Icon = INSIGHT_ICONS[item.kind] || TrendingUp;
              let action = <span />;
              if (item.kind === "worstRate") {
                action = (
                  <button type="button" onClick={() => setSelected(item.staffKey)} className={LINK}>
                    Xem nhân viên
                  </button>
                );
              } else if (item.kind === "faultCompany") {
                action = (
                  <a href={declarationsHref({ from, to, q: item.taxCode || item.name })} className={LINK}>
                    Xem tờ khai
                  </a>
                );
              } else if (item.kind === "pending") {
                action = (
                  <a href={pendingHref} className={LINK}>
                    Duyệt phiếu
                  </a>
                );
              }
              return (
                <li key={item.kind} className="grid grid-cols-[16px_minmax(0,1fr)_auto] items-baseline gap-2 text-[13px] text-[color:var(--ds-text-secondary)]">
                  <Icon size={14} aria-hidden="true" className="translate-y-0.5 text-[color:var(--ds-text-muted)]" />
                  <span>{item.text}</span>
                  {action}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className="grid overflow-hidden rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div
          role="group"
          aria-label="Nhân viên"
          className="flex max-h-[18rem] flex-col gap-0.5 overflow-y-auto overscroll-contain border-b border-[color:var(--ds-border-subtle)] p-1.5 lg:max-h-[44rem] lg:border-b-0 lg:border-r"
        >
          {people.map((person) => {
            const active = person === current;
            const slips = person.slips.length;
            return (
              <button
                key={person.key}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(person.key)}
                className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 rounded px-2.5 py-2 text-left transition-colors duration-150 ${FOCUS_RING} ${
                  active ? "bg-[color:var(--ds-surface-muted)]" : "hover:bg-[color:var(--ds-surface-muted)]"
                }`}
              >
                <span className="truncate text-sm font-medium text-[color:var(--ds-text-primary)]" title={person.name}>
                  {person.name}
                </span>
                <span className={`text-sm tabular-nums ${toneOf(person.net)}`}>{signed(person.net)}</span>
                <span className="min-w-0 truncate text-xs text-[color:var(--ds-text-muted)]">
                  {`${person.team ? `${person.team} · ` : ""}${intFormat.format(slips)} phiếu`}
                  {person.pendingCount ? <span className="text-[color:var(--ds-warning-text)]">{` · ${intFormat.format(person.pendingCount)} chờ`}</span> : null}
                </span>
                <RankMove move={person.move} />
                <NetBar net={person.net} max={maxNet} active={active} />
              </button>
            );
          })}
        </div>

        <PersonDetail
          person={current}
          avgErrRate={avgErrRate}
          unit={timelineUnit}
          from={from}
          to={to}
          pageHref={pageHref}
          onSelectStaff={onSelectStaff}
        />
      </div>

      {pageLink}
    </div>
  );
}

export default ReportAdjustmentsView;
