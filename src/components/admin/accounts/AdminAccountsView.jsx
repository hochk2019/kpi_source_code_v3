import React, { useCallback, useEffect, useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import { adminApi } from "../adminApi.js";
import { ACCOUNTS as copy, FRAME, fillCopy } from "../adminCopy.js";
import { formatDateTime } from "../adminFormat.js";
import { readParams, writeParams } from "../adminUrl.js";
import AccountPanel from "./AccountPanel.jsx";
import AccountCreateDialog from "./AccountCreateDialog.jsx";
import PermModeTable from "./PermModeTable.jsx";
import { TemporaryPasswordDialog } from "./ResetPasswordDialog.jsx";
import {
  clonePermissions,
  listRoleOptions,
  normalizeRoleKey,
} from "../../../../packages/domain/src/accountRoles.js";

// admin-area-upgrade D3 (design 10.4, 2.4): muc Tai khoan — strip 5 o (3 trang thai bam duoc,
// so nguoi giu quyen quan tri, so nhan vien chua co tai khoan mo dialog tao), toolbar tim/vai
// tro/che do/them, bang 7 cot hoac bang theo quyen. Loc client-side tu mot lan tai
// GET /admin/accounts; tham so q/role/status/mode/account/create ghi len URL bang replaceState.

const SELECT_CLASS =
  "h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

const cell = "px-3 py-1.5 align-top text-sm";

function initialParam(key, fallback = "") {
  return readParams().get(key) || fallback;
}

/** Badge lech quyen so voi vai tro, theo copy 10.4: chi hien phan co that. */
function diffBadge(account) {
  const extra = Array.isArray(account.extra) ? account.extra.length : 0;
  const missing = Array.isArray(account.missing) ? account.missing.length : 0;
  if (!extra && !missing) return null;
  if (extra && missing) return fillCopy(copy.diffBadge, { a: extra, b: missing });
  if (extra) return fillCopy(copy.diffBadgeAdd, { a: extra });
  return fillCopy(copy.diffBadgeMissing, { b: missing });
}

function permissionCountOf(account) {
  if (typeof account.permissionCount === "number") return account.permissionCount;
  return Object.values(clonePermissions(account.permissions)).filter(Boolean).length;
}

export default function AdminAccountsView({ currentUser, onOpenView }) {
  const [status, setStatus] = useState(() => initialParam("status", "active"));
  const [mode, setMode] = useState(() => (initialParam("mode") === "perm" ? "perm" : "account"));
  const [roleFilter, setRoleFilter] = useState(() => initialParam("role"));
  const [qInput, setQInput] = useState(() => initialParam("q"));
  const [q, setQ] = useState(() => initialParam("q"));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [openUsername, setOpenUsername] = useState(() => initialParam("account") || null);
  const [createOpen, setCreateOpen] = useState(() => initialParam("create") === "1");
  const [tempPassword, setTempPassword] = useState(null); // { username, password } — xoa ngay khi dong

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    adminApi
      .getAccounts()
      .then((result) => {
        setData(result);
        setLoading(false);
      })
      .catch(() => {
        setFailed(true);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // O tim kiem: 300 ms sau khi ngung go moi ghi bo loc + URL (theo mau D2).
  useEffect(() => {
    if (qInput === q) return undefined;
    const timer = setTimeout(() => {
      setQ(qInput);
      writeParams({ q: qInput || null });
    }, 300);
    return () => clearTimeout(timer);
  }, [qInput, q]);

  const accounts = useMemo(() => (Array.isArray(data?.accounts) ? data.accounts : []), [data]);
  const staffWithoutAccount = useMemo(
    () => (Array.isArray(data?.staffWithoutAccount) ? data.staffWithoutAccount : []),
    [data],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return accounts.filter(
      (account) =>
        account.status === status &&
        (!roleFilter || normalizeRoleKey(account.role) === roleFilter) &&
        (!needle || `${account.username} ${account.name} ${account.memberName ?? ""}`.toLowerCase().includes(needle)),
    );
  }, [accounts, status, roleFilter, q]);

  const chooseStatus = useCallback((next) => {
    setStatus(next);
    writeParams({ status: next });
  }, []);

  const chooseMode = useCallback((next) => {
    setMode(next);
    writeParams({ mode: next === "account" ? null : next });
  }, []);

  const chooseRole = useCallback((next) => {
    setRoleFilter(next);
    writeParams({ role: next || null });
  }, []);

  const openAccount = useCallback((username) => {
    writeParams({ account: username });
    setOpenUsername(username);
  }, []);

  const closeAccount = useCallback(() => {
    writeParams({ account: null });
    setOpenUsername(null);
  }, []);

  const openCreate = useCallback(() => {
    writeParams({ create: "1" });
    setCreateOpen(true);
  }, []);

  const closeCreate = useCallback(() => {
    writeParams({ create: null });
    setCreateOpen(false);
  }, []);

  const onCreated = useCallback(
    ({ username, temporaryPassword }) => {
      closeCreate();
      load();
      if (temporaryPassword) setTempPassword({ username, password: temporaryPassword });
    },
    [closeCreate, load],
  );

  const countStatus = useCallback((id) => accounts.filter((account) => account.status === id).length, [accounts]);

  const stripButton =
    "flex min-w-0 flex-col gap-0.5 px-4 py-1 text-left first:pl-0 hover:bg-ds-surface-muted rounded-md focus-visible:outline-2 focus-visible:outline-ds-accent-ring";

  return (
    <div className="flex flex-col gap-2" data-testid="admin-accounts-view">
      <div className="flex flex-wrap items-stretch divide-x divide-ds-border-subtle" data-testid="admin-accounts-strip">
        {[
          { id: "active", label: copy.strip.active },
          { id: "locked", label: copy.strip.locked },
          { id: "deleted", label: copy.strip.deleted },
        ].map((entry) => (
          <button key={entry.id} type="button" className={stripButton} onClick={() => chooseStatus(entry.id)}>
            <span className="flex min-w-0 flex-col gap-0.5 text-xs text-ds-text-secondary">
              <b className={cn("text-base font-semibold", status === entry.id ? "text-ds-accent" : "text-ds-text-primary")}>
                {countStatus(entry.id)}
              </b>
              {entry.label}
            </span>
          </button>
        ))}
        <div className="flex min-w-0 flex-col gap-0.5 px-4 py-1">
          <span className="flex min-w-0 flex-col gap-0.5 text-xs text-ds-text-secondary">
            <b className="text-base font-semibold text-ds-text-primary">{typeof data?.holders === "number" ? data.holders : "—"}</b>
            {copy.strip.holders}
          </span>
        </div>
        <button type="button" className={stripButton} onClick={openCreate}>
          <span className="flex min-w-0 flex-col gap-0.5 text-xs text-ds-text-secondary">
            <b className="text-base font-semibold text-ds-text-primary">{staffWithoutAccount.length}</b>
            {copy.strip.staffMissing}
          </span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          label={copy.searchAria}
          hideLabel
          value={qInput}
          onChange={(event) => setQInput(event.target.value)}
          onClear={() => setQInput("")}
          placeholder={copy.searchPlaceholder}
          className="w-72"
          aria-label={copy.searchAria}
        />
        <select aria-label={copy.roleAria} className={SELECT_CLASS} value={roleFilter} onChange={(event) => chooseRole(event.target.value)}>
          <option value="">{copy.everyRole}</option>
          {listRoleOptions().map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span role="group" aria-label={copy.mode.label} className="flex overflow-hidden rounded-md border border-ds-border-strong">
          {[
            { id: "account", label: copy.mode.account },
            { id: "perm", label: copy.mode.perm },
          ].map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => chooseMode(entry.id)}
              className={cn(
                "h-9 px-3 text-sm",
                mode === entry.id ? "bg-ds-accent-soft font-medium text-ds-text-primary" : "bg-ds-surface-card text-ds-text-secondary",
              )}
            >
              {entry.label}
            </button>
          ))}
        </span>
        <span className="flex-1" />
        <Button type="button" onClick={openCreate}>
          {copy.addAccount}
        </Button>
      </div>

      {loading ? (
        <p className="py-6 text-sm text-ds-text-muted" role="status">
          {FRAME.loading}
        </p>
      ) : null}

      {!loading && failed ? (
        <div className="py-6">
          <p className="text-sm text-ds-text-secondary" role="alert">
            {FRAME.loadError}
          </p>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={load}>
            {FRAME.reload}
          </Button>
        </div>
      ) : null}

      {!loading && !failed && mode === "account" ? (
        <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-muted">
                {copy.head.map((head) => (
                  <th key={head} className="px-3 py-2 font-medium">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((account) => {
                const badge = diffBadge(account);
                return (
                  <tr
                    key={account.username}
                    className="cursor-pointer border-b border-ds-border-subtle last:border-b-0 hover:bg-ds-surface-muted"
                    onClick={() => openAccount(account.username)}
                  >
                    <td className={cn(cell, "font-mono text-xs")}>
                      <button
                        type="button"
                        className="text-left hover:underline focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
                        onClick={(event) => {
                          event.stopPropagation();
                          openAccount(account.username);
                        }}
                      >
                        {account.username}
                      </button>
                    </td>
                    <td className={cell}>{account.name}</td>
                    <td className={cell}>{account.roleLabel ?? account.role}</td>
                    <td className={cell}>
                      {account.memberName ? (
                        account.memberName
                      ) : account.permissions?.accountManage === true ? (
                        <span className="text-ds-text-muted">{copy.memberUnneeded}</span>
                      ) : (
                        <span className="text-ds-warning-text">{copy.memberMissing}</span>
                      )}
                    </td>
                    <td className={cell}>
                      {fillCopy(copy.permissionCount, { n: permissionCountOf(account) })}
                      {badge ? (
                        <>
                          {" "}
                          <span className="rounded-full bg-ds-info-soft px-1.5 py-0.5 text-[11px] leading-4 text-ds-info">{badge}</span>
                        </>
                      ) : null}
                    </td>
                    <td className={cn(cell, "whitespace-nowrap")}>
                      {account.lastLoginAt ? formatDateTime(account.lastLoginAt) : copy.neverLoggedIn}
                    </td>
                    <td className={cell}>{copy.statusLabel[account.status] ?? account.status}</td>
                  </tr>
                );
              })}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={copy.head.length} className="px-3 py-7 text-center text-sm text-ds-text-muted">
                    {copy.empty}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}

      {!loading && !failed && mode === "account" ? (
        <p className="text-xs text-ds-text-muted">{copy.footer}</p>
      ) : null}

      {!loading && !failed && mode === "perm" ? <PermModeTable accounts={accounts} onOpenAccount={openAccount} /> : null}

      {openUsername ? (
        <AccountPanel
          username={openUsername}
          currentUser={currentUser}
          staffWithoutAccount={staffWithoutAccount}
          onClose={closeAccount}
          onChanged={load}
          onOpenView={onOpenView}
        />
      ) : null}

      {createOpen ? (
        <AccountCreateDialog staffWithoutAccount={staffWithoutAccount} onClose={closeCreate} onCreated={onCreated} />
      ) : null}

      {tempPassword ? (
        <TemporaryPasswordDialog
          username={tempPassword.username}
          password={tempPassword.password}
          onClose={() => setTempPassword(null)}
        />
      ) : null}
    </div>
  );
}
