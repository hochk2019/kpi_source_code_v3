import React from "react";
import { Pencil, Trash2 } from "lucide-react";
import { HQ_AGENCY_CATALOG_COPY, fillAgencyCopy } from "./hqAgencyCatalogCopy.js";

const copy = HQ_AGENCY_CATALOG_COPY;

const headerClass = "border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap";
const cellClass = "h-10 border-b border-ds-border-subtle px-2.5";
const actionClass = "inline-flex items-center gap-1 text-sm font-medium text-ds-text-secondary hover:text-ds-text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring";

export default function AgencyTable({ rows, canEdit = true, onEdit, onDelete, emptyText }) {
  return (
    <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card" data-testid="agency-catalog-table">
      <table className="w-full border-collapse text-sm">
        <thead className="bg-ds-surface-muted">
          <tr>
            <th className={headerClass}>{copy.columns.label}</th>
            <th className={headerClass}>{copy.columns.fullName}</th>
            <th className={headerClass}>{copy.columns.taxCode}</th>
            <th className={headerClass}>{copy.columns.usage}</th>
            {canEdit ? <th className={headerClass}>{copy.columns.actions}</th> : null}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-b-0">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={canEdit ? 5 : 4} className="px-2.5 py-6 text-center text-ds-text-muted">
                {emptyText}
              </td>
            </tr>
          ) : rows.map((item) => (
            <tr key={item.id} className="hover:bg-ds-surface-muted/60">
              <td className={`${cellClass} whitespace-nowrap`}>
                <span className="font-medium text-ds-text-primary">{item.label}</span>
                {item.needsReview ? (
                  <span className="ml-2 inline-flex items-center rounded-full border border-ds-warning/40 bg-ds-warning-soft px-2 py-0.5 text-xs font-medium text-ds-warning-text">
                    {copy.badge}
                  </span>
                ) : null}
              </td>
              <td className={`${cellClass} max-w-80 truncate`} title={item.fullName || ""}>
                {item.fullName || <span className="text-ds-text-muted">—</span>}
              </td>
              <td className={`${cellClass} whitespace-nowrap tabular-nums`}>
                {item.taxCode || <span className="text-ds-text-muted">—</span>}
              </td>
              <td className={`${cellClass} whitespace-nowrap`}>
                {item.usageCount > 0 ? fillAgencyCopy(copy.usage, { n: item.usageCount }) : copy.unused}
              </td>
              {canEdit ? (
                <td className={`${cellClass} whitespace-nowrap`}>
                  <div className="flex items-center gap-3">
                    <button type="button" className={actionClass} onClick={() => onEdit?.(item)}>
                      <Pencil size={14} aria-hidden="true" />
                      {copy.buttons.edit}
                    </button>
                    <button type="button" className={actionClass} onClick={() => onDelete?.(item)}>
                      <Trash2 size={14} aria-hidden="true" />
                      {copy.buttons.delete}
                    </button>
                  </div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
