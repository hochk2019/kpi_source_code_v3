// View "Theo doanh nghiệp" kiểu B (spec company-view-redo, mockup.html hướng B): dải 4 số, nhận định
// trong kỳ, danh sách doanh nghiệp có lọc nhanh bên trái, chi tiết doanh nghiệp đang chọn bên phải.
// Ô tìm và lọc "Mới" nằm trên URL do ReportViewer điều phối; doanh nghiệp đang chọn là state cục bộ.

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Layers, Plus, Star, TrendingDown, TrendingUp, User } from "lucide-react";

import { loaiHinhName } from "@/components/reporting/hq/loaiHinhNames.js";
import { comparisonLabel, comparisonRangeText } from "@/components/reporting/shared/comparisonLabel.js";
import { declarationsHref, mstHref } from "./shared/reportLinks.js";
import { StatStrip } from "./shared/StatStrip.jsx";
import {
  COMPANY_FILTERS,
  buildCompanyInsightItems,
  buildCompanyOverview,
  countCompanyFilters,
  filterCompanyOverview,
} from "./companies/companyOverviewModel.js";

const intFormat = new Intl.NumberFormat("vi-VN");
const pointFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]";
const LINK = `whitespace-nowrap rounded text-[13px] text-[color:var(--ds-accent)] underline-offset-2 hover:underline ${FOCUS_RING}`;
const BOX = "min-w-0 rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]";
const LIST_LIMIT = 100;
const FILTER_LABELS = { all: "Tất cả", up: "Tăng", down: "Giảm", fresh: "Mới, quay lại", lost: "Kỳ này chưa có tờ", unassigned: "Chưa gán nhân viên" };
const INSIGHT_ICONS = { up: TrendingUp, down: TrendingDown, lost: AlertTriangle, fresh: Plus, concentration: Layers, ppd: Star, red: AlertTriangle, unassigned: User };
const STATUS_TEXT = { new: "Mới", back: "Quay lại" };
const CHANNELS = [
  { key: "xanh", label: "Xanh", color: "var(--ds-success)" },
  { key: "vang", label: "Vàng", color: "var(--ds-warning)" },
  { key: "do", label: "Đỏ", color: "var(--ds-destructive)" },
];

const dmy = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || "") ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const pct1 = (value) => `${pointFormat.format(Math.round(value * 1000) / 10)}%`;

function Delta({ row }) {
  if (row.status === "new") return <span className="text-xs font-medium text-[color:var(--ds-accent)]">Mới</span>;
  if (row.prevSame === null || row.prevSame === undefined) return null;
  if (row.prevSame === 0) {
    return row.status === "back" ? <span className="text-xs text-[color:var(--ds-text-secondary)]">Quay lại</span> : <span className="text-xs text-[color:var(--ds-text-muted)]">cùng kỳ 0</span>;
  }
  const diff = row.decls - row.prevSame;
  const tone = diff > 0 ? "text-[color:var(--ds-success-text)]" : diff < 0 ? "text-[color:var(--ds-destructive-text)]" : "text-[color:var(--ds-text-muted)]";
  return (
    <span className={`text-xs tabular-nums ${tone}`}>
      {diff > 0 ? "+" : ""}{intFormat.format(diff)} ({diff > 0 ? "+" : ""}{pointFormat.format(Math.round(row.change * 1000) / 10)}%)
    </span>
  );
}

function Bars({ values, highlightLast = false, height = "h-16", label }) {
  const max = Math.max(1, ...values.map((item) => item.value));
  return (
    <div role="img" aria-label={label} className={`flex ${height} items-end gap-0.5 border-b border-[color:var(--ds-border-subtle)]`}>
      {values.map((item, index) => (
        <span
          key={item.key}
          title={`${item.title}: ${intFormat.format(item.value)} tờ`}
          className="flex-1 rounded-t-sm"
          style={{
            height: `${(item.value / max) * 100}%`,
            minHeight: item.value > 0 ? 2 : 0,
            background: highlightLast && index < values.length - 1 ? "var(--ds-chart-5)" : "var(--ds-chart-1)",
            opacity: highlightLast && index < values.length - 1 ? 0.45 : 1,
          }}
        />
      ))}
    </div>
  );
}

function HBars({ items, total, empty }) {
  if (!items.length) return <p className="text-[13px] text-[color:var(--ds-text-muted)]">{empty}</p>;
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)_5rem_2.5rem] items-center gap-x-2 gap-y-1 text-[13px]">
      {items.slice(0, 5).map((item) => (
        <li key={item.key} className="contents">
          <span className="truncate text-[color:var(--ds-text-secondary)]" title={item.label}>{item.label}</span>
          <span className="h-1.5 overflow-hidden rounded-sm bg-[color:var(--ds-surface-muted)]" aria-hidden="true">
            <span className="block h-full bg-[color:var(--ds-chart-2)]" style={{ width: `${total ? (item.decls / total) * 100 : 0}%` }} />
          </span>
          <span className="text-right tabular-nums text-[color:var(--ds-text-primary)]">{intFormat.format(item.decls)}</span>
        </li>
      ))}
    </ul>
  );
}

function periodDays(from, to) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from || "") || !/^\d{4}-\d{2}-\d{2}$/.test(to || "")) return [];
  const days = [];
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= end && days.length < 62; t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}

function CompanyDetail({ row, overview, comparison, from, to, officeNames, canAct }) {
  const headingId = `company-detail-${row.mst || "x"}`;
  if (row.lostOnly) {
    return (
      <section aria-labelledby={headingId} className="grid min-w-0 content-start gap-3 px-4 py-3">
        <div>
          <h3 id={headingId} className="text-base font-semibold text-[color:var(--ds-text-primary)]">{row.name}</h3>
          <p className="text-[13px] text-[color:var(--ds-text-secondary)]">
            <span className="font-mono">{row.mst}</span>{row.agency ? ` — đại lý ${row.agency}` : ""}
          </p>
        </div>
        <p className="text-[13px] text-[color:var(--ds-warning-text)]">
          {`Kỳ trước có ${intFormat.format(row.prevFull)} tờ (cùng kỳ ${intFormat.format(row.prevSame)} tờ), lần cuối ${dmy(row.lastDate)}; kỳ này chưa có tờ nào.`}
        </p>
        <div className="flex flex-wrap gap-3">
          <a className={LINK} href={declarationsHref({ q: row.mst })}>Xem tờ khai</a>
          {canAct ? <a className={LINK} href={mstHref({ q: row.mst })}>Mở Gán MST</a> : null}
        </div>
      </section>
    );
  }
  const dayMap = new Map(row.days.map((item) => [item.date, item.decls]));
  const allDays = periodDays(from, to);
  // Kỳ đang chạy: chỉ vẽ những ngày đã qua (bằng độ dài kỳ so sánh cùng số ngày).
  const elapsed = comparison?.sameDays ? periodDays(comparison.from, comparison.to).length : 0;
  const shownDays = elapsed > 0 ? allDays.slice(0, elapsed) : allDays;
  const channelTotal = row.channels ? CHANNELS.reduce((sum, item) => sum + (row.channels[item.key] || 0), 0) : 0;
  const statusText = STATUS_TEXT[row.status];

  return (
    <section aria-labelledby={headingId} className="grid min-w-0 content-start gap-4 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={headingId} className="text-base font-semibold text-[color:var(--ds-text-primary)]">{row.name}</h3>
          <p className="text-[13px] text-[color:var(--ds-text-secondary)]">
            <span className="font-mono">{row.mst}</span>
            {row.agency ? ` — đại lý ${row.agency}` : ""}
            {statusText ? <span className="font-medium text-[color:var(--ds-accent)]">{` — ${statusText}`}</span> : null}
            {row.status === "back" && row.lastBefore ? ` (lần trước ${dmy(row.lastBefore)})` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a className={LINK} href={declarationsHref({ q: row.mst, from, to })}>Xem tờ khai</a>
          {canAct ? <a className={LINK} href={mstHref({ q: row.mst })}>Mở Gán MST</a> : null}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="min-w-0">
          <dt className="text-xs text-[color:var(--ds-text-muted)]">Tờ khai</dt>
          <dd className="text-lg font-semibold leading-[1.3] tabular-nums text-[color:var(--ds-text-primary)]">{intFormat.format(row.decls)}</dd>
          <dd className="text-xs text-[color:var(--ds-text-muted)]">
            <Delta row={row} />
            {row.prevSame !== null && comparison ? ` so với ${comparisonRangeText(comparison, to)}` : ""}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-[color:var(--ds-text-muted)]">Điểm KPI</dt>
          <dd className="text-lg font-semibold leading-[1.3] tabular-nums text-[color:var(--ds-text-primary)]">{pointFormat.format(row.kpi)}</dd>
          <dd className="text-xs text-[color:var(--ds-text-muted)]">{`${pointFormat.format(row.ppd)} điểm/tờ (chung ${pointFormat.format(overview.totals.ppdAll)})`}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-[color:var(--ds-text-muted)]">Nhập / xuất</dt>
          <dd className="text-lg font-semibold leading-[1.3] tabular-nums text-[color:var(--ds-text-primary)]">{`${intFormat.format(row.imports)} / ${intFormat.format(row.exports)}`}</dd>
          <dd className="text-xs text-[color:var(--ds-text-muted)]">{`${intFormat.format(row.items)} dòng hàng, ${intFormat.format(row.licenses)} giấy phép, ${intFormat.format(row.co)} tờ có C/O`}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-[color:var(--ds-text-muted)]">Tỷ trọng</dt>
          <dd className="text-lg font-semibold leading-[1.3] tabular-nums text-[color:var(--ds-text-primary)]">{pct1(row.share)}</dd>
          <dd className="text-xs text-[color:var(--ds-text-muted)]">{`hạng ${intFormat.format(row.rank)}/${intFormat.format(overview.rows.length)} theo số tờ`}</dd>
        </div>
      </dl>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="grid min-w-0 content-start gap-4">
          <div>
            <h4 className="mb-1.5 text-xs font-semibold text-[color:var(--ds-text-secondary)]">Tờ khai theo ngày</h4>
            <Bars label="Tờ khai theo ngày" values={shownDays.map((date) => ({ key: date, title: dmy(date), value: dayMap.get(date) || 0 }))} />
            <div className="mt-0.5 flex justify-between text-[11px] text-[color:var(--ds-text-muted)]">
              <span>{dmy(shownDays[0])}</span>
              <span>{dmy(shownDays[shownDays.length - 1])}</span>
            </div>
          </div>
          {row.monthly.length ? (
            <div>
              <h4 className="mb-1.5 text-xs font-semibold text-[color:var(--ds-text-secondary)]">12 tháng gần nhất</h4>
              <Bars label="Tờ khai 12 tháng gần nhất" height="h-12" highlightLast values={row.monthly.map((item) => ({ key: item.key, title: `${item.key.slice(5, 7)}/${item.key.slice(0, 4)}`, value: item.decls }))} />
              <div className="mt-0.5 flex justify-between text-[11px] text-[color:var(--ds-text-muted)]">
                <span>{`${row.monthly[0].key.slice(5, 7)}/${row.monthly[0].key.slice(0, 4)}`}</span>
                <span>{`${row.monthly[row.monthly.length - 1].key.slice(5, 7)}/${row.monthly[row.monthly.length - 1].key.slice(0, 4)}`}</span>
              </div>
            </div>
          ) : null}
        </div>
        <div className="grid content-start gap-4">
          <div>
            <h4 className="mb-1.5 text-xs font-semibold text-[color:var(--ds-text-secondary)]">Nhân viên làm</h4>
            <HBars
              items={[...row.staff.map((item) => ({ key: item.name, label: item.name, decls: item.decls })), ...(row.unassigned ? [{ key: "__unassigned", label: "Chưa gán", decls: row.unassigned }] : [])]}
              total={row.decls}
              empty="Chưa gán nhân viên"
            />
          </div>
          {row.channels && channelTotal > 0 ? (
            <div>
              <h4 className="mb-1.5 text-xs font-semibold text-[color:var(--ds-text-secondary)]">Luồng hải quan</h4>
              <div className="flex h-2 overflow-hidden rounded-sm bg-[color:var(--ds-surface-muted)]" aria-hidden="true">
                {CHANNELS.map((item) => (
                  <span key={item.key} style={{ width: `${((row.channels[item.key] || 0) / channelTotal) * 100}%`, background: item.color }} />
                ))}
              </div>
              <p className="mt-1 text-xs text-[color:var(--ds-text-muted)]">
                {CHANNELS.map((item) => `${item.label} ${intFormat.format(row.channels[item.key] || 0)}`).join(", ")}
                {row.channels.chua ? `, chưa rõ ${intFormat.format(row.channels.chua)}` : ""}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <h4 className="mb-1.5 text-xs font-semibold text-[color:var(--ds-text-secondary)]">Loại hình</h4>
          <HBars items={row.types.map((item) => ({ key: item.code, label: `${item.code} ${loaiHinhName(item.code) || ""}`.trim(), decls: item.decls }))} total={row.decls} empty="Chưa có loại hình" />
        </div>
        <div>
          <h4 className="mb-1.5 text-xs font-semibold text-[color:var(--ds-text-secondary)]">Chi cục hải quan</h4>
          <HBars items={row.offices.map((item) => ({ key: item.maHq || "__none", label: item.maHq ? officeNames?.[item.maHq] || item.maHq : "Chưa rõ chi cục", decls: item.decls }))} total={row.decls} empty="Chưa rõ chi cục" />
        </div>
      </div>
    </section>
  );
}

export function ReportCompaniesView({
  reportLoading = false,
  reportError = null,
  staff = [],
  companyInsights = null,
  comparison = null,
  officeNames = {},
  query = "",
  newOnly = false,
  onQueryChange,
  onNewOnlyChange,
  from,
  to,
  canExport = true,
  exporting = false,
  onExport,
  canAct = false,
}) {
  const overview = useMemo(() => buildCompanyOverview({ staff, companyInsights }), [staff, companyInsights]);
  const insights = useMemo(() => buildCompanyInsightItems(overview), [overview]);
  const counts = useMemo(() => countCompanyFilters(overview), [overview]);
  const [filter, setFilter] = useState(newOnly ? "fresh" : "all");
  const [selected, setSelected] = useState("");
  const rows = useMemo(() => filterCompanyOverview(overview, { filter, q: query }), [overview, filter, query]);

  // Từ Tổng quan bấm một doanh nghiệp: q = MST — chọn luôn doanh nghiệp đó.
  useEffect(() => {
    const exact = overview.rows.find((row) => row.mst && row.mst === String(query || "").trim());
    if (exact) setSelected(exact.mst);
  }, [overview, query]);

  const changeFilter = (next) => {
    setFilter(next);
    if ((next === "fresh") !== (filter === "fresh")) onNewOnlyChange?.(next === "fresh");
  };
  const runAction = (action) => {
    if (!action) return;
    if (action.type === "pick") {
      setFilter("all");
      setSelected(action.mst);
    } else changeFilter(action.filter);
  };

  if (reportError) return <p className="text-sm text-[color:var(--ds-text-muted)]">Không tải được dữ liệu báo cáo.</p>;
  if (reportLoading) return <p className="text-sm text-[color:var(--ds-text-muted)]">Đang tải dữ liệu báo cáo…</p>;

  const { totals } = overview;
  const isLost = filter === "lost";
  const current = rows.find((row) => row.mst === selected) || rows[0] || null;
  const maxDecls = Math.max(1, ...rows.map((row) => (isLost ? row.prevFull : row.decls)));
  const countDiff = totals.count - totals.prevCount;
  const stripItems = [
    {
      key: "count",
      label: "Doanh nghiệp có tờ khai",
      value: intFormat.format(totals.count),
      sub: overview.hasComparison ? `${comparisonLabel(comparison, to).replace("So với ", "")}: ${intFormat.format(totals.prevCount)} (${countDiff >= 0 ? "+" : ""}${intFormat.format(countDiff)})` : "trong kỳ",
    },
    {
      key: "fresh",
      label: "Mới và quay lại",
      value: overview.hasComparison ? `${intFormat.format(totals.newCount)} mới · ${intFormat.format(totals.backCount)} quay lại` : `${intFormat.format(totals.newCount)} mới`,
      sub: overview.hasComparison ? "quay lại = cả kỳ trước không có tờ" : "lần đầu có tờ khai",
    },
    {
      key: "lost",
      label: "Kỳ trước có, kỳ này chưa có",
      value: intFormat.format(totals.lostCount),
      sub: `${intFormat.format(totals.lostBig)} doanh nghiệp từng có từ 5 tờ trở lên`,
      tone: totals.lostBig > 0 ? "down" : undefined,
    },
    {
      key: "concentration",
      label: "Độ tập trung",
      value: `${intFormat.format(totals.halfCount)} doanh nghiệp`,
      sub: `làm ra một nửa số tờ; 5 lớn nhất ${pointFormat.format(totals.topFiveShare)}%`,
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="report-companies-view">
      <StatStrip items={stripItems} />

      {insights.length ? (
        <section aria-labelledby="company-insights-title" className={`${BOX} px-4 py-3`}>
          <h3 id="company-insights-title" className="mb-1.5 text-sm font-semibold text-[color:var(--ds-text-primary)]">Nhận định trong kỳ</h3>
          <ul className="grid gap-1.5">
            {insights.map((item) => {
              const Icon = INSIGHT_ICONS[item.kind] || Layers;
              return (
                <li key={item.kind} className="grid grid-cols-[16px_minmax(0,1fr)_auto] items-baseline gap-2 text-[13px] text-[color:var(--ds-text-secondary)]">
                  <Icon size={14} aria-hidden="true" className="translate-y-0.5 text-[color:var(--ds-text-muted)]" />
                  <span>{item.text}</span>
                  {item.action ? (
                    <button type="button" className={LINK} onClick={() => runAction(item.action)}>
                      {item.action.type === "pick" ? "Xem" : "Xem danh sách"}
                    </button>
                  ) : <span />}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className={`${BOX} overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--ds-border-subtle)] px-3 py-2.5">
          <div role="group" aria-label="Lọc doanh nghiệp" className="flex flex-wrap gap-1.5">
            {COMPANY_FILTERS.filter((key) => overview.hasComparison || !["up", "down", "lost"].includes(key)).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => changeFilter(key)}
                className={`h-8 rounded-full border px-3 text-[13px] transition-colors duration-150 ${FOCUS_RING} ${
                  filter === key
                    ? "border-[color:var(--ds-text-primary)] bg-[color:var(--ds-surface-muted)] text-[color:var(--ds-text-primary)]"
                    : "border-[color:var(--ds-border-subtle)] text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]"
                }`}
              >
                {`${FILTER_LABELS[key]} ${intFormat.format(counts[key] ?? 0)}`}
              </button>
            ))}
          </div>
          <span className="flex-1" />
          {canExport ? (
            <button
              type="button"
              disabled={exporting}
              onClick={() => onExport?.(overview)}
              className={`h-8 rounded-[var(--ds-radius-md,8px)] border border-[color:var(--ds-border-subtle)] px-3 text-[13px] font-medium text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)] disabled:opacity-50 ${FOCUS_RING}`}
            >
              {exporting ? "Đang xuất…" : "Xuất Excel"}
            </button>
          ) : null}
        </div>

        <div className="grid lg:grid-cols-[18rem_minmax(0,1fr)]">
          <div className="flex max-h-[20rem] flex-col gap-0.5 overflow-y-auto overscroll-contain border-b border-[color:var(--ds-border-subtle)] p-1.5 lg:max-h-[46rem] lg:border-b-0 lg:border-r">
            <input
              type="search"
              value={query}
              onChange={(event) => onQueryChange?.(event.target.value)}
              placeholder="Tìm doanh nghiệp, MST, nhân viên…"
              aria-label="Tìm doanh nghiệp"
              className="mb-1.5 h-9 w-full shrink-0 rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-3 text-sm text-[color:var(--ds-text-primary)] placeholder:text-[color:var(--ds-text-muted)] focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
            />
            <div role="group" aria-label="Danh sách doanh nghiệp" className="flex shrink-0 flex-col gap-0.5">
              {rows.slice(0, LIST_LIMIT).map((row) => {
                const active = current && row.mst === current.mst;
                const staffName = isLost ? "" : row.staff[0]?.name;
                return (
                  <button
                    key={row.mst || row.name}
                    type="button"
                    aria-pressed={Boolean(active)}
                    onClick={() => setSelected(row.mst)}
                    className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 rounded px-2.5 py-2 text-left transition-colors duration-150 ${FOCUS_RING} ${
                      active ? "bg-[color:var(--ds-surface-muted)]" : "hover:bg-[color:var(--ds-surface-muted)]"
                    }`}
                  >
                    <span className="truncate text-sm font-medium text-[color:var(--ds-text-primary)]" title={row.name}>{row.name}</span>
                    <span className="text-sm tabular-nums text-[color:var(--ds-text-primary)]">{intFormat.format(isLost ? 0 : row.decls)}</span>
                    <span className="col-span-2 min-w-0 truncate text-xs text-[color:var(--ds-text-muted)]">
                      {isLost ? `kỳ trước ${intFormat.format(row.prevFull)} tờ` : (
                        <>
                          <Delta row={row} />
                          {staffName ? ` — ${staffName}` : row.unassigned ? <span className="text-[color:var(--ds-warning-text)]"> — chưa gán</span> : null}
                        </>
                      )}
                    </span>
                    <span className={`col-span-2 h-1 overflow-hidden rounded-sm ${active ? "bg-[color:var(--ds-surface-card)]" : "bg-[color:var(--ds-surface-muted)]"}`} aria-hidden="true">
                      <span className="block h-full bg-[color:var(--ds-chart-1)]" style={{ width: `${((isLost ? row.prevFull : row.decls) / maxDecls) * 100}%` }} />
                    </span>
                  </button>
                );
              })}
              {rows.length > LIST_LIMIT ? (
                <p className="px-2.5 py-1 text-xs text-[color:var(--ds-text-muted)]">{`Còn ${intFormat.format(rows.length - LIST_LIMIT)} doanh nghiệp, gõ tên hoặc MST để tìm.`}</p>
              ) : null}
              {rows.length === 0 ? <p className="px-2.5 py-4 text-sm text-[color:var(--ds-text-muted)]">Không có doanh nghiệp phù hợp.</p> : null}
            </div>
          </div>
          {current ? (
            <CompanyDetail
              row={isLost ? { ...current, lostOnly: true } : current}
              overview={overview}
              comparison={comparison}
              from={from}
              to={to}
              officeNames={officeNames}
              canAct={canAct}
            />
          ) : (
            <p className="px-4 py-8 text-sm text-[color:var(--ds-text-muted)]">Chưa có tờ khai trong kỳ.</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default ReportCompaniesView;
