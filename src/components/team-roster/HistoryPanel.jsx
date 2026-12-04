import React, { useEffect, useState } from "react";
import { XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { eventText } from "./model/eventText.js";
import { HISTORY_PANEL, fillCopy } from "./teamRosterCopy.js";

// Panel Lịch sử (design 6.5): mới nhất trước, 50 dòng một trang, "Xem thêm" nối trang tiếp theo
// bằng before=nextBefore. Mỗi dòng: câu eventText rồi "<người làm>, hh:mm dd/mm/yyyy".

const pad2 = (value) => String(value).padStart(2, "0");
const formatEventTime = (iso) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())} ${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
};

export default function HistoryPanel({ open, api, onClose }) {
  const copy = HISTORY_PANEL;
  const [events, setEvents] = useState([]);
  const [nextBefore, setNextBefore] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setEvents([]);
    setNextBefore(null);
    setLoading(true);
    setError("");
    api.getHistory()
      .then((result) => {
        if (cancelled) return;
        setEvents(result?.events ?? []);
        setNextBefore(result?.nextBefore ?? null);
      })
      .catch((cause) => { if (!cancelled) setError(cause?.message || String(cause || "")); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, api]);

  const showMore = async () => {
    if (loading || nextBefore === null) return;
    setLoading(true);
    setError("");
    try {
      const result = await api.getHistory({ before: nextBefore });
      setEvents((current) => [...current, ...(result?.events ?? [])]);
      setNextBefore(result?.nextBefore ?? null);
    } catch (cause) {
      setError(cause?.message || String(cause || ""));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent hideClose
        className="fixed inset-y-0 right-0 left-auto flex h-full w-full max-w-[480px] translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none border-l border-ds-border-subtle bg-ds-surface-overlay p-5 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[480px]"
        aria-label="Lịch sử"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <DialogTitle className="text-base font-semibold text-ds-text-primary">Lịch sử</DialogTitle>
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Đóng"
              className="rounded p-1 text-ds-text-secondary hover:bg-ds-surface-muted hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </DialogClose>
        </div>

        {error ? (
          <p role="alert" className="mb-3 rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive">
            {error}
          </p>
        ) : null}

        <ol className="flex flex-col gap-3">
          {events.map((event) => (
            <li key={event.id} className="flex flex-col gap-0.5">
              <span className="text-sm text-ds-text-primary">{eventText(event)}</span>
              <span className="text-xs text-ds-text-muted">
                {fillCopy(copy.eventMeta, { actor: event.actor, at: formatEventTime(event.at) })}
              </span>
            </li>
          ))}
        </ol>

        {nextBefore !== null ? (
          <div className="mt-4">
            <Button type="button" variant="outline" size="sm" disabled={loading} onClick={showMore}>
              {copy.showMore}
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
