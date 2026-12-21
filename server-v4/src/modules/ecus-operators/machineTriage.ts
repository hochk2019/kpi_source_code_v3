// Phân loại máy chờ quy đổi theo bằng chứng tờ khai và kế hoạch nối người phụ trách
// (spec agency-machine-triage L2, L3, F6). Hàm thuần, không đọc DB.
//
// Bằng chứng (dữ liệu thật 21/12/2026): máy nhân viên 0–19% tờ nhập file XML, 98% khai tại chỗ;
// máy ngoài 100% file XML, 0% khai tại chỗ. Vì vậy file XML + không khai tại chỗ thắng tên máy.

export type MachineEvidence = {
  pc: string;
  declarations: number;
  taxCodes: number;
  xmlPct: number;
  localPct: number;
  lastDate: string;
  companies: Array<{ mst: string; company: string; personImport: string; declarations: number }>;
  staff: Array<{ name: string; declarations: number }>;
  agencies: Array<{ label: string; declarations: number }>;
};

export type TriageBucket = 'agency' | 'customer' | 'name' | 'review' | 'empty';
export type TriageProposal = { kind: 'external' | 'staff' | 'review' | 'later'; staffName: string; note: string };
export type MachineTriage = {
  bucket: TriageBucket;
  nameMatch: string;
  agency: string;
  agencyPct: number;
  autoExternal: boolean;
  proposal: TriageProposal;
};

const AGENCY_SHARE = 60;
const EXTERNAL_XML_PCT = 95;
const EXTERNAL_MAX_LOCAL_PCT = 5;
const CUSTOMER_MAX_TAX_CODES = 2;
const INTERNAL_LOCAL_PCT = 50;

const proposal = (kind: TriageProposal['kind'], staffName = '', note = ''): TriageProposal => ({ kind, staffName, note });

export function classifyMachine(ev: MachineEvidence, nameMatch: string): MachineTriage {
  const topAgency = [...ev.agencies].sort((a, b) => b.declarations - a.declarations)[0];
  const agencyPct = topAgency && ev.declarations > 0 ? Math.round((100 * topAgency.declarations) / ev.declarations) : 0;
  const agency = agencyPct >= AGENCY_SHARE ? topAgency.label : '';
  const base = { nameMatch, agency, agencyPct };
  if (ev.declarations <= 0) return { ...base, bucket: 'empty', autoExternal: false, proposal: proposal('later') };

  const external = ev.xmlPct >= EXTERNAL_XML_PCT && ev.localPct <= EXTERNAL_MAX_LOCAL_PCT;
  const internal = ev.localPct >= INTERNAL_LOCAL_PCT || ev.xmlPct < 50;
  if (internal) {
    const staffName = nameMatch || ev.staff[0]?.name || '';
    return { ...base, bucket: 'review', autoExternal: false, proposal: proposal('staff', staffName) };
  }
  if (nameMatch) {
    return { ...base, bucket: 'name', autoExternal: false, proposal: external ? proposal('external', '', agency ? `Máy của đại lý ${agency}` : '') : proposal('staff', nameMatch) };
  }
  if (external && agency) {
    return { ...base, bucket: 'agency', autoExternal: true, proposal: proposal('external', '', `Máy của đại lý ${agency}`) };
  }
  if (external && ev.taxCodes <= CUSTOMER_MAX_TAX_CODES) {
    const company = ev.companies[0]?.company ?? '';
    return { ...base, bucket: 'customer', autoExternal: true, proposal: proposal('external', '', company ? `Máy bên ${company}` : '') };
  }
  return { ...base, bucket: 'review', autoExternal: false, proposal: proposal('review') };
}

export type OwnerGapFacts = {
  pc: string;
  owner: string;
  ownerFrom: string;
  declarations: number;
  firstDate: string;
  lastDate: string;
  topName: string;
  topDeclarations: number;
};

export type OwnerGapPlan = Omit<OwnerGapFacts, 'topDeclarations'> & {
  topPct: number;
  /** extend: người phụ trách hiện tại nhận từ đầu; previous: thêm topName từ đầu đến previousTo; review: để người xem. */
  fix: 'extend' | 'previous' | 'review';
  previousTo: string;
};

// Nối dài cho chính người đang phụ trách: ≥60% tờ; thêm một người khác (rủi ro hơn): ≥80% tờ.
const GAP_EXTEND_SHARE = 60;
const GAP_PREVIOUS_SHARE = 80;
const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

function dayBefore(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function planOwnerGap(facts: OwnerGapFacts): OwnerGapPlan {
  const { topDeclarations, ...rest } = facts;
  const topPct = facts.declarations > 0 ? Math.round((100 * topDeclarations) / facts.declarations) : 0;
  let fix: OwnerGapPlan['fix'] = 'review';
  const sameOwner = Boolean(facts.topName) && fold(facts.topName) === fold(facts.owner);
  if (sameOwner && topPct >= GAP_EXTEND_SHARE) fix = 'extend';
  else if (facts.topName && !sameOwner && topPct >= GAP_PREVIOUS_SHARE) fix = 'previous';
  return { ...rest, topPct, fix, previousTo: fix === 'previous' && facts.ownerFrom ? dayBefore(facts.ownerFrom) : '' };
}
