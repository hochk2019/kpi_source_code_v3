import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { toast } from "@/shared/toast";
import { DateInput } from "@/components/ui/date-input";
import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import { adminApi } from "../adminApi.js";
import { FRAME, LOG as copy, fillCopy } from "../adminCopy.js";
import { formatDateTime, formatNumber } from "../adminFormat.js";
import LogDetailPanel from "./LogDetailPanel.jsx";
import {
  RANGE_IDS,
  filtersToQuery,
  filtersToUrl,
  hasActiveFilter,
  initialFilters,
  readParams,
  writeParams,
} from "./logFilters.js";

// admin-area-upgrade D2 (design 2.4, 6.3, 10.3): muc Nhat ky — bang hop nhat moi nguon, moi nhat
// truoc, 50 dong mot trang. Bo loc q/area/actor/range ghi vao URL va tai lai dung mot lan (o chu
// sau 300 ms). Phan trang "Tai them" voi cursor giu trong state, khong ghi URL (design 2.4).

const SELECT_CLASS =
  "h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";
const DATE_CLASS =
  "h-9 w-36 border-ds-border-strong bg-ds-surface-card text-sm text-ds-text-primary";

const cell = "px-3 py-1.5 align-top text-sm";

export default function AdminLogView() {
  const [filters, setFilters] = useState(initialFilters);
  const [qInput, setQInput] = useState(() => readParams().get("q") || "");
  const [items, setItems] = useState([]);
  const [nextBefore, setNextBefore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [actors, setActors] = useState(() => new Map());
  const [openEventId, setOpenEventId] = useState(() => readParams().get("event") || null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const requestSeq = useRef(0);

  const commitFilters = useCallback((patch) => {
    setFilters((prev) => {
      const next = { ...prev, ...patch };
      writeParams(filtersToUrl(next));
      return next;
    });
  }, []);

  // O chu tim kiem: sau 300 ms ngung go moi ghi vao bo loc (mot refetch duy nhat theo sau).
  useEffect(() => {
    if (qInput === filters.q) return undefined;
    const timer = setTimeout(() => commitFilters({ q: qInput }), 300);
    return () => clearTimeout(timer);
  }, [qInput, filters.q, commitFilters]);

  // Tai trang dau moi khi bo loc thay doi; bo qua cau tra loi cua request cu.
  useEffect(() => {
    const seq = ++requestSeq.current;
    let cancelled = false;
    setItems([]);
    setNextBefore(null);
    setLoading(true);
    setFailed(false);
    adminApi
      .getLog(filtersToQuery(filters))
      .then((result) => {
        if (cancelled || seq !== requestSeq.current) return;
        const pageItems = Array.isArray(result?.items) ? result.items : [];
        setItems(pageItems);
        setNextBefore(result?.nextBefore ?? null);
        setActors((prev) => {
          const next = new Map(prev);
          for (const item of pageItems) {
            const key = item.actor || "system";
            if (!next.has(key)) next.set(key, item.actorName);
          }
          return next;
        });
        setLoading(false);
      })
      .catch(() => {
        if (cancelled || seq !== requestSeq.current) return;
        setFailed(true);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const loadMore = useCallback(() => {
    if (!nextBefore) return;
    const seq = ++requestSeq.current;
    adminApi
      .getLog({ ...filtersToQuery(filters), before: nextBefore })
      .then((result) => {
        if (seq !== requestSeq.current) return;
        const pageItems = Array.isArray(result?.items) ? result.items : [];
        setItems((prev) => [...prev, ...pageItems]);
        setNextBefore(result?.nextBefore ?? null);
        setActors((prev) => {
          const next = new Map(prev);
          for (const item of pageItems) {
            const key = item.actor || "system";
            if (!next.has(key)) next.set(key, item.actorName);
          }
          return next;
        });
      })
      .catch(() => toast.error(FRAME.loadError, { prefix: false }));
  }, [filters, nextBefore]);

  // Panel chi tiet: nap khi `event` thay doi.
  useEffect(() => {
    if (!openEventId) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    adminApi
      .getLogDetail(openEventId)
      .then((result) => {
        if (cancelled) return;
        setDetail(result);
        setDetailLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setDetail(null);
        setDetailError(error?.message || copy.detail.notFound);
        setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [openEventId]);

  const openEvent = useCallback((id) => {
    writeParams({ event: id });
    setOpenEventId(id);
  }, []);

  const closeEvent = useCallback(() => {
    writeParams({ event: null });
    setOpenEventId(null);
  }, []);

  const viewActor = useCallback(
    (item) => {
      closeEvent();
      commitFilters({ actor: item.actor || "system" });
    },
    [closeEvent, commitFilters],
  );

  const clearFilters = useCallback(() => {
    setQInput("");
    commitFilters({ q: "", area: "", actor: "", range: "7d", from: "", to: "" });
  }, [commitFilters]);

  const downloadCsv = useCallback(() => {
    adminApi.downloadLogCsv(filtersToQuery(filters)).catch((error) => {
      toast.error(error?.message || FRAME.loadError, { prefix: false });
    });
  }, [filters]);

  const actorOptions = useMemo(() => {
    const entries = [...actors.entries()];
    if (filters.actor && !actors.has(filters.actor)) {
      entries.unshift([filters.actor, filters.actor]);
    }
    return entries;
  }, [actors, filters.actor]);

  return (
    <div className="flex flex-col gap-2" data-testid="admin-log-view">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          label={copy.searchPlaceholder}
          hideLabel
          value={qInput}
          onChange={(event) => setQInput(event.target.value)}
          onClear={() => setQInput("")}
          placeholder={copy.searchPlaceholder}
          className="w-72"
          aria-label={copy.searchPlaceholder}
        />
        <select
          aria-label={copy.aria.area}
          className={SELECT_CLASS}
          value={filters.area}
          onChange={(event) => commitFilters({ area: event.target.value })}
        >
          <option value="">{copy.everyArea}</option>
          {Object.entries(copy.areas).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label={copy.aria.actor}
          className={SELECT_CLASS}
          value={filters.actor}
          onChange={(event) => commitFilters({ actor: event.target.value })}
        >
          <option value="">{copy.everyActor}</option>
          {actorOptions.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label={copy.aria.range}
          className={SELECT_CLASS}
          value={filters.range}
          onChange={(event) => commitFilters({ range: event.target.value })}
        >
          {RANGE_IDS.map((id) => (
            <option key={id} value={id}>
              {copy.ranges[id]}
            </option>
          ))}
        </select>
        {filters.range === "custom" ? (
          <>
            <DateInput
              aria-label={copy.aria.from}
              className={DATE_CLASS}
              value={filters.from}
              onChange={(event) => commitFilters({ from: event.target.value })}
            />
            <DateInput
              aria-label={copy.aria.to}
              className={DATE_CLASS}
              value={filters.to}
              onChange={(event) => commitFilters({ to: event.target.value })}
            />
          </>
        ) : null}
        {hasActiveFilter(filters) ? (
          <button
            type="button"
            onClick={clearFilters}
            className="h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm font-medium text-ds-text-secondary transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            {copy.clearFilters}
          </button>
        ) : null}
        <div className="ml-auto">
          <button
            type="button"
            onClick={downloadCsv}
            className="h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm font-medium text-ds-text-secondary transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            {copy.downloadCsv}
          </button>
        </div>
      </div>

      {failed ? (
        <div className="flex flex-wrap items-center gap-3 py-6" role="alert">
          <p className="text-sm text-ds-text-secondary">{FRAME.loadError}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-ds-border-subtle bg-ds-surface-card">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-ds-border-subtle text-left text-xs font-medium text-ds-text-muted">
                {copy.head.map((head) => (
                  <th key={head} scope="col" className={cn(cell, "whitespace-nowrap")}>
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => openEvent(item.id)}
                  className={cn(
                    "cursor-pointer border-b border-ds-border-subtle transition-colors last:border-0",
                    "hover:bg-ds-surface-muted",
                    openEventId === item.id && "bg-ds-accent-soft",
                  )}
                >
                  <td className={cn(cell, "whitespace-nowrap tabular-nums text-ds-text-secondary")}>
                    {formatDateTime(item.at, new Date())}
                  </td>
                  <td className={cn(cell, "whitespace-nowrap")}>{item.actorName}</td>
                  <td className={cn(cell, "whitespace-nowrap")}>{item.areaLabel}</td>
                  <td className={cn(cell, "min-w-60")}>
                    <button
                      type="button"
                      className="text-left hover:underline focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
                      onClick={(event) => {
                        event.stopPropagation();
                        openEvent(item.id);
                      }}
                    >
                      {item.summary}
                    </button>
                  </td>
                  <td className={cn(cell, "whitespace-nowrap")}>
                    {item.subject?.href ? (
                      <a
                        href={item.subject.href}
                        onClick={(event) => event.stopPropagation()}
                        className="font-medium text-ds-accent underline-offset-2 hover:underline"
                      >
                        {item.subject.label}
                      </a>
                    ) : (
                      item.subject?.label ?? ""
                    )}
                  </td>
                </tr>
              ))}
              {!loading && items.length === 0 ? (
                <tr>
                  <td colSpan={copy.head.length} className="px-3 py-6 text-center text-sm text-ds-text-secondary">
                    {copy.empty}
                  </td>
                </tr>
              ) : null}
              {loading ? (
                <tr>
                  <td colSpan={copy.head.length} className="px-3 py-6 text-center text-sm text-ds-text-muted">
                    {FRAME.loading}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs text-ds-text-muted">{fillCopy(copy.footer, { n: formatNumber(items.length) })}</p>
        {nextBefore ? (
          <button
            type="button"
            onClick={loadMore}
            className="h-8 rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm font-medium text-ds-text-secondary transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            {copy.loadMore}
          </button>
        ) : null}
      </div>

      {openEventId ? (
        <LogDetailPanel
          detail={detail}
          loading={detailLoading}
          error={detailError}
          onClose={closeEvent}
          onViewActor={viewActor}
        />
      ) : null}
    </div>
  );
}
