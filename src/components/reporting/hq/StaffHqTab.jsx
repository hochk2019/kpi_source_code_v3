import React, { useEffect, useState } from "react";

import {
  formatDecimal as fallbackFormatDecimal,
  formatInt as fallbackFormatInt,
} from "@/components/reporting/reportingDetailUtils.js";
import { StatStrip } from "@/components/reporting/shared/StatStrip.jsx";
import { declarationsHref } from "@/components/reporting/shared/reportLinks.js";
import { loaiHinhName } from "@/components/reporting/hq/loaiHinhNames.js";

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]";

function percent(formatInt, ratio) {
  return `${formatInt(Math.round((Number(ratio) || 0) * 100))}%`;
}

function DetailCell({ label, value, sub, first = false }) {
  return (
    <div className={`min-w-0 ${first ? "" : "sm:border-l sm:border-[color:var(--ds-border-subtle)] sm:pl-3"}`}>
      <div className="text-xs text-[color:var(--ds-text-muted)]">{label}</div>
      <div className="text-base font-semibold tabular-nums text-[color:var(--ds-text-primary)]">{value}</div>
      {sub ? <div className="text-xs text-[color:var(--ds-text-muted)]">{sub}</div> : null}
    </div>
  );
}

function OfficeDetail({ office, model, staff, from, to, countOnly, formatInt, formatDecimal }) {
  const headingId = `staff-hq-office-${office.maHq || "none"}`;
  const topDecls = office.loaiHinh[0]?.decls || 1;
  return (
    <section aria-labelledby={headingId} className="min-w-0 px-4 py-3">
      <h3 id={headingId} className="text-base font-semibold text-[color:var(--ds-text-primary)]">
        {office.name}
      </h3>
      {office.maHq && office.maHq !== office.name ? (
        <p className="font-mono text-xs text-[color:var(--ds-text-secondary)]">{office.maHq}</p>
      ) : null}

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-0">
        <DetailCell
          first
          label="Tờ khai"
          value={formatInt(office.decls)}
          sub={`${formatInt(office.imports)} nhập · ${formatInt(office.exports)} xuất`}
        />
        <DetailCell
          label="Điểm KPI"
          value={countOnly ? "—" : formatDecimal(office.kpi)}
          sub={countOnly ? undefined : `${formatDecimal(office.kpi / office.decls)} điểm mỗi tờ`}
        />
        <DetailCell label="Loại hình" value={formatInt(office.loaiHinh.length)} />
        <DetailCell
          label="Phần của công ty"
          value={office.companyShare === null ? "—" : percent(formatInt, office.companyShare)}
          sub={
            office.companyShare === null
              ? undefined
              : `${formatInt(office.decls)}/${formatInt(office.companyDecls)} tờ tại chi cục`
          }
        />
      </div>

      <ul className="mt-4 grid grid-cols-[2.75rem_minmax(0,1fr)_2.5rem] items-center gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[3rem_minmax(0,1fr)_minmax(4rem,1.2fr)_2.5rem]">
        {office.loaiHinh.map((item) => {
          const name = loaiHinhName(item.code);
          return (
            <li key={item.code} className="contents">
              <span className="font-mono text-xs text-[color:var(--ds-text-primary)]">{item.code}</span>
              <span className="text-[color:var(--ds-text-secondary)] sm:truncate" title={name}>
                {name}
              </span>
              <span className="hidden h-2.5 overflow-hidden rounded-sm bg-[color:var(--ds-surface-muted)] sm:block" aria-hidden="true">
                <span
                  className="block h-full"
                  style={{
                    width: `${(item.decls / topDecls) * 100}%`,
                    backgroundColor: `var(--ds-chart-${model.colorOf(item.code)})`,
                  }}
                />
              </span>
              <span className="text-right tabular-nums text-[color:var(--ds-text-primary)]">{formatInt(item.decls)}</span>
            </li>
          );
        })}
      </ul>

      <a
        href={declarationsHref({ from, to, staff: staff.name, hq: office.maHq || "__none__" })}
        className={`mt-4 inline-block rounded text-sm text-[color:var(--ds-accent)] underline-offset-2 hover:underline ${FOCUS_RING}`}
      >
        {`Xem ${formatInt(office.decls)} tờ khai tại ${office.name}`}
      </a>
    </section>
  );
}

// Tab "Hải quan" của dialog chi tiết nhân viên (spec staff-hq-tab design mục 4, ý tưởng C):
// dải số + ghi chú, danh sách chi cục bên trái, chi tiết chi cục đang chọn bên phải.
// Prop model là kết quả buildStaffHqModel — dialog tính một lần để dùng cả cho số đếm trên nhãn tab.
export function StaffHqTab({
  staff,
  model,
  from,
  to,
  formatInt = fallbackFormatInt,
  formatDecimal = fallbackFormatDecimal,
}) {
  const [selected, setSelected] = useState("");
  useEffect(() => {
    setSelected("");
  }, [staff?.key]);

  if (model.total === 0) {
    return (
      <p className="border border-dashed border-[color:var(--ds-border-subtle)] px-4 py-3 text-center text-sm text-[color:var(--ds-text-secondary)]">
        Chưa có tờ khai nào trong giai đoạn được chọn.
      </p>
    );
  }

  const current = model.offices.find((office) => office.maHq === selected) || model.offices[0];
  const main = model.offices[0];
  const maxDecls = main.decls || 1;
  const countOnly = staff?.countOnly === true;

  const stripItems = [
    { key: "offices", label: "Chi cục", value: formatInt(model.offices.length) },
    {
      key: "main",
      label: "Chi cục chính",
      value: main.name,
      title: main.name,
      sub: `${percent(formatInt, main.share)} số tờ của nhân viên`,
    },
    {
      key: "types",
      label: "Loại hình",
      value: formatInt(model.loaiHinhCount),
      sub: model.topLoaiHinh
        ? `Nhiều nhất ${model.topLoaiHinh.code} (${formatInt(model.topLoaiHinh.decls)} tờ)`
        : undefined,
    },
    {
      key: "lead",
      label: "Đầu mối của công ty",
      value: formatInt(model.leadCount),
      sub: "Chi cục khai từ 50% số tờ của công ty",
    },
  ];

  return (
    <div className="space-y-3">
      <StatStrip items={stripItems} />

      {model.notes.length ? (
        <ul className="space-y-1 text-sm text-[color:var(--ds-text-secondary)]">
          {model.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}

      <div className="grid overflow-hidden rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] md:grid-cols-[16rem_minmax(0,1fr)]">
        <div
          role="group"
          aria-label="Chi cục"
          className="flex max-h-[26rem] flex-col gap-0.5 overflow-y-auto overscroll-contain border-b border-[color:var(--ds-border-subtle)] p-1.5 md:border-b-0 md:border-r"
        >
          {model.offices.map((office) => {
            const active = office === current;
            return (
              <button
                key={office.maHq || "__none__"}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(office.maHq)}
                className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 rounded px-2.5 py-2 text-left transition-colors duration-150 ${FOCUS_RING} ${
                  active ? "bg-[color:var(--ds-surface-muted)]" : "hover:bg-[color:var(--ds-surface-muted)]"
                }`}
              >
                <span className="truncate text-sm font-medium text-[color:var(--ds-text-primary)]" title={office.name}>
                  {office.name}
                </span>
                <span className="text-sm tabular-nums text-[color:var(--ds-text-primary)]">{formatInt(office.decls)}</span>
                <span className="font-mono text-xs text-[color:var(--ds-text-secondary)]">{office.maHq || "—"}</span>
                <span className="text-xs tabular-nums text-[color:var(--ds-text-muted)]">{percent(formatInt, office.share)}</span>
                <span
                  className={`col-span-2 h-1 overflow-hidden rounded-sm ${
                    active ? "bg-[color:var(--ds-surface-card)]" : "bg-[color:var(--ds-surface-muted)]"
                  }`}
                  aria-hidden="true"
                >
                  <span
                    className="block h-full bg-[color:var(--ds-chart-1)]"
                    style={{ width: `${(office.decls / maxDecls) * 100}%` }}
                  />
                </span>
              </button>
            );
          })}
        </div>

        <OfficeDetail
          office={current}
          model={model}
          staff={staff}
          from={from}
          to={to}
          countOnly={countOnly}
          formatInt={formatInt}
          formatDecimal={formatDecimal}
        />
      </div>

      <p className="text-xs text-[color:var(--ds-text-muted)]">
        {`Tính trên ${formatInt(model.total)} tờ khai của kỳ đang xem. “Phần của công ty” là số tờ của nhân viên chia cho tổng số tờ cả công ty tại chi cục đó trong kỳ.`}
      </p>
    </div>
  );
}

export default StaffHqTab;
