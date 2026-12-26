import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { toast } from "@/shared/toast";
import { Button } from "@/components/ui/button";
import { adminApi } from "../adminApi.js";
import { BACKUP as copy, FRAME, fillCopy } from "../adminCopy.js";
import { formatDateTime, formatNumber } from "../adminFormat.js";
import { FolderDialog, UndoRestoreDialog } from "./BackupDialogs.jsx";
import BackupTable from "./BackupTable.jsx";
import RestoreDialog from "./RestoreDialog.jsx";
import { backupTimestampFromId, resolveBackupHeadline } from "./backupHeadline.js";

// admin-area-upgrade D5 (design 8.3, 10.6): muc Sao luu — banner hoan tac khi co lastRestore,
// headline 4 trang thai (ok / never / stale / off), thanh cai dat lich + doi thu muc +
// khoi phuc tu file + sao luu ngay, bang danh sach ban sao luu, hop thoai khoi phuc.

const SELECT_CLASS =
  "h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

const HOURS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);
const KEEP_VALUES = [7, 14, 30, 60];

function buildTimeOptions(currentTime) {
  if (!currentTime || HOURS.includes(currentTime)) return HOURS;
  return [...HOURS, currentTime].sort();
}

export default function AdminBackupView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [importingLarge, setImportingLarge] = useState(false);
  const [largeImportName, setLargeImportName] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const fileInputRef = useRef(null);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    adminApi
      .getBackups()
      .then((result) => {
        setData(result);
        setNow(new Date());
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

  const settings = useMemo(
    () => data?.settings ?? { enabled: true, time: "03:00", keep: 14, directory: null },
    [data],
  );
  const items = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
  const headline = useMemo(() => (data ? resolveBackupHeadline(data, now) : null), [data, now]);
  const timeOptions = useMemo(() => buildTimeOptions(settings.time), [settings.time]);

  const saveSettings = useCallback(
    async (patch, { throwOnError = false } = {}) => {
      setSavingSettings(true);
      try {
        await adminApi.updateBackupSettings({ ...settings, ...patch });
        toast.success(copy.toasts.settingsSaved, { prefix: false });
        load();
      } catch (apiError) {
        if (throwOnError) throw apiError;
        toast.error(apiError?.message || copy.toasts.actionError, { prefix: false });
      } finally {
        setSavingSettings(false);
      }
    },
    [settings, load],
  );

  const runBackupNow = useCallback(async () => {
    if (backingUp) return;
    setBackingUp(true);
    try {
      const result = await adminApi.runBackup();
      toast.success(copy.toasts.backedUp, { prefix: false });
      const createdSize = Number(result?.item?.sizeBytes ?? result?.sizeBytes ?? 0);
      const uploadLimit = Number(data?.maxUploadBytes) || 64 * 1024 * 1024;
      if (createdSize > uploadLimit) {
        toast.error(copy.toolbar.createdTooLarge, { prefix: false });
      }
      load();
    } catch (apiError) {
      toast.error(apiError?.message || copy.toasts.actionError, { prefix: false });
    } finally {
      setBackingUp(false);
    }
  }, [backingUp, load, data?.maxUploadBytes]);

  const handleFileChosen = useCallback(
    async (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file || uploading) return;
      const uploadLimit = Number(data?.maxUploadBytes) || 64 * 1024 * 1024;
      if (file.size > uploadLimit) {
        toast.error(copy.toolbar.uploadTooLarge, { prefix: false });
        return;
      }
      setUploading(true);
      try {
        const result = await adminApi.uploadBackup(file);
        const item = result?.item ?? result;
        load();
        if (item?.id) {
          setRestoreTarget(item);
        }
      } catch (apiError) {
        toast.error(apiError?.message || copy.toasts.actionError, { prefix: false });
      } finally {
        setUploading(false);
      }
    },
    [uploading, load, data?.maxUploadBytes],
  );

  const handleLargeImport = useCallback(async () => {
    const name = largeImportName.trim();
    if (!name || importingLarge) return;
    setImportingLarge(true);
    try {
      const result = await adminApi.importServerBackup(name);
      const item = result?.item ?? result;
      setLargeImportName("");
      load();
      if (item?.id) {
        setRestoreTarget(item);
      }
    } catch (apiError) {
      toast.error(apiError?.message || copy.toasts.actionError, { prefix: false });
    } finally {
      setImportingLarge(false);
    }
  }, [largeImportName, importingLarge, load]);

  const handleDownload = useCallback(async (id) => {
    try {
      await adminApi.downloadBackup(id);
    } catch (apiError) {
      toast.error(apiError?.message || copy.toasts.downloadError, { prefix: false });
    }
  }, []);

  const confirmUndo = useCallback(async () => {
    if (undoing) return;
    setUndoing(true);
    try {
      await adminApi.undoRestore();
      toast.success(copy.toasts.undone, { prefix: false });
      setUndoOpen(false);
      load();
    } catch (apiError) {
      toast.error(apiError?.message || copy.toasts.actionError, { prefix: false });
    } finally {
      setUndoing(false);
    }
  }, [undoing, load]);

  const restoredStamp = useMemo(() => {
    if (!data?.lastRestore) return null;
    const restoredItem = items.find((item) => item.id === data.lastRestore.backupId);
    const sourceAt = restoredItem?.createdAt || backupTimestampFromId(data.lastRestore.backupId);
    return {
      source: sourceAt ? formatDateTime(sourceAt, now) : FRAME.empty,
      at: formatDateTime(data.lastRestore.at, now),
    };
  }, [data, items, now]);

  if (loading && !data) {
    return (
      <p className="py-6 text-sm text-ds-text-muted" role="status">
        {FRAME.loading}
      </p>
    );
  }

  if (failed && !data) {
    return (
      <div className="py-6">
        <p className="text-sm text-ds-text-secondary" role="alert">
          {FRAME.loadError}
        </p>
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={load}>
          {FRAME.reload}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3" data-testid="admin-backup-view">
      {restoredStamp ? (
        <div
          className="flex flex-wrap items-center gap-2 rounded-md border border-ds-warning-text/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text"
          role="status"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {fillCopy(copy.restoredBanner.text, { bản: restoredStamp.source, lúc: restoredStamp.at })}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => setUndoOpen(true)}>
            {copy.restoredBanner.undo}
          </Button>
        </div>
      ) : null}

      {headline ? (
        <div
          role={headline.status === "stale" ? "alert" : undefined}
          className={cn(
            "flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm",
            headline.status === "ok" && "border-ds-border-subtle bg-ds-surface-card text-ds-text-primary",
            headline.status === "stale" && "border-ds-destructive/40 bg-ds-destructive-soft text-ds-destructive",
            (headline.status === "never" || headline.status === "off") &&
              "border-ds-border-subtle bg-ds-surface-card text-ds-text-secondary",
          )}
        >
          {headline.status === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-ds-success-text" aria-hidden="true" />
          ) : headline.status === "stale" ? (
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-ds-text-muted" aria-hidden="true" />
          )}
          <p className="min-w-0 flex-1">
            {headline.status === "ok" ? (
              <>
                <strong className="font-semibold">
                  {fillCopy(copy.headline.ok, { giờ: formatDateTime(headline.latest.createdAt, now) })}
                </strong>
                {headline.nextRunAt ? (
                  <> {fillCopy(copy.headline.next, { giờ: formatDateTime(headline.nextRunAt, now) })}</>
                ) : null}
              </>
            ) : headline.status === "stale" ? (
              <>
                <strong className="font-semibold">
                  {fillCopy(copy.headline.stale, { d: formatNumber(headline.days) })}
                </strong>
                {headline.lastError ? <> {headline.lastError}</> : null}
              </>
            ) : headline.status === "never" ? (
              copy.headline.never
            ) : (
              copy.headline.off
            )}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-ds-text-primary">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={settings.enabled}
              disabled={savingSettings}
              onChange={(event) => saveSettings({ enabled: event.target.checked })}
              className="h-4 w-4 rounded border-ds-border-strong accent-ds-accent"
            />
            <span>{copy.toolbar.autoLabel}</span>
          </label>
          <select
            aria-label={copy.toolbar.timeAria}
            value={settings.time}
            disabled={savingSettings}
            onChange={(event) => saveSettings({ time: event.target.value })}
            className={SELECT_CLASS}
          >
            {timeOptions.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </div>

        <label className="inline-flex items-center gap-1.5 text-sm text-ds-text-primary">
          <span>{copy.toolbar.keepLabel}</span>
          <select
            aria-label={copy.toolbar.keepLabel}
            value={String(settings.keep)}
            disabled={savingSettings}
            onChange={(event) => saveSettings({ keep: Number(event.target.value) })}
            className={SELECT_CLASS}
          >
            {KEEP_VALUES.map((count) => (
              <option key={count} value={String(count)}>
                {copy.toolbar.keepOptions[count]}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-2 text-sm text-ds-text-secondary">
          <span>
            {fillCopy(copy.toolbar.saveAt, {
              "thư mục":
                settings.directory ||
                (data?.directoryLocked
                  ? fillCopy(copy.toolbar.dockerDirectory, {
                      "thư mục": data?.volumeDirectory || "/app/backups",
                    })
                  : copy.toolbar.defaultDirectory),
            })}
          </span>
          <button
            type="button"
            onClick={() => setFolderOpen(true)}
            className="text-sm font-medium text-ds-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            {copy.toolbar.changeFolder}
          </button>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".kpibak"
            className="sr-only"
            aria-label={copy.toolbar.restoreFromFile}
            onChange={handleFileChosen}
          />
          <Button type="button" variant="outline" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
            {copy.toolbar.restoreFromFile}
          </Button>
          <Button type="button" disabled={backingUp} onClick={runBackupNow}>
            {backingUp ? copy.toolbar.running : copy.toolbar.runNow}
          </Button>
        </div>
      </div>

      <p className="text-sm text-ds-text-secondary">{copy.toolbar.uploadLimit}</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-56 flex-col gap-1 text-sm text-ds-text-primary">
          <span>{copy.toolbar.largeImportLabel}</span>
          <input
            type="text"
            value={largeImportName}
            onChange={(event) => setLargeImportName(event.target.value)}
            placeholder={copy.toolbar.largeImportPlaceholder}
            className={SELECT_CLASS}
          />
        </label>
        <Button type="button" variant="outline" disabled={importingLarge || !largeImportName.trim()} onClick={handleLargeImport}>
          {copy.toolbar.largeImportAction}
        </Button>
      </div>

      <BackupTable
        items={items}
        now={now}
        onDownload={handleDownload}
        onRestore={(item) => setRestoreTarget(item)}
      />

      {folderOpen ? (
        <FolderDialog
          initialDirectory={settings.directory}
          directoryLocked={Boolean(data?.directoryLocked)}
          volumeDirectory={data?.volumeDirectory || ""}
          onCancel={() => setFolderOpen(false)}
          onSave={async (directory) => {
            await saveSettings({ directory }, { throwOnError: true });
            setFolderOpen(false);
          }}
        />
      ) : null}

      {undoOpen ? (
        <UndoRestoreDialog busy={undoing} onCancel={() => setUndoOpen(false)} onConfirm={confirmUndo} />
      ) : null}

      {restoreTarget ? (
        <RestoreDialog
          backup={restoreTarget}
          onClose={() => setRestoreTarget(null)}
          onRestored={() => {
            setRestoreTarget(null);
            load();
          }}
        />
      ) : null}
    </div>
  );
}
