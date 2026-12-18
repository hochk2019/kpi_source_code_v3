import React, { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/shared/toast";
import { formatCatalogDateTime } from "../model/slipCatalogModel.js";
import { CATALOG as copy, fillCopy } from "../pointSlipsCopy.js";

const INPUT_CLASS =
  "h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm text-ds-text-primary placeholder:text-ds-text-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring";

export default function SlipCatalogHistoryTab({
  versions = [],
  loading = false,
  error = "",
  currentVersion = 0,
  baseVersion = 0,
  canManage = false,
  hasChanges = false,
  onRetry = () => {},
  onFetchVersion = async () => ({ changes: [] }),
  onRestoreVersion = async () => ({}),
  onRestored = () => {},
  onReloadCatalog = () => {},
}) {
  const [expandedVersion, setExpandedVersion] = useState(null);
  const [detailsByVersion, setDetailsByVersion] = useState({});
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoreNote, setRestoreNote] = useState("");
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState("");
  const [restoreConflict, setRestoreConflict] = useState(false);

  useEffect(() => {
    setExpandedVersion(null);
    setDetailsByVersion({});
  }, [currentVersion]);

  const toggleExpand = async (versionItem) => {
    const ver = versionItem.version;
    if (expandedVersion === ver) {
      setExpandedVersion(null);
      return;
    }
    setExpandedVersion(ver);
    setDetailError("");
    if (Array.isArray(versionItem.changes)) {
      setDetailsByVersion((prev) => ({ ...prev, [ver]: versionItem.changes }));
      return;
    }
    if (detailsByVersion[ver]) return;
    setDetailLoading(true);
    try {
      const detail = await onFetchVersion(ver);
      setDetailsByVersion((prev) => ({ ...prev, [ver]: Array.isArray(detail?.changes) ? detail.changes : [] }));
    } catch (err) {
      setDetailError(err?.message ?? String(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const openRestoreDialog = (versionItem) => {
    setRestoreTarget(versionItem);
    setRestoreNote("");
    setRestoreError("");
    setRestoreConflict(false);
  };

  const confirmRestore = async (event) => {
    event.preventDefault();
    if (!restoreTarget || restoreBusy) return;
    setRestoreBusy(true);
    setRestoreError("");
    setRestoreConflict(false);
    try {
      const result = await onRestoreVersion(restoreTarget.version, {
        baseVersion,
        note: restoreNote.trim(),
      });
      const nextVer = result?.version?.version ?? result?.catalog?.version ?? "";
      toast.success(fillCopy(copy.toastRestored, { version: nextVer }), { prefix: false });
      setRestoreTarget(null);
      onRestored(result);
    } catch (err) {
      const isConflict = err?.status === 409 || err?.code === "catalog_conflict";
      setRestoreConflict(isConflict);
      setRestoreError(isConflict ? (err?.message || copy.conflictError) : (err?.message ?? String(err)));
    } finally {
      setRestoreBusy(false);
    }
  };

  if (loading && versions.length === 0) {
    return <p className="py-6 text-sm text-ds-text-muted">{copy.loading}</p>;
  }

  if (error && versions.length === 0) {
    return (
      <div className="flex flex-col items-start gap-2 py-4">
        <p role="alert" className="text-sm text-ds-destructive-text">
          {error}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {copy.reload}
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-2.5">
        {versions.map((item) => {
          const isCurrent = item.version === currentVersion;
          const isExpanded = expandedVersion === item.version;
          const changes = detailsByVersion[item.version] ?? (Array.isArray(item.changes) ? item.changes : null);
          const changeCount = item.changeCount ?? changes?.length ?? 0;

          return (
            <div
              key={item.version}
              className="rounded-md border border-ds-border-subtle bg-ds-surface-card"
            >
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => void toggleExpand(item)}
                className="flex w-full items-start justify-between gap-3 rounded-md px-3.5 py-3 text-left transition-colors hover:bg-ds-surface-muted/60 focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ds-text-primary">
                      {fillCopy(copy.versionCardTitle, { version: item.version })}
                    </span>
                    {isCurrent ? (
                      <span className="rounded bg-ds-accent-soft px-1.5 py-0.5 text-xs font-medium text-ds-accent-strong">
                        {copy.versionCurrent}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-ds-text-muted">
                    {formatCatalogDateTime(item.savedAt)} · {item.savedBy}
                  </p>
                  {item.note ? (
                    <p className="mt-1 text-sm text-ds-text-secondary">{item.note}</p>
                  ) : null}
                </div>
                <span className="shrink-0 text-xs tabular-nums text-ds-text-muted">
                  {fillCopy(copy.versionChangeCount, { n: changeCount })}
                </span>
              </button>

              {isExpanded ? (
                <div className="border-t border-ds-border-subtle px-3.5 py-3">
                  {detailLoading && !changes ? (
                    <p className="text-xs text-ds-text-muted">{copy.loading}</p>
                  ) : detailError && !changes ? (
                    <p role="alert" className="text-xs text-ds-destructive-text">
                      {detailError}
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1 text-sm text-ds-text-primary">
                      {(changes ?? []).map((line, idx) => (
                        <li key={`${item.version}-chg-${idx}`}>{line}</li>
                      ))}
                    </ul>
                  )}

                  {canManage && !isCurrent ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={hasChanges}
                        onClick={() => openRestoreDialog(item)}
                      >
                        {copy.restoreBtn}
                      </Button>
                      {hasChanges ? (
                        <span className="text-xs text-ds-text-muted">{copy.restoreBlockedHint}</span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <Dialog open={Boolean(restoreTarget)} onOpenChange={(next) => (!next && !restoreBusy ? setRestoreTarget(null) : null)}>
        <DialogContent
          className="sm:max-w-[460px]"
          aria-label={restoreTarget ? fillCopy(copy.restoreTitle, { version: restoreTarget.version }) : ""}
        >
          <DialogTitle className="text-base font-semibold text-ds-text-primary">
            {restoreTarget ? fillCopy(copy.restoreTitle, { version: restoreTarget.version }) : ""}
          </DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">
            {restoreTarget ? fillCopy(copy.restoreBody, { version: restoreTarget.version }) : ""}
          </DialogDescription>
          <form className="flex flex-col gap-3" onSubmit={confirmRestore}>
            <div className="flex flex-col gap-1">
              <label htmlFor="catalog-restore-note" className="text-sm font-medium text-ds-text-primary">
                {copy.versionNoteLabel}
              </label>
              <input
                id="catalog-restore-note"
                type="text"
                maxLength={200}
                value={restoreNote}
                onChange={(event) => setRestoreNote(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {restoreError ? (
              <div className="flex flex-col gap-2">
                <p role="alert" className="text-sm text-ds-destructive-text">
                  {restoreError}
                </p>
                {restoreConflict ? (
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRestoreTarget(null);
                        onReloadCatalog();
                      }}
                    >
                      {copy.reloadCatalog}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={restoreBusy}
                onClick={() => setRestoreTarget(null)}
              >
                {copy.cancel}
              </Button>
              <Button type="submit" size="sm" disabled={restoreBusy}>
                {restoreBusy ? copy.saving : copy.restoreConfirm}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
