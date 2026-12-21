// ReportHqView — view "Theo hai quan" (spec hq-view-upgrade, y tuong B Lan chon 20/12/2026).
// Dai 4 so + khung "Nhan dinh trong ky", roi the hai cot: danh sach chi cuc ben trai, chi tiet chi cuc
// dang chon ben phai (so cung ky, nhap/xuat, KPI, nhan vien, doanh nghiep, bieu do theo ngay/thang,
// loai hinh co ten). Khong co cot loi/diem tru: quyet dinh D2 cua spec hq-office-stats van giu.
import { useMemo, useState } from "react";
import { AlertTriangle, Layers, TrendingDown, TrendingUp, User } from "lucide-react";

import { declarationsHref } from "@/components/reporting/shared/reportLinks.js";
import { StatStrip } from "@/components/reporting/shared/StatStrip.jsx";
import { comparisonLabel } from "@/components/reporting/shared/comparisonLabel.js";
import { loaiHinhName } from "@/components/reporting/hq/loaiHinhNames.js";
import { assignLoaiHinhColors } from "@/components/reporting/overview/officeFingerprint.js";
import { buildHqOverview, hasPseudoOffice } from "./hqViewModel.js";

const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const kpiFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 0, maximumFractionDigits: 1 });
const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]";
const LOAI_HINH_LIMIT = 8;
const INSIGHT_ICONS = { up: TrendingUp, down: TrendingDown, dependent: User, noStaffAll: AlertTriangle, noStaff: AlertTriangle, gone: Layers };

// Cua so ky truoc — cung cong thuc previousPeriodRange cua domain (khoang lien truoc, cung so ngay).
function previousWindowLabel(from, to) {
  const valid = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!valid(from) || !valid(to) || from > to) return "";
  const day = 24 * 60 * 60 * 1000;
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  const prevEnd = new Date(start - day);
  const prevStart = new Date(start - (end - start + day));
  // Kỳ trước khác năm với kỳ đang xem thì ghi đủ năm để khỏi hiểu nhầm (vd kỳ 12 tháng).
  const withYear = prevEnd.getUTCFullYear() !== Number(to.slice(0, 4));
  const fmt = (date) => {
    const short = `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    return withYear ? `${short}/${date.getUTCFullYear()}` : short;
  };
  return `${fmt(prevStart)}–${fmt(prevEnd)}`;
}

function percent(ratio) {
  return `${intFormat.format(Math.round(Math.abs(Number(ratio) || 0) * 100))}%`;
}

function ChangeBadge({ change }) {
  if (change === null || change === undefined) {
    return <span className="text-xs text-[color:var(--ds-text-muted)]">mới</span>;
  }
  if (Math.round(change * 100) === 0) {
    return <span className="text-xs tabular-nums text-[color:var(--ds-text-muted)]">0%</span>;
  }
  const up = change > 0;
  return (
    <span className={`whitespace-nowrap text-xs tabular-nums ${up ? "text-[color:var(--ds-success-text)]" : "text-[color:var(--ds-destructive-text)]"}`}>
      {`${up ? "▲" : "▼"} ${percent(change)}`}
    </span>
  );
}

function DependentFlag() {
  return (
    <span
      className="ml-1.5 inline-block rounded px-1.5 text-[11px] font-medium text-[color:var(--ds-warning-text)] bg-[color:var(--ds-warning-soft)]"
      title="Một nhân viên khai từ 80% số tờ đã gán tại chi cục"
    >
      Phụ thuộc 1 người
    </span>
  );
}

// Moc thoi gian day du cua ky (o trong = 0): theo ngay khi ky <= 62 ngay, theo thang khi dai hon.
function buildTimelineBuckets(timeline, unit, from, to) {
  const counts = new Map((Array.isArray(timeline) ? timeline : []).map((item) => [item.key, Number(item.decls) || 0]));
  const keys = [];
  const valid = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (valid(from) && valid(to) && from <= to) {
    if (unit === "month") {
      let [year, month] = from.slice(0, 7).split("-").map(Number);
      const last = to.slice(0, 7);
      for (let guard = 0; guard < 240; guard += 1) {
        const key = `${year}-${String(month).padStart(2, "0")}`;
        keys.push(key);
        if (key >= last) break;
        month += 1;
        if (month > 12) {
          month = 1;
          year += 1;
        }
      }
    } else {
      const cursor = new Date(`${from}T00:00:00Z`);
      const end = new Date(`${to}T00:00:00Z`);
      for (let guard = 0; guard < 400 && cursor <= end; guard += 1) {
        keys.push(cursor.toISOString().slice(0, 10));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
    }
  } else {
    keys.push(...[...counts.keys()].sort());
  }
  return keys.map((key) => ({ key, decls: counts.get(key) || 0 }));
}

function bucketLabel(key, unit) {
  if (unit === "month") {
    const [year, month] = key.split("-");
    return `${month}/${year}`;
  }
  const [, month, day] = key.split("-");
  return `${day}/${month}`;
}

function TimelineChart({ timeline, unit, from, to }) {
  const buckets = buildTimelineBuckets(timeline, unit, from, to);
  if (buckets.length === 0) return null;
  const max = Math.max(1, ...buckets.map((item) => item.decls));
  const middle = buckets[Math.floor((buckets.length - 1) / 2)];
  return (
    <div>
      <div className="mb-1 text-xs text-[color:var(--ds-text-muted)]">{unit === "month" ? "Tờ khai theo tháng" : "Tờ khai theo ngày"}</div>
      <div className="flex h-16 items-end gap-[3px] border-b border-[color:var(--ds-border-subtle)]" aria-hidden="true">
        {buckets.map((item) => (
          <span
            key={item.key}
            title={`${bucketLabel(item.key, unit)}: ${intFormat.format(item.decls)} tờ`}
            className="block min-h-[2px] flex-1 rounded-t-sm bg-[color:var(--ds-chart-1)]"
            style={{ height: `${(item.decls / max) * 100}%`, opacity: item.decls ? 1 : 0.25 }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] tabular-nums text-[color:var(--ds-text-muted)]">
        <span>{bucketLabel(buckets[0].key, unit)}</span>
        {buckets.length > 2 ? <span>{bucketLabel(middle.key, unit)}</span> : null}
        {buckets.length > 1 ? <span>{bucketLabel(buckets[buckets.length - 1].key, unit)}</span> : null}
      </div>
    </div>
  );
}

function BarList({ title, items }) {
  const max = Math.max(1, ...items.map((item) => item.decls));
  return (
    <div className="min-w-0">
      <h4 className="mb-1.5 text-xs font-semibold text-[color:var(--ds-text-secondary)]">{title}</h4>
      <ul className="grid grid-cols-[minmax(0,1fr)_5rem_2.5rem] items-center gap-x-2 gap-y-1 text-[13px]">
        {items.map((item) => (
          <li key={item.key} className="contents">
            <span className="min-w-0 truncate" title={item.title}>
              {item.label}
            </span>
            <span className="h-1.5 overflow-hidden rounded-sm bg-[color:var(--ds-surface-muted)]" aria-hidden="true">
              <span className="block h-full" style={{ width: `${(item.decls / max) * 100}%`, backgroundColor: item.color }} />
            </span>
            <span className="text-right tabular-nums text-[color:var(--ds-text-primary)]">{intFormat.format(item.decls)}</span>
          </li>
        ))}
      </ul>
      {items.more ? <p className="mt-1 text-xs text-[color:var(--ds-text-muted)]">{items.more}</p> : null}
    </div>
  );
}

function OfficeDetail({ row, colors, timelineUnit, from, to, onSelectStaff }) {
  const headingId = `hq-office-${row.maHq || "none"}`;
  const loaiHinh = (Array.isArray(row.loaiHinh) ? row.loaiHinh : []).slice(0, LOAI_HINH_LIMIT).map((item) => ({
    key: item.code,
    label: (
      <>
        <span className="font-mono text-xs text-[color:var(--ds-text-primary)]">{item.code}</span>
        <span className="text-[color:var(--ds-text-secondary)]">{` · ${loaiHinhName(item.code)}`}</span>
      </>
    ),
    title: `${item.code} · ${loaiHinhName(item.code)}`,
    decls: Number(item.decls) || 0,
    color: `var(--ds-chart-${colors?.[item.code] || 5})`,
  }));
  const loaiHinhTotal = Array.isArray(row.loaiHinh) ? row.loaiHinh.length : 0;
  if (loaiHinhTotal > LOAI_HINH_LIMIT) loaiHinh.more = `và ${intFormat.format(loaiHinhTotal - LOAI_HINH_LIMIT)} loại hình khác`;

  const staff = row.staff.map((person) => ({
    key: person.staffKey,
    label: (
      <button
        type="button"
        onClick={() => onSelectStaff?.({ key: person.staffKey, name: person.staffName })}
        className={`rounded text-left text-[color:var(--ds-accent)] underline-offset-2 hover:underline ${FOCUS_RING}`}
      >
        {person.staffName}
      </button>
    ),
    title: person.staffName,
    decls: Number(person.decls) || 0,
    color: "var(--ds-chart-2)",
  }));
  if (row.unassigned > 0) {
    staff.push({
      key: "__unassigned__",
      label: <span className="text-[color:var(--ds-warning-text)]">Chưa gán nhân viên</span>,
      title: "Chưa gán nhân viên",
      decls: row.unassigned,
      color: "var(--ds-warning-text)",
    });
  }

  const companies = (Array.isArray(row.topCompanies) ? row.topCompanies : []).map((company) => ({
    key: company.mst || company.name,
    label: <span className="text-[color:var(--ds-text-secondary)]">{company.name || company.mst}</span>,
    title: company.mst ? `${company.name} · ${company.mst}` : company.name,
    decls: Number(company.decls) || 0,
    color: "var(--ds-chart-4)",
  }));

  const cells = [
    {
      label: "Tờ khai",
      value: intFormat.format(row.decls),
      sub: row.prevDecls > 0 ? (
        <>
          <ChangeBadge change={row.change} /> <span>{`kỳ trước ${intFormat.format(row.prevDecls)}`}</span>
        </>
      ) : (
        "Kỳ trước chưa có tờ"
      ),
    },
    { label: "Nhập / Xuất", value: `${intFormat.format(row.imports || 0)} / ${intFormat.format(row.exports || 0)}` },
    { label: "Điểm KPI", value: kpiFormat.format(Number(row.kpi) || 0) },
    {
      label: "Nhân viên",
      value: intFormat.format(row.staff.length),
      sub: row.unassigned > 0 ? `${intFormat.format(row.unassigned)} tờ chưa gán` : "Đã gán hết",
    },
    { label: "Doanh nghiệp", value: intFormat.format(row.companyCount || 0) },
  ];

  return (
    <section aria-labelledby={headingId} className="grid min-w-0 content-start gap-4 px-4 py-3">
      <h3 id={headingId} className="text-base font-semibold text-[color:var(--ds-text-primary)]">
        {row.name}
        {row.maHq ? <span className="ml-1.5 font-mono text-xs font-normal text-[color:var(--ds-text-muted)]">{row.maHq}</span> : null}
        {row.dependent ? <DependentFlag /> : null}
      </h3>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-0">
        {cells.map((cell, index) => (
          <div key={cell.label} className={`min-w-0 ${index > 0 ? "sm:border-l sm:border-[color:var(--ds-border-subtle)] sm:pl-3" : ""}`}>
            <dt className="text-xs text-[color:var(--ds-text-muted)]">{cell.label}</dt>
            <dd className="text-base font-semibold tabular-nums text-[color:var(--ds-text-primary)]">{cell.value}</dd>
            {cell.sub ? <dd className="text-xs text-[color:var(--ds-text-muted)]">{cell.sub}</dd> : null}
          </div>
        ))}
      </dl>

      <TimelineChart timeline={row.timeline} unit={timelineUnit} from={from} to={to} />

      <div className="grid gap-5 md:grid-cols-3">
        <BarList title={`Loại hình (${intFormat.format(loaiHinhTotal)})`} items={loaiHinh} />
        <BarList
          title={`Nhân viên (${intFormat.format(row.staff.length)}${row.unassigned > 0 ? " + chưa gán" : ""})`}
          items={staff}
        />
        <BarList title={`Doanh nghiệp nhiều tờ nhất (${intFormat.format(row.companyCount || 0)})`} items={companies} />
      </div>

      <a
        href={declarationsHref({ from, to, hq: row.maHq === "" ? "__none__" : row.maHq })}
        className={`justify-self-start rounded text-[13px] text-[color:var(--ds-accent)] underline-offset-2 hover:underline ${FOCUS_RING}`}
      >
        {`Xem ${intFormat.format(row.decls)} tờ khai tại ${row.name}`}
      </a>
    </section>
  );
}

// Skeleton loading khop layout cuoi: dai 4 so + the hai cot.
function HqSkeleton() {
  const pulse = "animate-pulse rounded bg-[color:var(--ds-surface-muted)]";
  return (
    <div className="flex flex-col gap-3" data-testid="hq-skeleton" aria-hidden="true">
      <span className="sr-only">Đang tải dữ liệu báo cáo…</span>
      <div
        data-testid="hq-skeleton-strip"
        className="flex flex-wrap rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]"
      >
        {[0, 1, 2, 3].map((cell) => (
          <div key={cell} className="min-w-[8rem] flex-1 border-l border-[color:var(--ds-border-subtle)] px-4 py-3 first:border-l-0">
            <div className={`h-3 w-20 ${pulse}`} />
            <div className={`mt-1.5 h-5 w-28 ${pulse}`} />
          </div>
        ))}
      </div>
      <div
        data-testid="hq-skeleton-table"
        className="grid gap-3 rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-3 lg:grid-cols-[18rem_minmax(0,1fr)]"
      >
        <div className="grid gap-2">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className={`h-9 ${pulse}`} />
          ))}
        </div>
        <div className="grid content-start gap-2">
          <div className={`h-5 w-48 ${pulse}`} />
          <div className={`h-16 ${pulse}`} />
          <div className={`h-24 ${pulse}`} />
        </div>
      </div>
    </div>
  );
}

export function ReportHqView({
  reportLoading,
  reportError,
  offices,
  previousOnly = [],
  timelineUnit = "day",
  comparison = null,
  from,
  to,
  onSelectStaff,
  onRetry,
}) {
  const overview = useMemo(() => buildHqOverview({ offices, previousOnly }), [offices, previousOnly]);
  const colors = useMemo(() => assignLoaiHinhColors(Array.isArray(offices) ? offices : []), [offices]);
  const showFootnote = useMemo(() => hasPseudoOffice(offices), [offices]);
  // Chi cuc dang chon la state cuc bo (design T4): mac dinh chi cuc nhieu to nhat.
  const [selected, setSelected] = useState(null);

  if (reportLoading) {
    return <HqSkeleton />;
  }
  if (reportError) {
    return (
      <div className="flex flex-col items-center gap-3 px-2 py-8">
        <p className="text-center text-sm text-[color:var(--ds-destructive)]">{reportError}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={() => onRetry()}
            className={`rounded-md border border-[color:var(--ds-border-subtle)] px-3 py-1.5 text-sm text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)] ${FOCUS_RING}`}
          >
            Thử lại
          </button>
        ) : null}
      </div>
    );
  }

  const { rows, strip, insights } = overview;
  if (rows.length === 0) {
    return (
      <div data-testid="report-hq-view" className="flex flex-col gap-4">
        <p className="px-2 py-8 text-center text-sm text-[color:var(--ds-text-secondary)]">Chưa có tờ khai trong kỳ</p>
      </div>
    );
  }

  const current = rows.find((row) => row.maHq === selected) || rows[0];
  const maxDecls = rows[0].decls || 1;
  const totalChange = strip.prevTotal > 0 ? (strip.totalDecls - strip.prevTotal) / strip.prevTotal : null;
  // spec company-view-redo T1: kỳ so sánh do máy chủ tính (cùng số ngày khi kỳ chưa hết); bản cũ không có thì tự tính.
  const prevWindow = comparison ? "" : previousWindowLabel(from, to);
  const changeLabel = comparison ? comparisonLabel(comparison, to) : prevWindow ? `So với kỳ trước (${prevWindow})` : "So với kỳ trước";
  const stripItems = [
    { key: "decls", label: "Tờ khai trong kỳ", value: intFormat.format(strip.totalDecls), sub: `tại ${intFormat.format(strip.officeCount)} chi cục` },
    {
      key: "change",
      label: changeLabel,
      value: totalChange === null ? "—" : `${totalChange >= 0 ? "▲" : "▼"} ${percent(totalChange)}`,
      tone: totalChange === null ? undefined : totalChange >= 0 ? "up" : "down",
      sub: totalChange === null ? "Kỳ trước chưa có tờ" : `${intFormat.format(strip.prevTotal)} → ${intFormat.format(strip.totalDecls)} tờ`,
    },
    {
      key: "top3",
      label: "3 chi cục lớn nhất",
      value: percent(strip.top3Share),
      sub: strip.top3Names.map((name) => name.replace(/^HQ /, "")).join(", "),
      title: strip.top3Names.join(", "),
    },
    {
      key: "unassigned",
      label: "Chưa gán nhân viên",
      value: intFormat.format(strip.unassignedDecls),
      sub: `tờ khai ở ${intFormat.format(strip.unassignedOffices)} chi cục`,
    },
  ];

  return (
    <div className="flex flex-col gap-3" data-testid="report-hq-view">
      <StatStrip items={stripItems} />

      {insights.length ? (
        <section
          aria-labelledby="hq-insights-title"
          className="rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3"
        >
          <h3 id="hq-insights-title" className="mb-1.5 text-sm font-semibold text-[color:var(--ds-text-primary)]">
            Nhận định trong kỳ
          </h3>
          <ul className="grid gap-1.5">
            {insights.map((item) => {
              const Icon = INSIGHT_ICONS[item.kind] || Layers;
              return (
                <li key={item.kind} className="grid grid-cols-[16px_minmax(0,1fr)_auto] items-baseline gap-2 text-[13px] text-[color:var(--ds-text-secondary)]">
                  <Icon size={14} aria-hidden="true" className="translate-y-0.5 text-[color:var(--ds-text-muted)]" />
                  <span>{item.text}</span>
                  {item.action === "select" ? (
                    <button
                      type="button"
                      onClick={() => setSelected(item.maHq)}
                      className={`whitespace-nowrap rounded text-[13px] text-[color:var(--ds-accent)] underline-offset-2 hover:underline ${FOCUS_RING}`}
                    >
                      Xem chi cục
                    </button>
                  ) : item.action === "noStaff" ? (
                    <a
                      href={declarationsHref({ from, to, hq: item.maHq === "" ? "__none__" : item.maHq, flags: "noStaff" })}
                      className={`whitespace-nowrap rounded text-[13px] text-[color:var(--ds-accent)] underline-offset-2 hover:underline ${FOCUS_RING}`}
                    >
                      Xem tờ khai chưa gán
                    </a>
                  ) : (
                    <span />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className="grid overflow-hidden rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div
          role="group"
          aria-label="Chi cục"
          className="flex max-h-[18rem] flex-col gap-0.5 overflow-y-auto overscroll-contain border-b border-[color:var(--ds-border-subtle)] p-1.5 lg:max-h-[40rem] lg:border-b-0 lg:border-r"
        >
          {rows.map((row) => {
            const active = row === current;
            return (
              <button
                key={row.maHq || "__none__"}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(row.maHq)}
                className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 rounded px-2.5 py-2 text-left transition-colors duration-150 ${FOCUS_RING} ${
                  active ? "bg-[color:var(--ds-surface-muted)]" : "hover:bg-[color:var(--ds-surface-muted)]"
                }`}
              >
                <span className="truncate text-sm font-medium text-[color:var(--ds-text-primary)]" title={row.name}>
                  {row.name}
                </span>
                <span className="text-sm tabular-nums text-[color:var(--ds-text-primary)]">{intFormat.format(row.decls)}</span>
                <span className="min-w-0 truncate text-xs">
                  <span className="font-mono text-[color:var(--ds-text-muted)]">{row.maHq || "—"}</span>
                  {row.dependent ? <span className="text-[color:var(--ds-warning-text)]"> · phụ thuộc 1 người</span> : null}
                </span>
                <ChangeBadge change={row.change} />
                <span
                  className={`col-span-2 h-1 overflow-hidden rounded-sm ${active ? "bg-[color:var(--ds-surface-card)]" : "bg-[color:var(--ds-surface-muted)]"}`}
                  aria-hidden="true"
                >
                  <span className="block h-full bg-[color:var(--ds-chart-1)]" style={{ width: `${(row.decls / maxDecls) * 100}%` }} />
                </span>
              </button>
            );
          })}
        </div>

        <OfficeDetail row={current} colors={colors} timelineUnit={timelineUnit} from={from} to={to} onSelectStaff={onSelectStaff} />
      </div>

      {showFootnote ? (
        <p className="text-xs text-[color:var(--ds-text-muted)]">
          Thống kê cơ quan hải quan chỉ tính tờ khai lưu từ khi tính năng ra mắt; tờ khai cũ chưa có dữ liệu chi cục.
        </p>
      ) : null}
    </div>
  );
}

export default ReportHqView;
