import React, { useCallback, useEffect, useState } from "react";

import { XIcon } from "lucide-react";

import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/shared/toast";
import { adminApi } from "../adminApi.js";
import { ACCOUNTS as copy, FRAME, fillCopy } from "../adminCopy.js";
import { PERMISSION_DETAILS } from "../adminPermissions.js";
import PermissionTable from "./PermissionTable.jsx";
import ResetPasswordDialog, { TemporaryPasswordDialog } from "./ResetPasswordDialog.jsx";
import { FactsSection, SessionsSection, ActivitySection, PanelActions } from "./AccountPanelSections.jsx";
import {
  clonePermissions,
  getPermissionTemplate,
  listRoleOptions,
  ROLE_LABELS,
  normalizeRoleKey,
} from "../../../../packages/domain/src/accountRoles.js";

// admin-area-upgrade D3 (design 10.4, 4.5, 3.4): panel chi tiet tai khoan — drawer phai theo
// mau LogDetailPanel. Tick quyen gui PATCH voi full permission map (may chu merge); loi 409
// (last_admin/self_forbidden) hien dung cau may chu va hoan nguyen checkbox. Doi vai tro gui
// chi { role } — quyen ve mau moi phia may chu (G3). Mat khau tam chi hien mot lan roi xa khoi
// state ngay khi dialog dong. Khu vuc trinh bay tach sang AccountPanelSections de duoi 400 dong.

export default function AccountPanel({ username, currentUser, staffWithoutAccount = [], onClose, onChanged, onOpenView }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [permissions, setPermissions] = useState(null);
  const [confirming, setConfirming] = useState(null); // 'reset' | 'delete' | null
  const [tempPassword, setTempPassword] = useState(null); // { password } — xoa ngay khi dong dialog
  const [editingMember, setEditingMember] = useState(false);
  const [busy, setBusy] = useState(false);

  const applyAccount = useCallback((account) => {
    setDetail((prev) => (prev ? { ...prev, account } : prev));
    setPermissions(clonePermissions(account?.permissions));
  }, []);

  const reload = useCallback(() => {
    return adminApi
      .getAccount(username)
      .then((result) => {
        setDetail(result);
        setPermissions(clonePermissions(result?.account?.permissions));
        return result;
      })
      .catch(() => null);
  }, [username]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    adminApi
      .getAccount(username)
      .then((result) => {
        if (cancelled) return;
        setDetail(result);
        setPermissions(clonePermissions(result?.account?.permissions));
        setLoading(false);
      })
      .catch((apiError) => {
        if (cancelled) return;
        setError(apiError?.message || FRAME.loadError);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [username]);

  const account = detail?.account ?? null;
  const role = normalizeRoleKey(account?.role);
  const roleLabel = ROLE_LABELS[role] ?? account?.roleLabel ?? role;
  const template = getPermissionTemplate(role);
  const isSelf = currentUser?.username && account?.username && currentUser.username.toLowerCase() === account.username.toLowerCase();

  const patch = useCallback(
    (payload) =>
      adminApi.updateAccount(username, payload).then((result) => {
        if (result?.account) applyAccount(result.account);
        onChanged?.();
        return result;
      }),
    [username, applyAccount, onChanged],
  );

  const reportError = useCallback((apiError) => {
    toast.error(apiError?.message || FRAME.loadError, { prefix: false });
  }, []);

  const togglePermission = useCallback(
    (key, next) => {
      if (!permissions) return;
      const previous = permissions;
      const fullMap = { ...permissions, [key]: next };
      setPermissions(fullMap);
      // G2: chi gui o vua doi — may chu ap len quyen hien tai, khong ghi de quyen nguoi khac vua cap.
      patch({ permissions: { [key]: next } })
        .then(() => {
          const label = PERMISSION_DETAILS[key]?.label ?? key;
          toast.success(fillCopy(next ? copy.toast.grant : copy.toast.revoke, { quyền: label, u: username }), { prefix: false });
        })
        .catch((apiError) => {
          setPermissions(previous);
          reportError(apiError);
        });
    },
    [permissions, patch, username, reportError],
  );

  const changeRole = useCallback(
    (nextRole) => {
      patch({ role: nextRole })
        .then(() => {
          toast.success(fillCopy(copy.toast.role, { u: username, "vai trò": ROLE_LABELS[nextRole] ?? nextRole }), { prefix: false });
        })
        .catch(reportError);
    },
    [patch, username, reportError],
  );

  const resetToRole = useCallback(() => {
    patch({ permissions: getPermissionTemplate(role) })
      .then(() => {
        toast.success(fillCopy(copy.toast.resetToRole, { u: username, "vai trò": roleLabel }), { prefix: false });
      })
      .catch(reportError);
  }, [patch, role, roleLabel, username, reportError]);

  const setStatus = useCallback(
    (status) => {
      patch({ status })
        .then(() => {
          toast.success(fillCopy(status === "locked" ? copy.toast.locked : copy.toast.unlocked, { u: username }), { prefix: false });
        })
        .catch(reportError);
    },
    [patch, username, reportError],
  );

  const changeMember = useCallback(
    (memberId) => {
      const staff = staffWithoutAccount.find((entry) => entry.memberId === memberId);
      const payload = staff
        ? { memberId: staff.memberId, memberName: staff.name, teamName: staff.teamName ?? null }
        : { memberId: null, memberName: null, teamName: null };
      setEditingMember(false);
      patch(payload).catch(reportError);
    },
    [patch, staffWithoutAccount, reportError],
  );

  const confirmDelete = useCallback(() => {
    setBusy(true);
    adminApi
      .deleteAccount(username)
      .then(() => {
        toast.success(fillCopy(copy.toast.deleted, { u: username }), { prefix: false });
        onChanged?.();
        onClose();
      })
      .catch((apiError) => {
        setBusy(false);
        setConfirming(null);
        reportError(apiError);
      });
  }, [username, onChanged, onClose, reportError]);

  const restore = useCallback(() => {
    adminApi
      .restoreAccount(username)
      .then(() => {
        toast.success(fillCopy(copy.toast.restored, { u: username }), { prefix: false });
        onChanged?.();
        reload();
      })
      .catch(reportError);
  }, [username, onChanged, reload, reportError]);

  const confirmResetPassword = useCallback(() => {
    setBusy(true);
    adminApi
      .resetAccountPassword(username)
      .then((result) => {
        setBusy(false);
        setConfirming(null);
        if (result?.temporaryPassword) setTempPassword({ password: result.temporaryPassword });
        onChanged?.();
      })
      .catch((apiError) => {
        setBusy(false);
        setConfirming(null);
        reportError(apiError);
      });
  }, [username, onChanged, reportError]);

  const revoke = useCallback(
    (sessionId) => {
      adminApi
        .revokeSession(sessionId)
        .then(() => {
          toast.success(fillCopy(copy.toast.sessionRevoked, { u: username }), { prefix: false });
          reload();
        })
        .catch(reportError);
    },
    [username, reload, reportError],
  );

  const viewAs = useCallback(() => {
    adminApi
      .startViewAs(username)
      .then(() => window.location.reload())
      .catch(reportError);
  }, [username, reportError]);

  const permissionCount = permissions ? Object.values(permissions).filter(Boolean).length : 0;
  const sessions = detail?.sessions ?? [];
  const activity = detail?.recentActivity ?? [];

  return (
    <Dialog open onOpenChange={(next) => (!next ? onClose() : null)}>
      <DialogContent
        hideClose
        className="fixed inset-y-0 right-0 left-auto flex h-full w-full max-w-[480px] translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none border-l border-ds-border-subtle bg-ds-surface-overlay p-5 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[480px]"
        aria-label={copy.panel.aria}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <DialogTitle className="text-base font-semibold text-ds-text-primary">
              {account?.name ?? username}
            </DialogTitle>
            <span className="font-mono text-xs text-ds-text-muted">{username}</span>
          </div>
          <DialogClose asChild>
            <button
              type="button"
              aria-label={copy.panel.closeAria}
              className="rounded-md p-1 text-ds-text-secondary hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </DialogClose>
        </div>

        {loading ? (
          <p className="py-6 text-sm text-ds-text-muted" role="status">
            {FRAME.loading}
          </p>
        ) : null}

        {!loading && error ? (
          <p className="py-6 text-sm text-ds-text-secondary" role="alert">
            {error}
          </p>
        ) : null}

        {!loading && !error && account ? (
          <div className="flex flex-col gap-4 pt-3">
            <FactsSection
              account={account}
              role={role}
              roleOptions={listRoleOptions()}
              staffWithoutAccount={staffWithoutAccount}
              editingMember={editingMember}
              onEditMember={() => setEditingMember(true)}
              onChangeRole={changeRole}
              onChangeMember={changeMember}
            />

            <p className="text-xs text-ds-text-muted">{copy.panel.roleHint}</p>

            <section aria-label={fillCopy(copy.panel.permissionsHeading, { n: permissionCount })}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-ds-text-primary">
                  {fillCopy(copy.panel.permissionsHeading, { n: permissionCount })}
                </h3>
                {account.status !== "deleted" ? (
                  <button type="button" className="text-xs text-ds-accent underline-offset-2 hover:underline" onClick={resetToRole}>
                    {fillCopy(copy.panel.resetToRole, { "vai trò": roleLabel })}
                  </button>
                ) : null}
              </div>
              {permissions ? (
                <PermissionTable
                  permissions={permissions}
                  template={template}
                  disabled={account.status === "deleted"}
                  onToggle={togglePermission}
                />
              ) : null}
            </section>

            <SessionsSection sessions={sessions} accountStatus={account.status} onRevoke={revoke} />

            <ActivitySection activity={activity} username={username} onOpenView={onOpenView} />

            <PanelActions
              account={account}
              isSelf={isSelf}
              onViewAs={viewAs}
              onResetPassword={() => setConfirming("reset")}
              onSetStatus={setStatus}
              onDelete={() => setConfirming("delete")}
              onRestore={restore}
            />
          </div>
        ) : null}
      </DialogContent>

      {confirming === "reset" ? (
        <ResetPasswordDialog username={username} busy={busy} onCancel={() => setConfirming(null)} onConfirm={confirmResetPassword} />
      ) : null}

      {confirming === "delete" ? (
        <AlertDialog open onOpenChange={(next) => (!next && !busy ? setConfirming(null) : null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{fillCopy(copy.deleteConfirm.title, { u: username })}</AlertDialogTitle>
              <AlertDialogDescription>{copy.deleteConfirm.body}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy} onClick={() => setConfirming(null)}>
                {copy.deleteConfirm.cancel}
              </AlertDialogCancel>
              <AlertDialogAction disabled={busy} onClick={confirmDelete}>
                {copy.deleteConfirm.confirm}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}

      {tempPassword ? (
        <TemporaryPasswordDialog username={username} password={tempPassword.password} onClose={() => setTempPassword(null)} />
      ) : null}
    </Dialog>
  );
}
