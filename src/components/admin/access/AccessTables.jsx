import React from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ACCESS as copy } from "../adminCopy.js";
import { formatDateTime, formatRelative } from "../adminFormat.js";
import { machinePrimaryName } from "./accessMachine.js";

// admin-area-upgrade D4 (design 10.5): ba bang cua muc Truy cap — phien, may, lich su dang
// nhap — tach ra de AdminAccessView duoi gioi han dong. Moi bang nhan du lieu qua props.

const cell = "px-3 py-1.5 align-top text-sm";

/** Dong hai cua o may: cac ten con lai da biet + dia chi IP. */
function machineSecondaryLine(machine) {
  const parts = [];
  if (machine.label && machine.machineName) parts.push(machine.machineName);
  parts.push(machine.ip);
  return parts.join(" · ");
}

function machineCell(machine) {
  return (
    <>
      <span className="block text-sm text-ds-text-primary">{machinePrimaryName(machine)}</span>
      <span className="block font-mono text-xs text-ds-text-muted">{machineSecondaryLine(machine)}</span>
    </>
  );
}

function TableHead({ heads, withActions }) {
  return (
    <thead>
      <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-muted">
        {heads.map((head) => (
          <th key={head} className="px-3 py-2 font-medium">
            {head}
          </th>
        ))}
        {withActions ? (
          <th className="relative px-3 py-2 font-medium">
            <span className="sr-only">Thao tác</span>
          </th>
        ) : null}
      </tr>
    </thead>
  );
}

function EmptyRow({ colSpan, text }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-7 text-center text-sm text-ds-text-muted">
        {text}
      </td>
    </tr>
  );
}

export function SessionsTable({ sessions, onRevoke }) {
  return (
    <>
      <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
        <table className="w-full border-collapse">
          <TableHead heads={copy.sessions.head} withActions />
          <tbody>
            {sessions.map((session) => (
              <tr key={session.id} className="border-b border-ds-border-subtle last:border-b-0">
                <td className={cell}>
                  <span className="block text-sm text-ds-text-primary">{session.name}</span>
                  <span className="block font-mono text-xs text-ds-text-muted">{session.username}</span>
                  {session.viewAsBy ? (
                    <span className="mt-0.5 inline-block rounded-full bg-ds-warning-soft px-1.5 py-0.5 text-[11px] leading-4 text-ds-warning-text">
                      {copy.sessions.viewAsBadge}
                    </span>
                  ) : null}
                </td>
                <td className={cell}>
                  <span className="block text-sm text-ds-text-primary">{session.machineLabel || session.machineName || session.ip}</span>
                  <span className="block font-mono text-xs text-ds-text-muted">{session.ip}</span>
                </td>
                <td className={cell}>{session.userAgentLabel}</td>
                <td className={cn(cell, "whitespace-nowrap")}>{formatDateTime(session.createdAt)}</td>
                <td className={cn(cell, "whitespace-nowrap")}>{formatRelative(session.lastSeenAt)}</td>
                <td className={cn(cell, "text-right")}>
                  {session.current ? (
                    <span className="text-xs text-ds-text-muted">{copy.sessions.ownMachine}</span>
                  ) : (
                    <Button type="button" variant="outline" size="sm" onClick={() => onRevoke(session.id)}>
                      {copy.sessions.revoke}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {sessions.length === 0 ? <EmptyRow colSpan={copy.sessions.head.length + 1} text={copy.sessions.empty} /> : null}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ds-text-muted">{copy.sessions.footer}</p>
    </>
  );
}

export function MachinesTable({ machines, forwardingOk, onName, onBlock, onUnblock }) {
  return (
    <>
      {!forwardingOk ? (
        <p className="rounded-md border border-ds-warning-text/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text" role="alert">
          {copy.forwardingWarning}
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
        <table className="w-full border-collapse">
          <TableHead heads={copy.machines.head} withActions />
          <tbody>
            {machines.map((machine) => (
              <tr key={machine.ip} className="border-b border-ds-border-subtle last:border-b-0">
                <td className={cell}>
                  {machineCell(machine)}
                  <span className="mt-0.5 flex gap-1">
                    {machine.isNew ? (
                      <span className="rounded-full bg-ds-info-soft px-1.5 py-0.5 text-[11px] leading-4 text-ds-info">{copy.machines.newBadge}</span>
                    ) : null}
                    {machine.blocked ? (
                      <span className="rounded-full bg-ds-destructive-soft px-1.5 py-0.5 text-[11px] leading-4 text-ds-destructive">{copy.machines.blockedBadge}</span>
                    ) : null}
                  </span>
                </td>
                <td className={cell}>{machine.lastUserName}</td>
                <td className={cn(cell, "whitespace-nowrap")}>{formatDateTime(machine.firstSeenAt)}</td>
                <td className={cn(cell, "whitespace-nowrap")}>{formatRelative(machine.lastSeenAt)}</td>
                <td className={cn(cell, "tabular-nums")}>{machine.hitsToday ?? 0}</td>
                <td className={cn(cell, "text-right")}>
                  <span className="flex flex-wrap justify-end gap-1">
                    <Button type="button" variant="outline" size="sm" onClick={() => onName(machine)}>
                      {machine.label ? copy.machines.rename : copy.machines.name}
                    </Button>
                    {machine.blocked ? (
                      <Button type="button" variant="outline" size="sm" onClick={() => onUnblock(machine)}>
                        {copy.machines.unblock}
                      </Button>
                    ) : (
                      <Button type="button" variant="outline" size="sm" disabled={!forwardingOk} onClick={() => onBlock(machine)}>
                        {copy.machines.block}
                      </Button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
            {machines.length === 0 ? <EmptyRow colSpan={copy.machines.head.length + 1} text={copy.machines.empty} /> : null}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ds-text-muted">{copy.machines.footer}</p>
    </>
  );
}

export function LoginsTable({ loginItems }) {
  return (
    <>
      <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
        <table className="w-full border-collapse">
          <TableHead heads={copy.logins.head} />
          <tbody>
            {loginItems.map((item) => (
              <tr key={item.id} className="border-b border-ds-border-subtle last:border-b-0">
                <td className={cn(cell, "whitespace-nowrap")}>{formatDateTime(item.at)}</td>
                <td className={cn(cell, "font-mono text-xs")}>{item.username}</td>
                <td className={cell}>{copy.logins.results[item.result] ?? item.result}</td>
                <td className={cell}>
                  <span className="block text-sm text-ds-text-primary">{item.machineLabel || item.machineName || item.ip}</span>
                  <span className="block font-mono text-xs text-ds-text-muted">{item.ip}</span>
                </td>
                <td className={cell}>{item.userAgentLabel}</td>
              </tr>
            ))}
            {loginItems.length === 0 ? <EmptyRow colSpan={copy.logins.head.length} text={copy.logins.empty} /> : null}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ds-text-muted">{copy.logins.footer}</p>
    </>
  );
}
