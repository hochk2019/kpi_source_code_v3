import React from "react";
import { XIcon } from "lucide-react";

import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { FRAME, LOG as copy, fillCopy } from "../adminCopy.js";
import { formatDateTime } from "../adminFormat.js";

// admin-area-upgrade D2 (design 6.3, 10.3): panel chi tiet mot dong nhat ky — drawer phai theo
// mau SlipDetailPanel (hideClose + mot nut X). Tieu de la nhan khu vuc; facts Thoi gian/Nguoi
// thuc hien/Doi tuong tu LogItem, sau do den facts cua may chu; bang thay doi Muc/Truoc/Sau.
// Panel chi doc: nhat ky khong ai sua hay xoa duoc, nen khong co lenh ghi nao o day.

function FactRow({ label, children }) {
  return (
    <div className="flex gap-2 text-sm leading-6">
      <span className="w-28 shrink-0 text-ds-text-secondary">{label}</span>
      <span className="min-w-0 flex-1 text-ds-text-primary">{children}</span>
    </div>
  );
}

const cell = "px-3 py-1.5 align-top text-sm";

export default function LogDetailPanel({ detail, loading = false, error = null, onClose, onViewActor }) {
  const item = detail?.item ?? null;
  return (
    <Dialog open onOpenChange={(next) => (!next ? onClose() : null)}>
      <DialogContent
        hideClose
        className="fixed inset-y-0 right-0 left-auto flex h-full w-full max-w-[480px] translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none border-l border-ds-border-subtle bg-ds-surface-overlay p-5 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[480px]"
        aria-label={item?.areaLabel ?? copy.detail.actionHeading}
      >
        <div className="flex items-start justify-between gap-3">
          <DialogTitle className="text-base font-semibold text-ds-text-primary">
            {item?.areaLabel ?? copy.detail.actionHeading}
          </DialogTitle>
          <DialogClose asChild>
            <button
              type="button"
              aria-label={copy.detail.closeAria}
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

        {!loading && !error && item ? (
          <div className="flex flex-col gap-5 pt-4">
            <section aria-label={copy.detail.actionHeading}>
              <h3 className="text-sm font-semibold text-ds-text-primary">{copy.detail.actionHeading}</h3>
              <p className="pt-1 text-sm text-ds-text-primary">{item.summary}</p>
            </section>

            <div className="flex flex-col gap-0.5">
              <FactRow label={copy.detail.factTime}>{formatDateTime(item.at)}</FactRow>
              <FactRow label={copy.detail.factActor}>{item.actorName}</FactRow>
              <FactRow label={copy.detail.factSubject}>
                {item.subject?.label ?? copy.detail.noSubject}
              </FactRow>
              {(item.facts ?? []).map((fact, index) => (
                <FactRow key={`${fact.label}-${index}`} label={fact.label}>
                  {fact.value}
                </FactRow>
              ))}
            </div>

            <section aria-label={copy.detail.changesHeading}>
              <h3 className="text-sm font-semibold text-ds-text-primary">{copy.detail.changesHeading}</h3>
              {Array.isArray(item.changes) && item.changes.length > 0 ? (
                <table className="mt-2 w-full border-collapse">
                  <thead>
                    <tr className="border-b border-ds-border-subtle text-left text-xs font-medium text-ds-text-muted">
                      {copy.detail.changesHead.map((head) => (
                        <th key={head} scope="col" className={cell}>
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {item.changes.map((change, index) => (
                      <tr key={`${change.label}-${index}`} className="border-b border-ds-border-subtle last:border-0">
                        <td className={cell}>{change.label}</td>
                        <td className={cell}>{change.before}</td>
                        <td className={cell}>{change.after}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="pt-2 text-sm text-ds-text-secondary">{copy.detail.noChanges}</p>
              )}
            </section>

            <div className="flex flex-wrap items-center gap-2 border-t border-ds-border-subtle pt-4">
              {item.subject?.href ? (
                <a
                  href={item.subject.href}
                  className="inline-flex h-9 items-center rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm font-medium text-ds-text-primary transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
                >
                  {fillCopy(copy.detail.openSubject, { 'đối tượng': item.subject.label })}
                </a>
              ) : null}
              {item.actor || item.actorName ? (
                <button
                  type="button"
                  onClick={() => onViewActor(item)}
                  className="inline-flex h-9 items-center rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm font-medium text-ds-text-primary transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
                >
                  {fillCopy(copy.detail.viewActor, { 'người': item.actorName })}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
