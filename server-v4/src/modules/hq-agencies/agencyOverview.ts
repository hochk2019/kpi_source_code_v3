// Tổng quan Đại lý HQ (spec agency-machine-triage L1): gộp danh mục + các tên đại lý đang gán,
// mỗi đại lý kèm doanh nghiệp, người phụ trách, số tờ khai và máy truyền tờ khai mang tên đại lý. Hàm thuần.
import type { AgencyCatalogItem } from './agencyCatalogStore.js';
import { normalizeAgentName } from './postgresHqAgenciesStore.js';

export type AgencyOverviewFacts = {
  catalog: AgencyCatalogItem[];
  bindings: Array<{ taxCode: string; company: string; agents: string[] }>;
  staff: Array<{ taxCode: string; personImport: string; personExport: string; company: string }>;
  stats: Array<{ taxCode: string; company: string; m0: number; m1: number; d90: number; lastDate: string; lastAgencyText: string }>;
  machines: Array<{ pc: string; kind: string; agencyText: string; declarations: number }>;
};

export type AgencyOverviewCompany = {
  mst: string;
  company: string;
  personImport: string;
  personExport: string;
  m0: number;
  m1: number;
  d90: number;
  lastDate: string;
  otherAgencies: string[];
};

export type AgencyOverviewItem = {
  id: string | null;
  label: string;
  fullName: string;
  taxCode: string;
  shortName: string;
  inCatalog: boolean;
  needsReview: boolean;
  companies: AgencyOverviewCompany[];
  machines: Array<{ pc: string; kind: string; declarations: number }>;
};

export type AgencyOverview = {
  agencies: AgencyOverviewItem[];
  suggestions: Array<{ mst: string; company: string; agencyText: string; agencies: string[]; d90: number; personImport: string }>;
};

const MACHINE_AGENCY_SHARE = 0.6;
const splitAgencies = (text: string) => text.split(',').map((part) => part.trim()).filter(Boolean);

export function buildAgencyOverview(facts: AgencyOverviewFacts): AgencyOverview {
  const staffByMst = new Map(facts.staff.map((row) => [row.taxCode, row]));
  const statsByMst = new Map(facts.stats.map((row) => [row.taxCode, row]));
  const items = new Map<string, AgencyOverviewItem>();
  const ensure = (label: string, catalog: AgencyCatalogItem | null) => {
    const key = normalizeAgentName(label);
    if (!key) return null;
    let item = items.get(key);
    if (!item) {
      item = {
        id: catalog?.id ?? null,
        label: catalog?.label ?? label.trim(),
        fullName: catalog?.fullName ?? '',
        taxCode: catalog?.taxCode ?? '',
        shortName: catalog?.shortName ?? label.trim(),
        inCatalog: Boolean(catalog),
        needsReview: catalog ? catalog.needsReview : true,
        companies: [],
        machines: [],
      };
      items.set(key, item);
    }
    return item;
  };
  for (const entry of facts.catalog) ensure(entry.label, entry);

  for (const binding of facts.bindings) {
    const staff = staffByMst.get(binding.taxCode);
    const stats = statsByMst.get(binding.taxCode);
    for (const agent of binding.agents) {
      const item = ensure(agent, null);
      if (!item) continue;
      item.companies.push({
        mst: binding.taxCode,
        company: binding.company || staff?.company || stats?.company || '',
        personImport: staff?.personImport ?? '',
        personExport: staff?.personExport ?? '',
        m0: stats?.m0 ?? 0,
        m1: stats?.m1 ?? 0,
        d90: stats?.d90 ?? 0,
        lastDate: stats?.lastDate ?? '',
        otherAgencies: binding.agents.filter((other) => normalizeAgentName(other) !== normalizeAgentName(agent)),
      });
    }
  }

  const byPc = new Map<string, { kind: string; total: number; perAgency: Map<string, number> }>();
  for (const row of facts.machines) {
    const entry = byPc.get(row.pc) ?? { kind: row.kind, total: 0, perAgency: new Map<string, number>() };
    entry.total += row.declarations;
    for (const agency of splitAgencies(row.agencyText)) {
      const key = normalizeAgentName(agency);
      entry.perAgency.set(key, (entry.perAgency.get(key) ?? 0) + row.declarations);
    }
    byPc.set(row.pc, entry);
  }
  for (const [pc, entry] of byPc) {
    if (entry.kind !== 'external' && entry.kind !== 'pending') continue;
    for (const [key, count] of entry.perAgency) {
      const item = items.get(key);
      if (item && entry.total > 0 && count / entry.total >= MACHINE_AGENCY_SHARE) {
        item.machines.push({ pc, kind: entry.kind, declarations: entry.total });
      }
    }
  }

  const agencies = [...items.values()];
  for (const item of agencies) {
    item.companies.sort((a, b) => b.d90 - a.d90 || a.company.localeCompare(b.company, 'vi'));
    item.machines.sort((a, b) => b.declarations - a.declarations || a.pc.localeCompare(b.pc));
  }
  const monthTotal = (item: AgencyOverviewItem) => item.companies.reduce((sum, company) => sum + company.m0, 0);
  agencies.sort((a, b) => monthTotal(b) - monthTotal(a) || b.companies.length - a.companies.length || a.label.localeCompare(b.label, 'vi'));

  const bound = new Set(facts.bindings.map((binding) => binding.taxCode));
  const suggestions = facts.stats
    .filter((row) => row.d90 > 0 && row.lastAgencyText.trim() && !bound.has(row.taxCode))
    .map((row) => ({
      mst: row.taxCode,
      company: staffByMst.get(row.taxCode)?.company || row.company,
      agencyText: row.lastAgencyText.trim(),
      agencies: splitAgencies(row.lastAgencyText),
      d90: row.d90,
      personImport: staffByMst.get(row.taxCode)?.personImport ?? '',
    }))
    .sort((a, b) => b.d90 - a.d90 || a.mst.localeCompare(b.mst));

  return { agencies, suggestions };
}
