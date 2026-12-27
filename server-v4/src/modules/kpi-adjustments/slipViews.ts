// Hình dạng đọc của trang Điểm cộng trừ (spec kpi-adjustments-upgrade, design 4.1 va 4.2).
// Thuần: không đọc đồng hồ, không I/O — service truyền rows đã sanitize, roster, settings, actor.

import { slipOptionKeyOf } from '../../../../packages/domain/src/slipPoints.js';
import {
  effectiveSlipCatalog,
  findResolvedSlipOption,
  fullLabelForRow,
  listResolvedSlipOptions,
  resolveSlipUnitsResolved,
} from './slipCatalogBridge.js';
import { buildTeamTimeline, lastDayOfMonth, resolveTeamMember, type TeamTimeline } from '../../../../packages/domain/src/teamTimeline.js';

import type { KpiAdjustmentActor } from './kpiAdjustmentsStore.js';
import { declarationFacts, sameDeclaration, slipCapabilities, viewerKindOf } from './slipRules.js';
import { stripDiacritics } from '../../legacy/legacy-normalizers.js';

type Row = Record<string, unknown> & {
  id: string;
  month: string;
  status: string;
  category: string;
  categoryLabel: string;
  staffName: string;
  teamName: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
};

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const numOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const strList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
const usernameKey = (value: unknown): string => str(value).trim().toLowerCase();

type HistoryEntry = { ts: string; actor: string; action: string; detail: string };

function historyOf(row: Row): HistoryEntry[] {
  const list = Array.isArray(row.history) ? (row.history as Record<string, unknown>[]) : [];
  return list
    .map((entry) => ({
      ts: str(entry?.ts),
      actor: str(entry?.actor),
      action: str(entry?.action),
      detail: str(entry?.detail),
    }))
    .sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
}

function lastRejection(row: Row, history: HistoryEntry[]): HistoryEntry | null {
  if (row.status !== 'rejected') return null;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i].action === 'status.rejected') return history[i];
  }
  return null;
}

function fullLabelOf(
  row: Row,
  catalog: ReturnType<typeof effectiveSlipCatalog> | null,
  settings: Record<string, unknown> | undefined,
): { optionKey: string; kind: 'quantity' | 'grade'; fullLabel: string } {
  const licenseCode = str((row as Record<string, unknown>).licenseCode) || undefined;
  const categoryHint = str(row.category);
  const optionKey = slipOptionKeyOf(categoryHint, licenseCode) || categoryHint;
  const option = optionKey ? findResolvedSlipOption(optionKey, catalog, settings) : undefined;
  if (!option) {
    return {
      optionKey: '',
      kind: 'quantity',
      fullLabel: fullLabelForRow(row.category, licenseCode, catalog, settings, str(row.categoryLabel)),
    };
  }
  return { optionKey: option.optionKey, kind: option.kind, fullLabel: option.fullLabel };
}

function slipViewOf(
  row: Row,
  actor: KpiAdjustmentActor | null,
  catalog: ReturnType<typeof effectiveSlipCatalog> | null,
  settings: Record<string, unknown> | undefined,
) {
  const { optionKey, kind, fullLabel } = fullLabelOf(row, catalog, settings);
  const history = historyOf(row);
  const rejection = lastRejection(row, history);
  return {
    id: row.id,
    month: row.month,
    optionKey,
    category: row.category,
    licenseCode: str((row as Record<string, unknown>).licenseCode),
    fullLabel,
    kind,
    staffName: str(row.staffName),
    teamName: str(row.teamName),
    quantity: numOrNull((row as Record<string, unknown>).quantity),
    grade: kind === 'grade' ? numOrNull((row as Record<string, unknown>).unitPoints) : null,
    unitPoints: numOrNull((row as Record<string, unknown>).unitPoints),
    extraQuantity: numOrNull((row as Record<string, unknown>).extraQuantity),
    extraUnitPoints: numOrNull((row as Record<string, unknown>).extraUnitPoints),
    declarationPoints: numOrNull((row as Record<string, unknown>).declarationPoints ?? (row as Record<string, unknown>).declaration_points),
    totalPoints: numOrNull((row as Record<string, unknown>).totalPoints),
    references: strList((row as Record<string, unknown>).references),
    companyName: str((row as Record<string, unknown>).companyName),
    ...(row.customerId ? {
      customerId: str(row.customerId),
      customerName: str(row.customerName),
      customerTaxCode: str(row.customerTaxCode),
      customerKind: str(row.customerKind),
      serviceDate: str(row.serviceDate),
      ...(row.beneficiaryTaxCode ? { beneficiaryTaxCode: str(row.beneficiaryTaxCode), beneficiaryName: str(row.beneficiaryName) } : {}),
    } : {}),
    taxCode: str((row as Record<string, unknown>).taxCode),
    note: str((row as Record<string, unknown>).note),
    status: row.status,
    rejectReason: rejection ? rejection.detail : '',
    createdBy: str(row.createdBy),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    version: typeof (row as Record<string, unknown>).version === 'number' ? (row as Record<string, unknown>).version : 1,
    history,
    can: slipCapabilities({ status: row.status, createdBy: row.createdBy }, actor),
  };
}

export function buildSlipPage(input: {
  month: string;
  today: string;
  rows: Row[];
  roster: unknown;
  settings: { categories?: Record<string, unknown>; autoApprove?: { enabled?: boolean; updatedBy?: string | null; updatedAt?: string | null } | null };
  actor: KpiAdjustmentActor | null;
  catalog?: Record<string, unknown> | null;
}) {
  const { month, today, rows, roster, settings, actor } = input;
  const catalog = effectiveSlipCatalog(input.catalog, settings as Record<string, unknown>);
  const timeline = buildTeamTimeline(roster);
  const atDay = lastDayOfMonth(month);

  const items = rows
    .filter((row) => row.month === month)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
    .map((row) => slipViewOf(row, actor, catalog, settings as Record<string, unknown>));

  const monthCounts: Record<string, number> = {};
  for (const row of rows) {
    monthCounts[row.month] = (monthCounts[row.month] ?? 0) + 1;
  }

  const kind = viewerKindOf(actor);
  let staffName = '';
  if (actor && kind === 'submitter' && actor.memberName) {
    const resolved = resolveTeamMember(timeline, actor.memberName, atDay);
    if (resolved.known) staffName = resolved.name;
  }
  const permissions = (actor as { permissions?: Record<string, unknown> } | null)?.permissions ?? {};
  const viewer = {
    kind,
    username: actor?.username ?? '',
    staffName,
    canOverridePoints: Boolean(permissions.adjustOverridePoints),
  };

  const autoApprove = actor
    ? {
        enabled: Boolean(settings?.autoApprove?.enabled),
        updatedBy: settings?.autoApprove?.updatedBy ?? null,
        updatedAt: settings?.autoApprove?.updatedAt ?? null,
      }
    : { enabled: false, updatedBy: null, updatedAt: null };

  // Nguoi: moi nguoi trong roster (active) + departed (inactive); ten va to theo ngay cuoi thang.
  const rosterObj = (roster ?? {}) as {
    teams?: { id?: string; name?: string; members?: { id?: string; name?: string }[] }[];
    departed?: { id?: string; name?: string }[];
  };
  const teamOrder = new Map<string, number>();
  (rosterObj.teams ?? []).forEach((team, index) => teamOrder.set(str(team.name), index));
  type Person = { name: string; team: string; active: boolean };
  const people: Person[] = [];
  const seen = new Set<string>();
  for (const team of rosterObj.teams ?? []) {
    for (const member of team.members ?? []) {
      const name = str(member.name);
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const resolved = resolveTeamMember(timeline, name, atDay);
      people.push({ name: resolved.known ? resolved.name : name, team: resolved.team, active: true });
    }
  }
  for (const entry of rosterObj.departed ?? []) {
    const name = str(entry.name);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const resolved = resolveTeamMember(timeline, name, atDay);
    people.push({ name: resolved.known ? resolved.name : name, team: resolved.team, active: false });
  }
  people.sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    const ta = teamOrder.get(a.team) ?? teamOrder.size + 1;
    const tb = teamOrder.get(b.team) ?? teamOrder.size + 1;
    if (ta !== tb) return ta - tb;
    return a.name.localeCompare(b.name, 'vi');
  });

  const teams = (rosterObj.teams ?? []).map((team) => str(team.name)).filter(Boolean);

  const types = listResolvedSlipOptions(catalog, settings as Record<string, unknown>).map((option) => {
    const units = resolveSlipUnitsResolved(option.optionKey, catalog, settings as Record<string, unknown>) ?? {
      unit: 0,
      extraUnit: null,
      grades: null,
    };
    const catalogType = (catalog.types ?? []).find((t) => t.key === option.optionKey);
    return {
      optionKey: option.optionKey,
      group: option.group,
      groupLabel: option.groupLabel,
      label: option.label,
      name: catalogType?.name ?? option.label,
      fullLabel: option.fullLabel,
      category: option.category,
      licenseCode: option.licenseCode ?? '',
      kind: option.kind,
      unit: units.unit,
      extraUnit: units.extraUnit,
      grades: Array.isArray(units.grades)
        ? units.grades.map((g: { value: number; label: string }) => ({ value: g.value, label: g.label }))
        : null,
      needsDeclaration: option.needsDeclaration,
      noteAlways: option.noteAlways,
      hasExtra: option.hasExtra,
      status: catalogType?.status ?? 'active',
    };
  });

  return { month, today, items, monthCounts, viewer, autoApprove, people, teams, types, roster };
}

export function buildSlipInbox(input: {
  rows: Row[];
  actor: KpiAdjustmentActor | null;
  catalog?: Record<string, unknown> | null;
  settings?: Record<string, unknown>;
}) {
  const { rows, actor } = input;
  const catalog = effectiveSlipCatalog(input.catalog, input.settings);
  const kind = viewerKindOf(actor);
  const own = usernameKey(actor?.username);

  const pendingRows = kind === 'approver'
    ? rows.filter((row) => row.status === 'pending' && usernameKey(row.createdBy) !== own)
    : [];
  const pending = pendingRows
    .slice()
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))
    .slice(0, 20)
    .map((row) => ({
      id: row.id,
      month: row.month,
      staffName: str(row.staffName),
      fullLabel: fullLabelOf(row, catalog, input.settings).fullLabel,
      totalPoints: numOrNull((row as Record<string, unknown>).totalPoints),
      declarationPoints: numOrNull((row as Record<string, unknown>).declarationPoints ?? (row as Record<string, unknown>).declaration_points),
      createdBy: str(row.createdBy),
      createdAt: row.createdAt,
    }));

  const rejected = actor
    ? rows
        .filter((row) => row.status === 'rejected' && usernameKey(row.createdBy) === own)
        .map((row) => ({ row, rejection: lastRejection(row, historyOf(row)) }))
        .sort((a, b) => {
          const ta = a.rejection?.ts ?? a.row.updatedAt;
          const tb = b.rejection?.ts ?? b.row.updatedAt;
          return ta < tb ? 1 : ta > tb ? -1 : 0;
        })
        .slice(0, 20)
        .map(({ row, rejection }) => ({
          id: row.id,
          month: row.month,
          fullLabel: fullLabelOf(row, catalog, input.settings).fullLabel,
          totalPoints: numOrNull((row as Record<string, unknown>).totalPoints),
          declarationPoints: numOrNull((row as Record<string, unknown>).declarationPoints ?? (row as Record<string, unknown>).declaration_points),
          reason: rejection?.detail ?? '',
          rejectedBy: rejection?.actor ?? '',
          rejectedAt: rejection?.ts ?? '',
        }))
    : [];

  const pendingCount = pendingRows.length;
  return { pendingCount, pending, rejected, count: pendingCount + rejected.length };
}

// Tra cứu tờ khai cho form thêm phiếu (design 4.3). Thuần: declarations là dòng thô,
// rows là phiếu sống đã sanitize, timeline dựng sẵn từ roster.
export function lookupDeclarations(input: {
  q: unknown;
  declarations: Record<string, unknown>[];
  rows: Row[];
  timeline: TeamTimeline;
  kpiPointsOf?: (facts: ReturnType<typeof declarationFacts>) => number;
}) {
  const query = str(input.q).trim();
  if (query.length < 3) return { items: [] };

  const queryDigits = query.replace(/\D/g, '');
  const queryKey = stripDiacritics(query).toLowerCase();
  const rows = Array.isArray(input.rows) ? input.rows : [];
  const declarations = Array.isArray(input.declarations) ? input.declarations : [];

  const matches = declarations
    .map((row) => ({ facts: declarationFacts(row) }))
    .filter(({ facts }) => {
      const numeric = queryDigits.length >= 3 && (facts.soTk.includes(queryDigits) || facts.mst.includes(queryDigits));
      const company = facts.company ? stripDiacritics(facts.company).toLowerCase().includes(queryKey) : false;
      return numeric || company;
    })
    .sort((a, b) => {
      if (a.facts.date !== b.facts.date) return a.facts.date < b.facts.date ? 1 : -1;
      return a.facts.soTk < b.facts.soTk ? -1 : a.facts.soTk > b.facts.soTk ? 1 : 0;
    })
    .slice(0, 10);

  const items = matches.map(({ facts }) => {
    const resolved = facts.staffRaw ? resolveTeamMember(input.timeline, facts.staffRaw, facts.date || undefined) : { known: false, name: '' };
    const slips = rows
      .filter((row) => (row.status === 'pending' || row.status === 'approved')
        && strList((row as Record<string, unknown>).references).some((ref) => sameDeclaration(ref, facts.soTk)))
      .map((row) => ({
        id: row.id,
        optionKey: fullLabelOf(row, effectiveSlipCatalog(null), {}).optionKey,
        fullLabel: fullLabelOf(row, effectiveSlipCatalog(null), {}).fullLabel,
        staffName: str(row.staffName),
        status: row.status,
      }));
    const item: Record<string, unknown> = {
      soTk: facts.soTk,
      date: facts.date,
      month: facts.date ? facts.date.slice(0, 7) : '',
      company: facts.company,
      mst: facts.mst,
      staffRaw: facts.staffRaw,
      staffName: resolved.known ? resolved.name : '',
      deleted: facts.deleted,
      slips,
    };
    if (input.kpiPointsOf) {
      item.kpiPoints = input.kpiPointsOf(facts);
    }
    return item;
  });

  return { items };
}
