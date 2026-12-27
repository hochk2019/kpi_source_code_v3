import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Building2, Cpu, Link2, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatStrip } from "@/components/reporting/shared/StatStrip.jsx";
import { declarationsHref } from "@/components/reporting/shared/reportLinks.js";
import { toast } from "@/shared/toast";
import AgencyCompanyDialog from "./AgencyCompanyDialogs.jsx";
import { HQ_AGENCY_CATALOG_COPY, fillAgencyCopy } from "./hqAgencyCatalogCopy.js";
import {
  agencyInsights,
  agencyTotals,
  filterOverviewAgencies,
  missingLabels,
  overviewSummary,
  staffTally,
} from "./model/agencyOverviewModel.js";

const copy = HQ_AGENCY_CATALOG_COPY.overview;
const intFormat = new Intl.NumberFormat("vi-VN");
const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ds-accent-ring)]";
const LINK = `whitespace-nowrap rounded text-[13px] text-[color:var(--ds-accent)] underline-offset-2 hover:underline ${FOCUS_RING}`;
const BOX = "min-w-0 rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]";
const FILTERS = ["all", "review", "busy"];
const MACHINES_HREF = "?tab=mst-hq&mstTab=machines";

const fmtDate = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || "") ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");

// Tab Đại lý HQ kiểu "chọn đại lý, xem chi tiết" (spec agency-machine-triage L1): dải số, Cần chú ý,
// danh sách đại lý bên trái, chi tiết đại lý đang chọn bên phải (cùng khung tab Theo hải quan).
export default function AgencyOverviewPanel({ api, query, canEdit, catalogItems, onEditItem, onDeleteItem, onCatalogChanged, onOpenRole }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOverview(await api.overview());
    } catch (caught) {
      setError(caught);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    reload();
  }, [reload]);

  const agencies = useMemo(() => overview?.agencies ?? [], [overview]);
  const summary = useMemo(() => overviewSummary(overview), [overview]);
  const missing = useMemo(() => missingLabels(overview), [overview]);
  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((key) => [key, filterOverviewAgencies(agencies, { filter: key }).length])),
    [agencies],
  );
  const rows = useMemo(() => filterOverviewAgencies(agencies, { query, filter }), [agencies, query, filter]);
  const current = rows.find((agency) => agency.label === selected) ?? rows[0] ?? null;
  const labels = useMemo(() => agencies.map((agency) => agency.label), [agencies]);

  const afterWrite = useCallback(async (message) => {
    setDialog(null);
    if (message) toast.success(message, { prefix: false });
    await Promise.all([reload(), onCatalogChanged?.()]);
  }, [reload, onCatalogChanged]);

  const seedMissing = async () => {
    setBusy(true);
    try {
      const result = await api.seedInUse();
      await afterWrite(fillAgencyCopy(copy.seeded, { n: result?.added ?? 0 }));
    } catch (caught) {
      toast.error(caught?.message || copy.saveError, { prefix: false });
    } finally {
      setBusy(false);
    }
  };

  const applySuggestions = async () => {
    setBusy(true);
    try {
      for (const item of overview?.suggestions ?? []) {
        await api.saveBinding({ mst: item.mst, company: item.company, agents: item.agencies });
      }
      await afterWrite(fillAgencyCopy(copy.suggestApplied, { n: overview?.suggestions?.length ?? 0 }));
    } catch (caught) {
      toast.error(caught?.message || copy.saveError, { prefix: false });
      await reload();
    } finally {
      setBusy(false);
    }
  };

  if (loading && !overview) {
    return <div className="py-8 text-center text-[color:var(--ds-text-muted)]" aria-live="polite">{copy.loading}</div>;
  }
  if (error && !overview) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive">
        <span>{copy.loadError}</span>
        <Button type="button" variant="outline" className="h-8 px-2" onClick={reload}>{HQ_AGENCY_CATALOG_COPY.retry}</Button>
      </div>
    );
  }

  const stripItems = [
    { key: "agencies", label: copy.strip.agencies, value: intFormat.format(summary.agencyCount), sub: fillAgencyCopy(copy.strip.agenciesSub, { n: summary.needsReview }) },
    { key: "companies", label: copy.strip.companies, value: intFormat.format(summary.companies), sub: fillAgencyCopy(copy.strip.companiesSub, { n: summary.activeCompanies }) },
    {
      key: "month",
      label: copy.strip.month,
      value: intFormat.format(summary.monthTotal),
      sub: summary.top ? fillAgencyCopy(copy.strip.monthTop, { label: summary.top.label, n: intFormat.format(summary.top.m0) }) : "",
    },
    { key: "todo", label: copy.strip.todo, value: intFormat.format(summary.suggestions + summary.notInCatalog), sub: fillAgencyCopy(copy.strip.todoSub, { a: summary.suggestions, b: summary.notInCatalog }) },
  ];
  const suggestions = overview?.suggestions ?? [];
  const attention = [
    missing.length ? { key: "missing", text: fillAgencyCopy(copy.missing, { n: missing.length, labels: missing.slice(0, 6).join(", ") + (missing.length > 6 ? "…" : "") }), action: canEdit ? { label: fillAgencyCopy(copy.missingAction, { n: missing.length }), run: seedMissing } : null } : null,
    suggestions.length ? { key: "suggest", text: fillAgencyCopy(copy.suggest, { n: suggestions.length, list: suggestions.map((s) => `${s.company || s.mst} → ${s.agencyText}`).join("; ") }), action: canEdit ? { label: copy.suggestAction, run: applySuggestions } : null } : null,
    summary.inactiveCompanies ? { key: "inactive", text: fillAgencyCopy(copy.inactive, { n: summary.inactiveCompanies }) } : null,
    summary.multiAgency ? { key: "multi", text: fillAgencyCopy(copy.multi, { n: summary.multiAgency }) } : null,
  ].filter(Boolean);

  const catalogGroup = rows.filter((agency) => agency.inCatalog);
  const missingGroup = rows.filter((agency) => !agency.inCatalog);

  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="agency-overview">
      <StatStrip items={stripItems} />

      {attention.length ? (
        <section aria-labelledby="agency-attention-title" className={`${BOX} px-4 py-3`}>
          <h3 id="agency-attention-title" className="mb-1.5 text-sm font-semibold text-[color:var(--ds-text-primary)]">{copy.attention}</h3>
          <ul className="grid gap-1.5">
            {attention.map((item) => (
              <li key={item.key} className="grid grid-cols-[16px_minmax(0,1fr)_auto] items-baseline gap-2 text-[13px] text-[color:var(--ds-text-secondary)]">
                <AlertTriangle size={14} aria-hidden="true" className="translate-y-0.5 text-[color:var(--ds-warning-text)]" />
                <span>{item.text}</span>
                {item.action ? (
                  <button type="button" disabled={busy} onClick={item.action.run} className={LINK}>{item.action.label}</button>
                ) : <span />}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div role="group" aria-label={copy.listLabel} className="flex flex-wrap gap-1.5">
        {FILTERS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={`h-8 rounded-full border px-3 text-[13px] transition-colors duration-150 ${FOCUS_RING} ${
              filter === key
                ? "border-[color:var(--ds-text-primary)] bg-[color:var(--ds-surface-muted)] text-[color:var(--ds-text-primary)]"
                : "border-[color:var(--ds-border-subtle)] text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]"
            }`}
          >
            {fillAgencyCopy(copy.filters[key], { n: counts[key] ?? 0 })}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-[color:var(--ds-text-muted)]">{agencies.length ? copy.noMatch : copy.empty}</p>
      ) : (
        <div className={`grid overflow-hidden lg:grid-cols-[18rem_minmax(0,1fr)] ${BOX}`}>
          <div
            role="group"
            aria-label={copy.listLabel}
            className="flex max-h-[18rem] flex-col gap-0.5 overflow-y-auto overscroll-contain border-b border-[color:var(--ds-border-subtle)] p-1.5 lg:max-h-[44rem] lg:border-b-0 lg:border-r"
          >
            {[[copy.groupCatalog, catalogGroup], [copy.groupMissing, missingGroup]].map(([title, list]) =>
              list.length ? (
                <React.Fragment key={title}>
                  <p className="px-2.5 pb-1 pt-2 text-xs font-medium text-[color:var(--ds-text-muted)]">{title}</p>
                  {list.map((agency) => (
                    <AgencyRow key={agency.label} agency={agency} active={agency === current} onSelect={() => { setSelected(agency.label); setActiveOnly(true); }} />
                  ))}
                </React.Fragment>
              ) : null,
            )}
          </div>
          {current ? (
            <AgencyDetail
              agency={current}
              canEdit={canEdit}
              busy={busy}
              activeOnly={activeOnly}
              onToggleActive={() => setActiveOnly((value) => !value)}
              catalogItem={(catalogItems ?? []).find((item) => item.id === current.id) ?? null}
              onEditItem={onEditItem}
              onDeleteItem={onDeleteItem}
              onOpenRole={onOpenRole}
              onAddToCatalog={async () => {
                setBusy(true);
                try {
                  await api.seedInUse([current.label]);
                  await afterWrite(fillAgencyCopy(copy.seeded, { n: 1 }));
                } catch (caught) {
                  toast.error(caught?.message || copy.saveError, { prefix: false });
                } finally {
                  setBusy(false);
                }
              }}
              onCompanyAction={(mode, company) => setDialog({ mode, company })}
            />
          ) : null}
        </div>
      )}

      {dialog && current ? (
        <AgencyCompanyDialog
          mode={dialog.mode}
          agency={current}
          company={dialog.company}
          agencyLabels={labels}
          api={api}
          onClose={() => setDialog(null)}
          onSaved={afterWrite}
        />
      ) : null}
    </div>
  );
}

function AgencyRow({ agency, active, onSelect }) {
  const totals = agencyTotals(agency);
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 rounded px-2.5 py-2 text-left transition-colors duration-150 ${FOCUS_RING} ${
        active ? "bg-[color:var(--ds-surface-muted)]" : "hover:bg-[color:var(--ds-surface-muted)]"
      }`}
    >
      <span className="truncate text-sm font-medium text-[color:var(--ds-text-primary)]" title={agency.fullName || agency.label}>{agency.label}</span>
      <span className="text-sm tabular-nums text-[color:var(--ds-text-primary)]">{fillAgencyCopy(copy.listCompanies, { n: totals.companies })}</span>
      <span className="col-span-2 min-w-0 truncate text-xs text-[color:var(--ds-text-muted)]">
        {totals.m0 ? fillAgencyCopy(copy.listMonth, { n: intFormat.format(totals.m0) }) : copy.listNoMonth}
        {agency.needsReview || !agency.inCatalog ? <span className="text-[color:var(--ds-warning-text)]"> — {agency.inCatalog ? copy.noFullName : copy.badgeMissing}</span> : null}
      </span>
    </button>
  );
}

function AgencyDetail({
  agency, canEdit, busy, activeOnly: activeOnlyWanted, onToggleActive, catalogItem, onEditItem, onDeleteItem, onAddToCatalog,
  onCompanyAction, onOpenRole,
}) {
  const totals = agencyTotals(agency);
  const activeOnly = activeOnlyWanted && totals.active > 0;
  const tally = staffTally(agency);
  const insights = agencyInsights(agency);
  const pendingMachines = (agency.machines ?? []).filter((machine) => machine.kind === "pending").length;
  const companies = (agency.companies ?? []).filter((company) => !activeOnly || Number(company.d90) > 0);
  const headingId = `agency-detail-${agency.label.replace(/[^A-Za-z0-9]/g, "-")}`;

  const insightText = (item) => {
    if (item.kind === "missing") return fillAgencyCopy(copy.insightMissing, { label: agency.label });
    if (item.kind === "review") return fillAgencyCopy(copy.insightReview, { label: agency.label });
    if (item.kind === "inactive") return fillAgencyCopy(copy.insightInactive, { n: item.n, total: item.total });
    if (item.kind === "staff") return fillAgencyCopy(copy.insightStaff, { name: item.name, n: item.n });
    return fillAgencyCopy(copy.insightMachines, {
      n: item.machines.length,
      list: item.machines.slice(0, 4).map((machine) => `${machine.pc} (${intFormat.format(machine.declarations)} tờ${machine.kind === "pending" ? `, ${copy.pendingMachine}` : ""})`).join(", "),
    });
  };

  return (
    <section aria-labelledby={headingId} className="grid min-w-0 content-start gap-4 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={headingId} className="text-base font-semibold text-[color:var(--ds-text-primary)]">{agency.label}</h3>
          <p className="truncate text-[13px] text-[color:var(--ds-text-secondary)]">
            {agency.fullName || copy.noFullName}
            {agency.taxCode ? ` — ${fillAgencyCopy(copy.taxCode, { taxCode: agency.taxCode })}` : ""}
          </p>
          {!agency.inCatalog ? (
            <p className="mt-1 text-xs text-[color:var(--ds-warning-text)]">{copy.badgeMissing}</p>
          ) : null}
        </div>
        {(canEdit || (onOpenRole && agency.inCatalog && agency.taxCode)) ? (
          <div className="flex flex-wrap gap-2">
            {onOpenRole && agency.inCatalog && agency.taxCode ? (
              <Button type="button" variant="outline" className="h-8 px-2"
                onClick={() => onOpenRole({ taxCode: agency.taxCode, name: agency.fullName || agency.label })}>
                Xem vai trò
              </Button>
            ) : null}
            {canEdit && agency.inCatalog && catalogItem ? (
              <Button type="button" variant="outline" className="h-8 px-2" onClick={() => onEditItem?.(catalogItem)}>{copy.edit}</Button>
            ) : null}
            {canEdit && !agency.inCatalog ? (
              <Button type="button" variant="outline" className="h-8 px-2" disabled={busy} onClick={onAddToCatalog}>{copy.addToCatalog}</Button>
            ) : null}
            {canEdit && (
              <Button type="button" variant="outline" className="h-8 px-2" onClick={() => onCompanyAction("add", null)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {copy.addCompany}
              </Button>
            )}
            {canEdit && agency.inCatalog && catalogItem && totals.companies === 0 ? (
              <Button type="button" variant="outline" className="h-8 px-2" onClick={() => onDeleteItem?.(catalogItem)}>{copy.deleteAgency}</Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kv icon={Building2} label={copy.kv.companies} value={intFormat.format(totals.companies)} sub={fillAgencyCopy(copy.kv.companiesSub, { n: totals.active })} />
        <Kv icon={Link2} label={copy.kv.month} value={intFormat.format(totals.m0)} sub={fillAgencyCopy(copy.kv.monthSub, { n: intFormat.format(totals.m1) })} />
        <Kv icon={Users} label={copy.kv.staff} value={intFormat.format(tally.length)} sub={fillAgencyCopy(copy.kv.staffSub, { label: agency.label })} />
        <Kv icon={Cpu} label={copy.kv.machines} value={intFormat.format((agency.machines ?? []).length)} sub={fillAgencyCopy(copy.kv.machinesSub, { n: pendingMachines })} />
      </dl>

      {insights.length ? (
        <div>
          <h4 className="mb-1 text-sm font-semibold text-[color:var(--ds-text-primary)]">{copy.insights}</h4>
          <ul className="grid gap-1 text-[13px] text-[color:var(--ds-text-secondary)]">
            {insights.map((item) => (
              <li key={item.kind} className="flex flex-wrap items-baseline gap-x-2">
                <span>{insightText(item)}</span>
                {item.kind === "machines" && pendingMachines ? <a href={MACHINES_HREF} className={LINK}>{copy.openMachines}</a> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-sm font-semibold text-[color:var(--ds-text-primary)]">
              {activeOnly ? copy.companiesTitleActive : copy.companiesTitle} ({companies.length}/{totals.companies})
            </h4>
            {totals.active > 0 && totals.companies !== totals.active ? (
              <button type="button" onClick={onToggleActive} className={LINK}>{activeOnly ? copy.showAll : copy.showActive}</button>
            ) : null}
          </div>
          {companies.length === 0 ? (
            <p className="text-[13px] text-[color:var(--ds-text-muted)]">{copy.noCompanies}</p>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[40rem] text-[13px]">
                <thead>
                  <tr className="border-b border-[color:var(--ds-border-subtle)] text-left text-xs font-medium text-[color:var(--ds-text-muted)]">
                    <th className="py-1.5 pr-2 font-medium">{copy.columns.company}</th>
                    <th className="py-1.5 pr-2 font-medium">{copy.columns.staff}</th>
                    <th className="py-1.5 pr-2 text-right font-medium">{copy.columns.d90}</th>
                    <th className="py-1.5 pr-2 font-medium">{copy.columns.last}</th>
                    {canEdit ? <th className="py-1.5 text-right font-medium"><span className="sr-only">{copy.columns.actions}</span></th> : null}
                  </tr>
                </thead>
                <tbody>
                  {companies.map((company) => (
                    <tr key={company.mst} className="border-b border-[color:var(--ds-border-subtle)] last:border-b-0">
                      <td className="max-w-[18rem] py-1.5 pr-2 align-top">
                        <a href={declarationsHref({ q: company.mst })} className="block truncate text-[color:var(--ds-text-primary)] hover:underline" title={company.company}>
                          {company.company || company.mst}
                        </a>
                        <span className="font-mono text-xs text-[color:var(--ds-text-muted)]">{company.mst}</span>
                        {company.otherAgencies?.length ? (
                          <span className="text-xs text-[color:var(--ds-text-muted)]"> — {fillAgencyCopy(copy.alsoUses, { label: company.otherAgencies.join(", ") })}</span>
                        ) : null}
                      </td>
                      <td className="py-1.5 pr-2 align-top text-[color:var(--ds-text-secondary)]">
                        {company.personImport || company.personExport
                          ? [company.personImport, company.personExport].filter(Boolean).filter((value, index, list) => list.indexOf(value) === index).join(" / ")
                          : <span className="text-[color:var(--ds-warning-text)]">{copy.noStaff}</span>}
                      </td>
                      <td className="py-1.5 pr-2 text-right align-top tabular-nums">
                        {Number(company.d90) > 0 ? intFormat.format(company.d90) : <span className="text-[color:var(--ds-text-muted)]">0</span>}
                      </td>
                      <td className="py-1.5 pr-2 align-top tabular-nums text-[color:var(--ds-text-secondary)]">{fmtDate(company.lastDate)}</td>
                      {canEdit ? (
                        <td className="whitespace-nowrap py-1.5 text-right align-top">
                          <button type="button" className={`${LINK} mr-3`} aria-label={fillAgencyCopy(copy.moveLabel, { company: company.company || company.mst })} onClick={() => onCompanyAction("move", company)}>
                            {copy.move}
                          </button>
                          <button type="button" className={LINK} aria-label={fillAgencyCopy(copy.removeLabel, { company: company.company || company.mst, label: agency.label })} onClick={() => onCompanyAction("remove", company)}>
                            {copy.removeCompany}
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div>
          <h4 className="mb-1 text-sm font-semibold text-[color:var(--ds-text-primary)]">{copy.staffTitle}</h4>
          {tally.length ? (
            <ul className="grid gap-1 text-[13px]">
              {tally.map(([name, count]) => (
                <li key={name} className="grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-2">
                  <span className="truncate text-[color:var(--ds-text-secondary)]" title={name}>{name}</span>
                  <span className="text-right tabular-nums text-[color:var(--ds-text-primary)]">{count}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[color:var(--ds-text-muted)]">{copy.staffNone}</p>
          )}
        </div>
      </div>
    </section>
  );
}

function Kv({ icon, label, value, sub }) {
  const KvIcon = icon;
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-xs text-[color:var(--ds-text-muted)]">
        <KvIcon size={14} aria-hidden="true" />
        {label}
      </dt>
      <dd className="text-lg font-semibold leading-[1.3] tabular-nums text-[color:var(--ds-text-primary)]">{value}</dd>
      <dd className="truncate text-xs text-[color:var(--ds-text-muted)]">{sub}</dd>
    </div>
  );
}
