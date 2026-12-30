import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { canEditKpiRules } from "@/hooks/useKpiPermissions.js";
import { toast } from "@/shared/toast";
import { Button } from "@/components/ui/button.tsx";
import { buttonVariants } from "@/components/ui/button-variants.js";
import { StatusBadge } from "@/components/designSystem/primitives.jsx";
import { adminApi } from "../adminApi.js";
import { FRAME, STATUS as copy, fillCopy } from "../adminCopy.js";
import { formatBytes, formatDateTime, formatNumber } from "../adminFormat.js";

// admin-area-upgrade D1 (design 5.1, 10.2): muc Tinh trang he thong — mot request overview ve
// toan bo noi dung; phan doc loi (degraded) hien partRow thay vi lam hong ca trang.

const SYNC_TONE = { ok: "success", failing: "danger", never: "neutral", off: "neutral", unsupported: "neutral" };

function canAct(permissions, requires = []) {
  const p = permissions || {};
  return p.accountManage === true || requires.some((key) => p[key] === true);
}

function syncValue(sync) {
  const template = copy.strip.syncValue[sync.health] ?? copy.strip.syncValue.never;
  return fillCopy(template, { n: formatNumber(sync.consecutiveFailures) });
}

function StripEntry({ label, value, sub = null, tone = null, onClick = null, href = null, ariaLabel }) {
  const valueClass = cn(
    "text-base font-semibold tabular-nums",
    tone === "danger" ? "text-ds-destructive" : "text-ds-text-primary",
  );
  const body = (
    <>
      <span className="truncate text-xs text-ds-text-muted">{label}</span>
      <span className={valueClass}>{value}</span>
      {sub ? <span className="truncate text-xs text-ds-text-muted">{sub}</span> : null}
    </>
  );
  const shell = "flex min-w-0 flex-col gap-0.5 px-4 py-1 text-left first:pl-0";
  const interactive = "rounded-sm transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring";
  if (href) {
    return <a href={href} aria-label={ariaLabel} className={cn(shell, interactive)}>{body}</a>;
  }
  if (onClick) {
    return <button type="button" onClick={onClick} aria-label={ariaLabel} className={cn(shell, interactive)}>{body}</button>;
  }
  return <div className={shell}>{body}</div>;
}

function Section({ id, title, aside = null, children }) {
  return (
    <section aria-labelledby={id} className="rounded-lg border border-ds-border-subtle bg-ds-surface-card">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ds-border-subtle px-4 py-2.5">
        <h2 id={id} className="text-base font-semibold text-ds-text-primary">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

function LinkButton({ onClick, children }) {
  return (
    <button type="button" onClick={onClick} className="text-sm font-medium text-ds-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
      {children}
    </button>
  );
}

function Facts({ rows }) {
  return (
    <dl className="grid grid-cols-[minmax(9rem,auto)_1fr] gap-x-4 gap-y-2 px-4 py-3 text-sm">
      {rows.map(([label, value]) => (
        <React.Fragment key={label}>
          <dt className="text-ds-text-muted">{label}</dt>
          <dd className="min-w-0 text-ds-text-primary">{value ?? <span className="text-ds-text-muted">{copy.partRow}</span>}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

const cell = "px-4 py-2 align-top";

export default function AdminStatusView({ currentUser, views = [], onOpenView }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const permissions = currentUser?.permissions;

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setData(await adminApi.getOverview());
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runCheck = useCallback(async () => {
    setChecking(true);
    try {
      await adminApi.runDataCheck();
      toast.success(copy.check.done, { prefix: false });
      await load();
    } catch (error) {
      toast.error(error?.message || FRAME.loadError, { prefix: false });
    } finally {
      setChecking(false);
    }
  }, [load]);

  if (failed) {
    return (
      <div className="flex flex-wrap items-center gap-3 py-6" role="alert">
        <p className="text-sm text-ds-text-primary">{FRAME.loadError}</p>
        <Button type="button" variant="outline" size="sm" onClick={load}>{FRAME.reload}</Button>
      </div>
    );
  }
  if (!data) {
    return <p className="py-6 text-sm text-ds-text-muted" role="status">{FRAME.loading}</p>;
  }

  const now = new Date();
  const incident = data.headline?.level === "incident";
  const { sync, backup, counts, activityToday, database, server } = data;
  const todos = data.todos ?? [];
  const dash = "—";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {incident ? (
          <AlertTriangle className="h-4 w-4 text-ds-destructive" aria-hidden />
        ) : (
          <CheckCircle2 className="h-4 w-4 text-ds-success-text" aria-hidden />
        )}
        <p className="text-sm text-ds-text-primary">
          <strong className="font-semibold">
            {incident ? fillCopy(copy.headlineIncident, { n: formatNumber(data.headline.incidents) }) : copy.headlineOk}
          </strong>{" "}
          <span>{fillCopy(copy.todoCount, { n: formatNumber(data.headline?.todos ?? todos.length) })}</span>
        </p>
        <span className="text-xs text-ds-text-muted">{fillCopy(copy.updatedAt, { giờ: formatDateTime(data.generatedAt, now) })}</span>
        <div className="ml-auto flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={runCheck} disabled={checking}>
            {checking ? copy.check.running : copy.check.run}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={load}>{copy.reload}</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-stretch divide-x divide-ds-border-subtle" data-testid="admin-status-strip">
        <StripEntry
          label={copy.strip.sync}
          value={sync ? syncValue(sync) : dash}
          sub={sync?.lastAttemptAt ? fillCopy(copy.strip.syncLast, { giờ: formatDateTime(sync.lastAttemptAt, now) }) : null}
          tone={sync?.health === "failing" ? "danger" : null}
          href="?tab=import&importTab=settings"
        />
        <StripEntry
          label={copy.strip.todos}
          value={formatNumber(todos.length)}
          onClick={() => document.getElementById("admin-status-todos")?.scrollIntoView({ block: "start" })}
        />
        <StripEntry
          label={copy.strip.backup}
          value={backup ? (backup.lastSuccessAt ? formatDateTime(backup.lastSuccessAt, now) : copy.strip.backupNone) : dash}
          tone={data.todos?.some((todo) => todo.id === "backup-stale") ? "danger" : null}
          onClick={views.includes("backup") ? () => onOpenView?.("backup") : null}
        />
        <StripEntry
          label={fillCopy(copy.strip.activity, { n: activityToday ? formatNumber(activityToday.actors) : dash })}
          value={activityToday ? formatNumber(activityToday.events) : dash}
          onClick={views.includes("log") ? () => onOpenView?.("log") : null}
        />
        <StripEntry label={copy.strip.declarations} value={counts ? formatNumber(counts.declarations) : dash} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Section id="admin-status-todos" title={copy.todos.title} aside={<span className="text-xs text-ds-text-muted">{copy.todos.hint}</span>}>
            {todos.length === 0 ? (
              <p className="px-4 py-3 text-sm text-ds-text-muted">{copy.todos.empty}</p>
            ) : (
              <table className="w-full text-sm">
                <tbody className="divide-y divide-ds-border-subtle">
                  {todos.map((todo) => (
                    <tr key={todo.id}>
                      <td className={cn(cell, "text-ds-text-primary")}>
                        {todo.level === "incident" ? (
                          <StatusBadge tone="danger" className="mr-2">{copy.todos.incidentBadge}</StatusBadge>
                        ) : null}
                        {todo.text}
                      </td>
                      <td className={cn(cell, "w-0 text-right")}>
                        {todo.action && (todo.action.requires?.includes("rulesEdit")
                          ? canEditKpiRules(currentUser)
                          : canAct(permissions, todo.action.requires)) ? (
                          <a href={todo.action.href} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "whitespace-nowrap")}>
                            {todo.action.label}
                          </a>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          <Section
            id="admin-status-activity"
            title={copy.activity.title}
            aside={views.includes("log") ? <LinkButton onClick={() => onOpenView?.("log")}>{copy.activity.viewAll}</LinkButton> : null}
          >
            <div className="overflow-x-auto">
            <table className="w-full min-w-[28rem] text-sm">
              <tbody className="divide-y divide-ds-border-subtle">
                {(data.recentActivity ?? []).map((item) => (
                  <tr key={item.id}>
                    <td className={cn(cell, "whitespace-nowrap text-ds-text-muted tabular-nums")}>{formatDateTime(item.at, now)}</td>
                    <td className={cn(cell, "whitespace-nowrap text-ds-text-primary")}>{item.actorName}</td>
                    <td className={cn(cell, "text-ds-text-primary")}>{item.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Section
            id="admin-status-sources"
            title={copy.sources.title}
            aside={<a href={copy.sources.historyHref} className="text-sm font-medium text-ds-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ds-accent-ring">{copy.sources.history}</a>}
          >
            <Facts
              rows={[
                [copy.sources.sync, sync ? <StatusBadge tone={SYNC_TONE[sync.health] ?? "neutral"}>{syncValue(sync)}</StatusBadge> : null],
                [copy.sources.lastSuccess, sync ? (sync.lastSuccessAt ? formatDateTime(sync.lastSuccessAt, now) : FRAME.empty) : null],
                [copy.sources.nextRun, sync ? (sync.nextRunAt ? formatDateTime(sync.nextRunAt, now) : FRAME.empty) : null],
              ]}
            />
            <div className="overflow-x-auto border-t border-ds-border-subtle">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="text-left text-xs font-medium text-ds-text-muted">
                    {copy.sources.head.map((head) => (
                      <th key={head} scope="col" className="px-4 py-2 font-medium">{head}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ds-border-subtle">
                  {(data.recentImports ?? []).map((row, index) => (
                    <tr key={`${row.at}-${index}`}>
                      <td className={cn(cell, "whitespace-nowrap tabular-nums")}>{formatDateTime(row.at, now)}</td>
                      <td className={cell}>{copy.sources.sourceLabel[row.source] ?? row.source}</td>
                      <td className={cell}>{row.actor}</td>
                      <td className={cell}>
                        {row.failed ? <StatusBadge tone="danger" className="mr-2">{copy.sources.failedBadge}</StatusBadge> : null}
                        {row.summary}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section id="admin-status-database" title={copy.database.title}>
            <Facts
              rows={[
                [copy.database.connection, database ? (database.ok ? fillCopy(copy.database.connectionOk, { n: formatNumber(database.latencyMs) }) : copy.database.connectionFail) : null],
                [copy.database.size, database ? formatBytes(database.sizeBytes) : null],
                [copy.database.stored, counts ? fillCopy(copy.database.storedValue, { a: formatNumber(counts.declarations), b: formatNumber(counts.slips), c: formatNumber(counts.mstAssignments), d: formatNumber(counts.staff) }) : null],
                [copy.database.accounts, counts ? fillCopy(copy.database.accountsValue, { a: formatNumber(counts.accountsActive), b: formatNumber(counts.accountsLocked) }) : null],
                [copy.database.response, server?.response?.samples > 0 ? fillCopy(copy.database.responseValue, { a: formatNumber(server.response.avgMs), b: formatNumber(server.response.maxMs) }) : copy.database.responseNone],
                [copy.database.publicViewer, data.publicViewer?.enabled ? copy.database.publicViewerOn : copy.database.publicViewerOff],
              ]}
            />
            {permissions?.accountManage === true ? (
              <details className="border-t border-ds-border-subtle px-4 py-3 text-sm">
                <summary className="cursor-pointer text-ds-text-secondary focus-visible:outline-2 focus-visible:outline-ds-accent-ring">{copy.tech.summary}</summary>
                <dl className="mt-2 grid grid-cols-[minmax(9rem,auto)_1fr] gap-x-4 gap-y-2">
                  <dt className="text-ds-text-muted">{copy.tech.schemaVersion}</dt>
                  <dd>{database ? database.schemaVersion : copy.partRow}</dd>
                  <dt className="text-ds-text-muted">{copy.tech.startedAt}</dt>
                  <dd>{formatDateTime(server?.startedAt, now)}</dd>
                </dl>
              </details>
            ) : null}
          </Section>
        </div>
      </div>
    </div>
  );
}
