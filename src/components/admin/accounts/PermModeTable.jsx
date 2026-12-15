import React, { useMemo } from "react";

import { cn } from "@/lib/utils";
import { ACCOUNTS as copy } from "../adminCopy.js";
import { PERMISSION_DETAILS, PERMISSION_GROUPS } from "../adminPermissions.js";
import { ACCOUNT_PERMISSION_KEYS, clonePermissions } from "../../../../packages/domain/src/accountRoles.js";

// admin-area-upgrade D3 (design 10.4): bang che do Theo quyen — moi quyen mot dong, chi tinh
// tai khoan active (khoa/xoa khong tinh), bam ten nguoi mo panel tai khoan do.

const cell = "px-3 py-1.5 align-top text-sm";

export default function PermModeTable({ accounts, onOpenAccount }) {
  const rows = useMemo(() => {
    const active = accounts.filter((account) => account.status === "active");
    const normalized = active.map((account) => ({ account, permissions: clonePermissions(account.permissions) }));
    const result = [];
    for (const group of PERMISSION_GROUPS) {
      for (const key of ACCOUNT_PERMISSION_KEYS) {
        const detail = PERMISSION_DETAILS[key];
        if (!detail || detail.category !== group) continue;
        const holders = normalized.filter((entry) => entry.permissions[key] === true).map((entry) => entry.account);
        result.push({ group, key, detail, holders });
      }
    }
    return result;
  }, [accounts]);

  return (
    <>
      <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-muted">
              {copy.permMode.head.map((head) => (
                <th key={head} className="px-3 py-2 font-medium">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-b border-ds-border-subtle last:border-b-0">
                <td className={cn(cell, "text-ds-text-muted")}>{row.group}</td>
                <td className={cell}>
                  <span className="font-medium text-ds-text-primary">{row.detail.label}</span>
                  <span className="block text-xs text-ds-text-muted">{row.detail.description}</span>
                </td>
                <td className={cell}>
                  {row.holders.length === 0 ? (
                    <span className="text-ds-text-muted">{copy.permMode.nobody}</span>
                  ) : (
                    row.holders.map((account) => (
                      <button
                        key={account.username}
                        type="button"
                        className="mr-2 text-ds-accent underline-offset-2 hover:underline"
                        onClick={() => onOpenAccount(account.username)}
                      >
                        {account.name}
                      </button>
                    ))
                  )}
                </td>
                <td className={cn(cell, "text-right")}>{row.holders.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ds-text-muted">{copy.permMode.footer}</p>
    </>
  );
}
