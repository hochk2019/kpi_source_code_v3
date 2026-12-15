import React from "react";

import { Button } from "@/components/ui/button";
import { ACCOUNTS as copy, fillCopy } from "../adminCopy.js";
import { formatDateTime } from "../adminFormat.js";

// admin-area-upgrade D3: cac khu vuc trinh bay cua AccountPanel (facts, phien dang nhap,
// hoat dong, hang nut thao tac) — tach ra de moi component deu duoi 400 dong.

export const PANEL_SELECT_CLASS =
  "h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

function FactRow({ label, children }) {
  return (
    <div className="flex gap-2 text-sm leading-6">
      <span className="w-28 shrink-0 text-ds-text-secondary">{label}</span>
      <span className="min-w-0 flex-1 text-ds-text-primary">{children}</span>
    </div>
  );
}

function machineOf(session) {
  return session.machineLabel || session.machineName || session.ip || "";
}

export function FactsSection({ account, role, roleOptions, staffWithoutAccount, editingMember, onEditMember, onChangeRole, onChangeMember }) {
  return (
    <div className="flex flex-col gap-0.5">
      <FactRow label={copy.panel.factStatus}>{copy.statusLabel[account.status] ?? account.status}</FactRow>
      <FactRow label={copy.panel.factLastLogin}>
        {account.lastLoginAt ? formatDateTime(account.lastLoginAt) : copy.neverLoggedIn}
      </FactRow>
      <FactRow label={copy.panel.factRole}>
        <select
          aria-label={copy.panel.factRole}
          className={PANEL_SELECT_CLASS}
          value={role}
          disabled={account.status === "deleted"}
          onChange={(event) => onChangeRole(event.target.value)}
        >
          {roleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </FactRow>
      <FactRow label={copy.panel.factMember}>
        {account.memberName ? (
          account.memberName
        ) : account.permissions?.accountManage === true ? (
          <span className="text-ds-text-muted">{copy.memberUnneeded}</span>
        ) : (
          <span className="text-ds-warning-text">{copy.memberMissing}</span>
        )}{" "}
        {account.status !== "deleted" && !editingMember ? (
          <button type="button" className="text-ds-accent underline-offset-2 hover:underline" onClick={onEditMember}>
            {copy.panel.changeMember}
          </button>
        ) : null}
        {editingMember ? (
          <select aria-label={copy.panel.factMember} className={PANEL_SELECT_CLASS} value="" onChange={(event) => onChangeMember(event.target.value)}>
            <option value="" disabled>
              {copy.panel.changeMember}…
            </option>
            <option value="">{copy.memberMissing}</option>
            {staffWithoutAccount.map((staff) => (
              <option key={staff.memberId} value={staff.memberId}>
                {staff.name}
                {staff.teamName ? `, ${staff.teamName}` : ""}
              </option>
            ))}
          </select>
        ) : null}
      </FactRow>
    </div>
  );
}

export function SessionsSection({ sessions, accountStatus, onRevoke }) {
  return (
    <section aria-label={copy.panel.sessionsHeading}>
      <h3 className="text-sm font-semibold text-ds-text-primary">{copy.panel.sessionsHeading}</h3>
      {sessions.length === 0 ? (
        <p className="pt-1 text-sm text-ds-text-muted">{copy.panel.sessionsEmpty}</p>
      ) : (
        sessions.map((session) => (
          <div key={session.id} className="flex items-center gap-2 border-b border-ds-border-subtle py-1.5 text-sm last:border-b-0">
            <span className="min-w-0 flex-1 text-ds-text-primary">
              {fillCopy(copy.panel.sessionRow, {
                máy: machineOf(session),
                "trình duyệt": session.userAgentLabel ?? "",
                giờ: formatDateTime(session.createdAt),
              })}
            </span>
            {!session.current && accountStatus !== "deleted" ? (
              <Button type="button" variant="outline" size="sm" onClick={() => onRevoke(session.id)}>
                {copy.panel.revokeSession}
              </Button>
            ) : null}
          </div>
        ))
      )}
    </section>
  );
}

export function ActivitySection({ activity, username, onOpenView }) {
  return (
    <section aria-label={copy.panel.activityHeading}>
      <h3 className="text-sm font-semibold text-ds-text-primary">{copy.panel.activityHeading}</h3>
      {activity.length === 0 ? (
        <p className="pt-1 text-sm text-ds-text-muted">{copy.panel.activityEmpty}</p>
      ) : (
        activity.map((item) => (
          <div key={item.id} className="border-b border-ds-border-subtle py-1 text-sm last:border-b-0">
            <span className="text-ds-text-muted">{formatDateTime(item.at)}</span>{" "}
            <span className="text-ds-text-primary">{item.summary}</span>
          </div>
        ))
      )}
      <p className="pt-1">
        <button type="button" className="text-sm text-ds-accent underline-offset-2 hover:underline" onClick={() => onOpenView?.("log", { actor: username })}>
          {copy.panel.viewAllInLog}
        </button>
      </p>
    </section>
  );
}

export function PanelActions({ account, isSelf, onViewAs, onResetPassword, onSetStatus, onDelete, onRestore }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-ds-border-subtle pt-3">
      {account.status === "deleted" ? (
        <Button type="button" onClick={onRestore}>
          {copy.panel.restore}
        </Button>
      ) : (
        <>
          {account.status === "active" && !isSelf ? (
            <Button type="button" variant="outline" onClick={onViewAs}>
              {copy.panel.viewAs}
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={onResetPassword}>
            {copy.panel.resetPassword}
          </Button>
          {account.status === "locked" ? (
            <Button type="button" variant="outline" onClick={() => onSetStatus("active")}>
              {copy.panel.unlock}
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={() => onSetStatus("locked")}>
              {copy.panel.lock}
            </Button>
          )}
          <span className="flex-1" />
          <Button type="button" variant="destructive" onClick={onDelete}>
            {copy.panel.delete}
          </Button>
        </>
      )}
    </div>
  );
}
