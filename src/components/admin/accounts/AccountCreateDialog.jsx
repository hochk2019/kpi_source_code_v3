import React, { useRef, useState } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { adminApi } from "../adminApi.js";
import { ACCOUNTS as copy, fillCopy } from "../adminCopy.js";
import { getPermissionTemplate, listRoleOptions, ROLE_LABELS, DEFAULT_ROLE } from "../../../../packages/domain/src/accountRoles.js";

// admin-area-upgrade D3 (design 10.4, 4.4): dialog them tai khoan. Khong co o nhap mat khau —
// may chu tu sinh mat khau tam va tra ve mot lan (hien o TemporaryPasswordDialog sau khi tao
// xong). Chon nhan vien tu dien ho ten. Ten trung: may chu tra 409 conflict nhung cau chu phai
// la copy Fixed 10.4 — client map theo error code, khong theo cau may chu.

const FIELD_CLASS =
  "h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

function roleHintCount(role) {
  return Object.values(getPermissionTemplate(role)).filter(Boolean).length;
}

export default function AccountCreateDialog({ staffWithoutAccount = [], onClose, onCreated }) {
  const [username, setUsername] = useState("");
  const [memberId, setMemberId] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState(DEFAULT_ROLE);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const usernameRef = useRef(null);

  const chooseMember = (nextId) => {
    setMemberId(nextId);
    const staff = staffWithoutAccount.find((entry) => entry.memberId === nextId);
    if (staff) setName(staff.name);
  };

  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    if (!username.trim()) {
      setError(copy.create.errorUsernameRequired);
      usernameRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    const staff = staffWithoutAccount.find((entry) => entry.memberId === memberId);
    adminApi
      .createAccount({
        username: username.trim(),
        name: name.trim() || undefined,
        role,
        memberId: staff ? staff.memberId : null,
        memberName: staff ? staff.name : null,
        teamName: staff ? staff.teamName ?? null : null,
      })
      .then((result) => {
        onCreated({
          username: username.trim(),
          temporaryPassword: result?.temporaryPassword ?? null,
        });
      })
      .catch((apiError) => {
        setBusy(false);
        if (apiError?.code === "conflict") {
          setError(copy.create.errorUsernameTaken);
          usernameRef.current?.focus();
        } else {
          setError(apiError?.message || copy.create.errorUsernameTaken);
        }
      });
  };

  return (
    <Dialog open onOpenChange={(next) => (!next && !busy ? onClose() : null)}>
      <DialogContent className="max-w-md" aria-label={copy.create.title}>
        <DialogTitle asChild>
          <h2 className="text-base font-semibold text-ds-text-primary">{copy.create.title}</h2>
        </DialogTitle>
        <form onSubmit={submit} className="flex flex-col gap-3 pt-1" noValidate>
          <div>
            <label htmlFor="create-username" className="block pb-1 text-sm font-medium text-ds-text-primary">
              {copy.create.username}
            </label>
            <input
              id="create-username"
              ref={usernameRef}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder={copy.create.usernamePlaceholder}
              autoComplete="off"
              className={FIELD_CLASS}
            />
          </div>
          <div>
            <label htmlFor="create-member" className="block pb-1 text-sm font-medium text-ds-text-primary">
              {copy.create.member}
            </label>
            <select
              id="create-member"
              value={memberId}
              onChange={(event) => chooseMember(event.target.value)}
              className={FIELD_CLASS}
            >
              <option value="">{copy.create.memberNone}</option>
              {staffWithoutAccount.map((staff) => (
                <option key={staff.memberId} value={staff.memberId}>
                  {staff.name}{staff.teamName ? `, ${staff.teamName}` : ""}
                </option>
              ))}
            </select>
            <p className="pt-1 text-xs text-ds-text-muted">{copy.create.memberHint}</p>
          </div>
          <div>
            <label htmlFor="create-name" className="block pb-1 text-sm font-medium text-ds-text-primary">
              {copy.create.name}
            </label>
            <input
              id="create-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
              className={FIELD_CLASS}
            />
          </div>
          <div>
            <label htmlFor="create-role" className="block pb-1 text-sm font-medium text-ds-text-primary">
              {copy.create.role}
            </label>
            <select
              id="create-role"
              value={role}
              onChange={(event) => setRole(event.target.value)}
              className={FIELD_CLASS}
            >
              {listRoleOptions().map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="pt-1 text-xs text-ds-text-muted">
              {fillCopy(copy.create.roleHint, { "vai trò": ROLE_LABELS[role] ?? role, n: roleHintCount(role) })}
            </p>
          </div>
          <p className="rounded-md bg-ds-surface-muted px-3 py-2 text-xs text-ds-text-secondary">{copy.create.note}</p>
          {error ? (
            <p role="alert" className="text-sm text-ds-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              {copy.create.cancel}
            </Button>
            <Button type="submit" disabled={busy}>
              {copy.create.submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
