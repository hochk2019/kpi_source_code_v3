import React from "react";

import { Button } from "@/components/ui/button";
import { rulesForRow } from "@/lib/rules.js";
import DeclChannelBadge from "./DeclChannelBadge.jsx";
import { useKpiRuleContext } from "./useKpiRuleContext.js";
import { declarationLicenses } from "./model/rowView.js";
import { COLUMNS, FILTERS, PANEL, RECONCILE } from "./declarationsCopy.js";

const numberFormat = new Intl.NumberFormat("vi-VN");

function Fact({ label, children, className }) {
  return (
    <div className={className}>
      <dt className="text-xs font-medium text-ds-text-secondary">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-ds-text-primary">{children}</dd>
    </div>
  );
}

function Licenses({ row }) {
  const context = useKpiRuleContext();
  const rules = rulesForRow({ date: (row.date || row.declared_at || "").slice(0, 10) }, context);
  const { includedCodes: included, excludedCodes: excluded, pendingCodes, count } = declarationLicenses(row, rules);
  const note = RECONCILE[row.licenseReconcileState];
  return (
    <>
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="tabular-nums">{numberFormat.format(count)}</span>
        {included.map((code) => (
          <span key={code} className="rounded bg-ds-surface-card px-1.5 py-0.5 font-mono text-xs text-ds-text-secondary">
            {code}
          </span>
        ))}
        {excluded.map((code) => (
          <span key={code} title={PANEL.excludedTitle}
            className="rounded bg-ds-surface-card px-1.5 py-0.5 font-mono text-xs text-ds-text-secondary">
            <s>{code}</s><span className="sr-only"> ({PANEL.excludedTitle})</span>
          </span>
        ))}
        {pendingCodes.map((code) => (
          <span key={code} className="rounded bg-ds-warning-soft px-1.5 py-0.5 text-xs text-ds-warning-text">
            <span className="font-mono">{code}</span> · Chờ xác nhận
          </span>
        ))}
      </span>
      {pendingCodes.length > 0 && (
        <span className="mt-1 block text-xs font-normal text-ds-warning-text">
          Chưa cộng điểm cho mã chờ xác nhận bên thuê. Xem chi tiết ở tab Điểm KPI.
        </span>
      )}
      {note && row.licenseReconcileState !== "none" && (
        <span className="mt-1 block text-xs font-normal text-ds-text-secondary">{note}</span>
      )}
    </>
  );
}

export default function DeclDetailOverview({ row, onEditAgency, busy }) {
  const staff = row.nhan_vien ?? row.staff_name_snapshot;
  const team = row.team ?? row.team_name_snapshot;
  const pending = row.payerState === "pending";
  const agency = pending ? "Chờ xác nhận" :
    row.payerState === "direct" ? "Trực tiếp" : (row.agency ?? row.agency_text) || FILTERS.unassigned;

  return (
    <>
      <dl aria-label="Thông tin hải quan" className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-md bg-ds-surface-muted px-3 py-3">
        <Fact label={COLUMNS.type}>
          {row.customs_type_code && <span className="mr-2 font-mono">{row.customs_type_code}</span>}
          {row.is_export ? FILTERS.kindExport : FILTERS.kindImport}
        </Fact>
        <Fact label={PANEL.channel}><DeclChannelBadge channel={row.customs_channel} /></Fact>
        <Fact label={COLUMNS.items}><span className="tabular-nums">{numberFormat.format(Number(row.item_count) || 0)}</span></Fact>
        <Fact label={COLUMNS.co}>{Number(row.co_line_count) ? `${numberFormat.format(Number(row.co_line_count))} dòng` : "—"}</Fact>
        <Fact label={COLUMNS.license} className="col-span-2 min-w-0 border-t border-ds-border-subtle pt-2">
          <Licenses row={row} />
        </Fact>
      </dl>

      <section aria-label="Phân công" className="grid gap-2">
        <h3 className="text-sm font-semibold text-ds-text-primary">Phân công</h3>
        <dl className="grid grid-cols-2 gap-3">
          <Fact label={COLUMNS.staff}>{staff || FILTERS.unassigned}</Fact>
          <Fact label={FILTERS.team}>{team || FILTERS.unassigned}</Fact>
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <dl className="min-w-0">
            <Fact label={COLUMNS.agency}>
              {agency}
              {pending && row.payerSuggestion && (
                <span className="mt-0.5 block text-xs font-normal text-ds-text-secondary">Gợi ý {row.payerSuggestion}</span>
              )}
            </Fact>
          </dl>
          {onEditAgency && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onEditAgency}>
              Sửa đại lý
            </Button>
          )}
        </div>
        {pending && onEditAgency && (
          <p className="text-xs text-ds-text-secondary">
            {row.reviewed ? "Bỏ đánh dấu đã rà soát trước khi xác nhận bên thuê." : (
              <a href={"?section=operations&tab=import&importTab=list&payers=1&payerNo=" + encodeURIComponent(row.so_tk || row.so_tk_full)}
                className="font-medium text-ds-accent-strong underline focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
                Xác nhận bên thuê
              </a>
            )}
          </p>
        )}
      </section>
    </>
  );
}
