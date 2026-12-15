import React, { useCallback, useEffect, useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import { toast } from "@/shared/toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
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
import { adminApi } from "../adminApi.js";
import { ACCESS as copy, FRAME, fillCopy } from "../adminCopy.js";
import { readParams, writeParams } from "../adminUrl.js";
import { SessionsTable, MachinesTable, LoginsTable } from "./AccessTables.jsx";
import { machinePrimaryName } from "./accessMachine.js";

// admin-area-upgrade D4 (design 10.5, 7.4): muc Truy cap — strip 4 o bam duoc (mo che do tuong
// ung), seg 3 che do ghi `mode` len URL, bang phien/may/lich su dang nhap. Che do lich su tai
// rieng bang cursor (Tai them), khong ghi cursor len URL (design 2.4).

const MODE_IDS = ["sessions", "machines", "logins"];

function initialMode() {
  const mode = readParams().get("mode");
  return MODE_IDS.includes(mode) ? mode : "sessions";
}

function StripCell({ count, label, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-0 flex-col gap-0.5 rounded-sm px-4 py-1 text-left transition-colors first:pl-0 hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
    >
      <span className="flex min-w-0 flex-col gap-0.5 text-xs text-ds-text-secondary">
        <b className={cn("text-base font-semibold tabular-nums", active ? "text-ds-accent" : "text-ds-text-primary")}>{count}</b>
        {label}
      </span>
    </button>
  );
}

export default function AdminAccessView() {
  const [mode, setMode] = useState(initialMode);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loginItems, setLoginItems] = useState([]);
  const [loginBefore, setLoginBefore] = useState(null);
  const [loginsLoaded, setLoginsLoaded] = useState(false);
  const [nameTarget, setNameTarget] = useState(null);
  const [nameInput, setNameInput] = useState("");
  const [blockTarget, setBlockTarget] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    adminApi
      .getAccess()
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

  const chooseMode = useCallback((next) => {
    setMode(next);
    writeParams({ mode: next });
  }, []);

  // Che do lich su tai rieng, mot lan khi chuyen sang; Tai them noi tiep bang cursor.
  useEffect(() => {
    if (mode !== "logins" || loginsLoaded) return;
    adminApi
      .getAccessLogins({})
      .then((result) => {
        setLoginItems(result.items || []);
        setLoginBefore(result.nextBefore || null);
        setLoginsLoaded(true);
      })
      .catch(() => {
        toast.error(copy.actionError, { prefix: false });
        setLoginsLoaded(true);
      });
  }, [mode, loginsLoaded]);

  const loadMoreLogins = useCallback(() => {
    adminApi
      .getAccessLogins({ before: loginBefore })
      .then((result) => {
        setLoginItems((items) => items.concat(result.items || []));
        setLoginBefore(result.nextBefore || null);
      })
      .catch(() => {
        toast.error(copy.actionError, { prefix: false });
      });
  }, [loginBefore]);

  const revokeSession = useCallback(
    (sessionId) => {
      adminApi
        .revokeSession(sessionId)
        .then(() => {
          load();
        })
        .catch(() => {
          toast.error(copy.actionError, { prefix: false });
        });
    },
    [load],
  );

  const saveMachineName = useCallback(() => {
    if (!nameTarget) return;
    adminApi
      .patchMachine(nameTarget.ip, { label: nameInput.trim() })
      .then(() => {
        toast.success(copy.nameDialog.toast, { prefix: false });
        setNameTarget(null);
        load();
      })
      .catch(() => {
        toast.error(copy.actionError, { prefix: false });
      });
  }, [nameTarget, nameInput, load]);

  const confirmBlock = useCallback(() => {
    if (!blockTarget) return;
    adminApi
      .patchMachine(blockTarget.ip, { blocked: true })
      .then(() => {
        toast.success(fillCopy(copy.blockDialog.toastBlocked, { máy: machinePrimaryName(blockTarget) }), { prefix: false });
        setBlockTarget(null);
        load();
      })
      .catch((error) => {
        toast.error(error?.message || copy.actionError, { prefix: false });
      });
  }, [blockTarget, load]);

  const unblockMachine = useCallback(
    (machine) => {
      adminApi
        .patchMachine(machine.ip, { blocked: false })
        .then(() => {
          toast.success(fillCopy(copy.blockDialog.toastUnblocked, { máy: machinePrimaryName(machine) }), { prefix: false });
          load();
        })
        .catch(() => {
          toast.error(copy.actionError, { prefix: false });
        });
    },
    [load],
  );

  const summary = useMemo(() => data?.summary || {}, [data]);
  const sessions = useMemo(() => data?.sessions || [], [data]);
  const machines = useMemo(() => data?.machines || [], [data]);
  const forwardingOk = data?.forwarding?.ok !== false;
  const distinctSessionMachines = useMemo(() => new Set(sessions.map((session) => session.ip)).size, [sessions]);

  return (
    <div className="flex flex-col gap-2" data-testid="admin-access-view">
      <div className="flex flex-wrap items-stretch divide-x divide-ds-border-subtle" data-testid="admin-access-strip">
        <StripCell
          count={summary.sessions ?? "—"}
          label={fillCopy(copy.strip.sessions, { n: distinctSessionMachines })}
          active={mode === "sessions"}
          onClick={() => chooseMode("sessions")}
        />
        <StripCell count={summary.machinesToday ?? "—"} label={copy.strip.machinesToday} active={mode === "machines"} onClick={() => chooseMode("machines")} />
        <StripCell count={summary.failedLoginsToday ?? "—"} label={copy.strip.failedLoginsToday} active={mode === "logins"} onClick={() => chooseMode("logins")} />
        <StripCell count={summary.newMachines ?? "—"} label={copy.strip.newMachines} active={false} onClick={() => chooseMode("machines")} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span role="group" aria-label="Chế độ xem" className="flex overflow-hidden rounded-md border border-ds-border-strong">
          {MODE_IDS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => chooseMode(id)}
              aria-pressed={mode === id}
              className={cn(
                "px-3 py-1.5 text-sm transition-colors",
                mode === id ? "bg-ds-accent text-ds-text-inverse" : "bg-ds-surface-card text-ds-text-secondary hover:bg-ds-surface-muted",
              )}
            >
              {copy.modes[id]}
            </button>
          ))}
        </span>
      </div>

      {loading ? (
        <p className="py-6 text-sm text-ds-text-muted" role="status">
          {FRAME.loading}
        </p>
      ) : null}

      {failed ? (
        <div className="py-6">
          <p className="text-sm text-ds-text-secondary" role="alert">
            {FRAME.loadError}
          </p>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={load}>
            {FRAME.reload}
          </Button>
        </div>
      ) : null}

      {!loading && !failed && mode === "sessions" ? <SessionsTable sessions={sessions} onRevoke={revokeSession} /> : null}

      {!loading && !failed && mode === "machines" ? (
        <MachinesTable
          machines={machines}
          forwardingOk={forwardingOk}
          onName={(machine) => {
            setNameTarget(machine);
            setNameInput(machine.label || "");
          }}
          onBlock={setBlockTarget}
          onUnblock={unblockMachine}
        />
      ) : null}

      {!loading && !failed && mode === "logins" ? (
        <>
          <LoginsTable loginItems={loginItems} />
          {loginBefore ? (
            <div className="flex justify-center">
              <Button type="button" variant="outline" size="sm" onClick={loadMoreLogins}>
                {copy.logins.loadMore}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}

      {nameTarget ? (
        <Dialog open onOpenChange={(next) => (!next ? setNameTarget(null) : null)}>
          <DialogContent className="max-w-md" aria-label={fillCopy(copy.nameDialog.title, { ip: nameTarget.ip })}>
            <DialogTitle className="text-base font-semibold text-ds-text-primary">
              {fillCopy(copy.nameDialog.title, { ip: nameTarget.ip })}
            </DialogTitle>
            <div className="pt-2">
              <label htmlFor="machine-name-input" className="block pb-1 text-sm font-medium text-ds-text-primary">
                {copy.nameDialog.field}
              </label>
              <input
                id="machine-name-input"
                value={nameInput}
                onChange={(event) => setNameInput(event.target.value)}
                placeholder={copy.nameDialog.placeholder}
                maxLength={60}
                className="h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary"
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setNameTarget(null)}>
                {copy.nameDialog.cancel}
              </Button>
              <Button type="button" onClick={saveMachineName}>
                {copy.nameDialog.save}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}

      {blockTarget ? (
        <AlertDialog open onOpenChange={(next) => (!next ? setBlockTarget(null) : null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{fillCopy(copy.blockDialog.title, { máy: machinePrimaryName(blockTarget) })}</AlertDialogTitle>
              <AlertDialogDescription>{copy.blockDialog.body}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{copy.blockDialog.cancel}</AlertDialogCancel>
              <AlertDialogAction onClick={confirmBlock}>{copy.blockDialog.confirm}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
}
