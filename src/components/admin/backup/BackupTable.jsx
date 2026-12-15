import React from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/designSystem/primitives.jsx";
import { BACKUP as copy, FRAME } from "../adminCopy.js";
import { formatBytes, formatDateTime, formatNumber } from "../adminFormat.js";

// admin-area-upgrade D5 (design 10.6): bang danh sach ban sao luu, tach rieng de
// AdminBackupView gon duoi 400 dong (design 2.5).

const cell = "px-3 py-1.5 align-middle text-sm";

export default function BackupTable({ items, now, onDownload, onRestore }) {
  return (
    <>
      <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
        <table className="w-full min-w-[44rem] border-collapse">
          <thead>
            <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-muted">
              {copy.table.head.map((head, index) => (
                <th
                  key={head}
                  scope="col"
                  className={cn("px-3 py-2 font-medium", (index === 3 || index === 4) && "text-right")}
                >
                  {head}
                </th>
              ))}
              <th scope="col" className="relative px-3 py-2 font-medium">
                <span className="sr-only">Thao tác</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const broken = item.rows == null && item.schemaVersion == null;
              return (
                <tr key={item.id} className="border-b border-ds-border-subtle last:border-b-0">
                  <td className={cn(cell, "whitespace-nowrap tabular-nums text-ds-text-primary")}>
                    {item.createdAt ? formatDateTime(item.createdAt, now) : FRAME.empty}
                  </td>
                  <td className={cn(cell, "text-ds-text-primary")}>
                    {copy.table.kinds[item.kind] ?? item.kind ?? FRAME.empty}
                  </td>
                  <td className={cn(cell, "text-ds-text-primary")}>{item.actor || copy.table.systemActor}</td>
                  <td className={cn(cell, "text-right tabular-nums text-ds-text-primary")}>
                    {item.sizeBytes != null ? formatBytes(item.sizeBytes) : FRAME.empty}
                  </td>
                  <td className={cn(cell, "text-right tabular-nums text-ds-text-primary")}>
                    {item.rows != null ? formatNumber(item.rows) : FRAME.empty}
                  </td>
                  <td className={cell}>
                    <StatusBadge tone={broken ? "danger" : "success"}>
                      {broken ? copy.table.failed : copy.table.ok}
                    </StatusBadge>
                  </td>
                  <td className={cn(cell, "text-right whitespace-nowrap")}>
                    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <Button type="button" variant="outline" size="sm" onClick={() => onDownload(item.id)}>
                        {copy.table.download}
                      </Button>
                      {item.restorable ? (
                        <Button type="button" variant="outline" size="sm" onClick={() => onRestore(item)}>
                          {copy.table.restore}
                        </Button>
                      ) : (
                        <span className="text-xs text-ds-text-muted">{copy.table.incompatible}</span>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
            {items.length === 0 ? (
              <tr>
                <td colSpan={copy.table.head.length + 1} className="px-3 py-7 text-center text-sm text-ds-text-muted">
                  {copy.table.empty}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ds-text-muted">{copy.table.footer}</p>
    </>
  );
}
