import { createRequire } from 'node:module';

import { normalizeDeclarationNumber } from '../../legacy/legacy-normalizers.js';
import { buildTeamTimeline, resolveTeamMember } from '../../../../packages/domain/src/teamTimeline.js';
import { normalizeName } from '../../../../packages/domain/src/reportingLegacySupport.js';
import { normalizeTeamRoster } from '../teams/teamRosterDocument.js';
import { EcusOperatorsHttpError, planMachineUpdate } from './machinePlan.js';
import type {
  MachineRow,
  MachineStat,
  OwnerRow,
  ReplaceMachineInput,
  SettleCandidateRow,
  SettlementChangeInput,
  TriageSettings,
} from './postgresEcusOperatorsStore.js';
import { classifyMachine, planOwnerGap, type MachineEvidence, type MachineTriage, type OwnerGapFacts } from './machineTriage.js';
import { classifySettlement, type SettleChoice, type SettlementPlan } from './settlePlan.js';
import { classifySplit, type SplitPlan } from './splitPlan.js';

type RosterMemberNames = { name: string; aliases?: readonly string[] };
type OwnerPeriod = { pcName: string; staffName: string; effective_from: string; effective_to: string };

type OperatorRulesModule = {
  fold: (text: unknown) => string;
  normalizePcName: (value: unknown) => string;
  ownerOn: (owners: readonly OwnerPeriod[], pcName: string, isoDate: string) => string;
  suggestOwner: (pcName: string, roster: readonly RosterMemberNames[]) => string;
  splitSuggestion: (
    byStaff: ReadonlyArray<{ staffName: string; declarations: number }>,
  ) => { suggest: boolean; people: string[] } | null;
};

const require = createRequire(import.meta.url);
const { fold, normalizePcName, ownerOn, suggestOwner, splitSuggestion } = require('../../../../packages/domain/src/operatorRules.js') as OperatorRulesModule;

export type RawOperatorRow = Record<string, unknown>;

export type MappedOperatorFacts = {
  declarationNo: string;
  isImportXml: boolean;
  officialPc: string;
  officialAt: string;
  officialLocal: boolean;
  provisionalPc: string;
  provisionalAt: string;
  draftPc: string;
  draftFields: number;
  draftLastAt: string;
};

export type RecordRangeResult = {
  fetched: number;
  stored: number;
  machinesAdded: number;
  failed: string;
  /** Design 5.3 (T14): so to da tu chia theo nguoi truyen; chi co khi che do chia duoc noi. */
  split?: { changed: number };
  /** Spec agency-machine-triage T4: số máy mới tự thành máy ngoài. */
  autoExternal?: number;
  review?: { changed: number };
};

type OperatorsStoreLike = {
  upsertFacts(rows: MappedOperatorFacts[], now: string): Promise<number>;
  ensureMachines(pcNames: string[], actor: string, now: string): Promise<string[]>;
};

type OperatorsRunnerLike = {
  fetchOperators(range: { from: string; to: string }, options?: { requestTimeout?: number }): Promise<unknown[]>;
};

const MAX_STEP_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

function toTimeText(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const pad = (num: number) => String(num).padStart(2, '0');
    return (
      `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ` +
      `${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`
    );
  }
  return `${value ?? ''}`.trim().slice(0, 19);
}

export function mapOperatorRow(raw: RawOperatorRow): MappedOperatorFacts | null {
  const declarationNo = normalizeDeclarationNumber(raw?.so_tk);
  if (!declarationNo) {
    return null;
  }
  const draftFieldsRaw = Number(raw?.draft_fields);
  return {
    declarationNo,
    isImportXml: raw?.is_import_xml === 1,
    officialPc: normalizePcName(raw?.official_pc),
    officialAt: toTimeText(raw?.official_at),
    officialLocal: raw?.official_local === 1,
    provisionalPc: normalizePcName(raw?.provisional_pc),
    provisionalAt: toTimeText(raw?.provisional_at),
    draftPc: normalizePcName(raw?.draft_pc),
    draftFields: Number.isFinite(draftFieldsRaw) ? Math.max(0, Math.floor(draftFieldsRaw)) : 0,
    draftLastAt: toTimeText(raw?.draft_last_at),
  };
}

export function mapOperatorRows(rawRows: RawOperatorRow[]): MappedOperatorFacts[] {
  const byNumber = new Map<string, MappedOperatorFacts>();
  for (const raw of Array.isArray(rawRows) ? rawRows : []) {
    const mapped = mapOperatorRow(raw);
    if (!mapped) {
      continue;
    }
    const existing = byNumber.get(mapped.declarationNo);
    if (!existing) {
      byNumber.set(mapped.declarationNo, mapped);
      continue;
    }
    const preferNew =
      (mapped.officialPc && !existing.officialPc) ||
      ((mapped.officialPc ? 1 : 0) === (existing.officialPc ? 1 : 0) && mapped.officialAt > existing.officialAt);
    if (preferNew) {
      byNumber.set(mapped.declarationNo, mapped);
    }
  }
  return Array.from(byNumber.values());
}

function formatDay(date: Date): string {
  const pad = (num: number) => String(num).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function splitRangeSteps(
  from: string,
  to: string,
  maxDays: number = MAX_STEP_DAYS,
): Array<{ from: string; to: string }> {
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start.getTime() > end.getTime()) {
    return [];
  }
  const steps: Array<{ from: string; to: string }> = [];
  let cursor = start.getTime();
  while (cursor <= end.getTime()) {
    const stepEnd = Math.min(cursor + (maxDays - 1) * DAY_MS, end.getTime());
    steps.push({ from: formatDay(new Date(cursor)), to: formatDay(new Date(stepEnd)) });
    cursor = stepEnd + DAY_MS;
  }
  return steps;
}

/** Di tung buoc 7 ngay, ghi facts va may moi vao result; nem loi o buoc hong dau tien. */
async function walkRange(
  store: OperatorsStoreLike,
  runner: OperatorsRunnerLike,
  range: { from: string; to: string },
  actor: string,
  nowIso: () => string,
  result: RecordRangeResult,
  addedNames: string[] = [],
  freshNumbers?: Set<string>,
  scope?: { allowed: Set<string>; pending: Set<string> },
): Promise<void> {
  for (const step of splitRangeSteps(range?.from, range?.to)) {
    const rawRows = await runner.fetchOperators({ from: step.from, to: step.to });
    const raw = (Array.isArray(rawRows) ? rawRows : []) as RawOperatorRow[];
    const rows = mapOperatorRows(scope ? raw.filter(row =>
      scope.allowed.has(normalizeDeclarationNumber(row?.so_tk)) &&
      !scope.pending.has(String(row?.so_tk ?? '').trim().padEnd(12, '0'))) : raw);
    result.fetched += Array.isArray(rawRows) ? rawRows.length : 0;
    if (rows.length) {
      result.stored += await store.upsertFacts(rows, nowIso());
      for (const row of rows) freshNumbers?.add(row.declarationNo);
    }
    const machineNames = new Set<string>();
    for (const row of rows) {
      for (const pc of [row.officialPc, row.provisionalPc, row.draftPc]) {
        if (pc) {
          machineNames.add(pc);
        }
      }
    }
    if (machineNames.size) {
      const added = await store.ensureMachines(Array.from(machineNames), actor, nowIso());
      result.machinesAdded += added.length;
      addedNames.push(...added);
    }
  }
}

function errorReason(err: unknown): string {
  return err instanceof Error ? err.message : `${err}`;
}

export function createEcusOperatorsService({
  store,
  runner,
  now,
  split,
  onReview,
}: {
  store: OperatorsStoreLike & Partial<SplitStoreLike>;
  runner: OperatorsRunnerLike;
  now?: () => string;
  /** Noi che do chia (C4): recordRange ket thuc bang applySplitForRange. */
  split?: { readRoster: () => Promise<MachinesRoster> };
  onReview?: (keys: readonly string[]) => Promise<number>;
}) {
  const nowIso = () => (typeof now === 'function' ? now() : new Date().toISOString());

  return {
    async recordRange(range: { from: string; to: string }, actor: string, keys?: readonly string[], pending: readonly string[] = []): Promise<RecordRangeResult> {
      const result: RecordRangeResult = { fetched: 0, stored: 0, machinesAdded: 0, failed: '' };
      const addedNames: string[] = [];
      const numbers = onReview && keys?.length ? new Set<string>() : undefined;
      const scope = keys && {
        allowed: new Set(keys.map(key => key.split('_')[0])),
        pending: new Set(pending.map(number => number.padEnd(12, '0'))),
      };
      try {
        await walkRange(store, runner, range, actor, nowIso, result, addedNames, numbers, scope);
      } catch (err) {
        result.failed = `Chưa lấy được thông tin máy từ ECUS: ${errorReason(err)}`;
        return result;
      }
      if (split && addedNames.length && isTriageStore(store) && isSplitStore(store)) {
        // Spec agency-machine-triage T4: máy mới mà bằng chứng là máy đại lý/doanh nghiệp tự thành máy ngoài.
        try {
          const day = nowIso().slice(0, 10);
          result.autoExternal = await autoClassifyNewMachines(store, await split.readRoster(), addedNames, actor, addDays(day, -TRIAGE_DAYS));
        } catch (err) {
          result.failed = 'Chưa tự phân loại được máy mới: ' + errorReason(err);
        }
      }
      if (split && isSplitStore(store)) {
        // Design 5.3: chia tu dong cho to cua MST chia trong khoang vua dong bo; loi chi ghi vao failed.
        try {
          const plan = await planSplit(store, await split.readRoster(), { from: range.from, to: range.to }, keys && new Set(keys));
          const changed = await store.applySettlement({
            changes: plan.willChange,
            actor,
            now: nowIso(),
            eventType: 'operator_auto',
          });
          result.split = { changed };
        } catch (err) {
          result.failed = `Chưa tự chia được tờ khai theo người truyền: ${errorReason(err)}`;
        }
      }
      if (onReview && keys && numbers?.size && !result.failed) {
        try {
          const fresh = keys.filter(key => numbers.has(key.split('_')[0]));
          if (fresh.length) result.review = { changed: await onReview(fresh) };
        } catch (err) {
          result.failed = `Chưa tự xử lý được tờ khai lệch: ${errorReason(err)}`;
        }
      }
      return result;
    },
  };
}

export type EcusOperatorsService = ReturnType<typeof createEcusOperatorsService>;

type SplitStoreLike = {
  readMachines(): Promise<{ machines: MachineRow[]; owners: OwnerRow[] }>;
  readSplitCandidates(input: { mst?: string; from?: string; to?: string }): Promise<SettleCandidateRow[]>;
  applySettlement(input: { changes: SettlementChangeInput[]; actor: string; now: string; eventType?: string }): Promise<number>;
};

function isSplitStore(store: Partial<SplitStoreLike>): store is SplitStoreLike {
  return (
    typeof store.readMachines === 'function' &&
    typeof store.readSplitCandidates === 'function' &&
    typeof store.applySettlement === 'function'
  );
}

/** Doc ung vien cua MST chia + may + chu may roi phan loai (design 5.2 classifySplit). */
async function planSplit(
  store: SplitStoreLike,
  roster: MachinesRoster,
  input: { mst?: string; from?: string; to?: string },
  allowed?: ReadonlySet<string>,
): Promise<SplitPlan> {
  const [candidates, { machines, owners }] = await Promise.all([store.readSplitCandidates(input), store.readMachines()]);
  return classifySplit(allowed ? candidates.filter(row => allowed.has(row.key)) : candidates, {
    machines: new Map(machines.map((machine) => [machine.pcName, machine.kind])),
    owners: toPeriods(owners),
    teamOn: roster.teamOn ?? (() => ''),
    countOnlyOn: roster.countOnlyOn ?? (() => false),
  });
}

/**
 * Doc Tổ đội cho API may tinh: members (dang lam, kem ten goi khac — T17), names (ke ca nguoi da
 * nghi, de gan chu may cu), memberTeams (to hien tai — T9), teamOn (to vao mot ngay — T14).
 */
export async function readMachinesRoster(teamsReader?: { readTeamRoster(): Promise<unknown> }): Promise<MachinesRoster> {
  if (!teamsReader) {
    return { members: [], names: [], memberTeams: [], teamOn: () => '', countOnlyOn: () => false };
  }
  const raw = await teamsReader.readTeamRoster();
  const roster = normalizeTeamRoster(raw);
  const members = roster.teams.flatMap((team) =>
    team.members.map((member) => ({ name: member.name, aliases: member.aliases ?? [] })),
  );
  const names = [...members.map((member) => member.name), ...(roster.departed ?? []).map((member) => member.name)];
  const memberTeams = roster.teams.flatMap((team) => team.members.map((member) => ({ name: member.name, team: team.name })));
  const timeline = buildTeamTimeline(raw);
  const teamOn = (staffName: string, isoDate: string) => resolveTeamMember(timeline, staffName, isoDate).team || '';
  const countOnlyOn = (staffName: string, isoDate: string) => resolveTeamMember(timeline, staffName, isoDate).countOnly === true;
  // Tự tính điểm đòi hỏi ngày nằm trong giai đoạn thật, không dùng tổ gần nhất khi thiếu giai đoạn.
  const eligibleOn = (staff: string, day: string) => {
    const person = timeline.byKey.get(normalizeName(staff));
    if (!person || (person.leftOn && person.leftOn < day) ||
      !person.periods.some(p => (!p.from || p.from <= day) && (!p.to || day <= p.to))) return '';
    const resolved = resolveTeamMember(timeline, staff, day);
    return resolved.known && resolved.team && !resolved.countOnly ? resolved.name : '';
  };
  return { members, names, memberTeams, teamOn, countOnlyOn, eligibleOn };
}

// ---------------------------------------------------------------------------------------------
// API may tinh (design 5.3): GET /machines, PUT /machines/:pcName, POST /machines/mark-external,
// GET /mst-summary, POST /refetch.

export type MachinesStoreLike = OperatorsStoreLike & {
  readMachines(): Promise<{ machines: MachineRow[]; owners: OwnerRow[] }>;
  readMachineStats(sinceIsoDate: string): Promise<MachineStat[]>;
  replaceMachine(input: ReplaceMachineInput): Promise<void>;
  markExternal(pcNames: string[], actor: string): Promise<number>;
  readMstSummary(
    mst: string,
    sinceIsoDate: string,
  ): Promise<{ total: number; byMachine: Array<{ pc: string; declarations: number }> }>;
  readSettleCandidates(keys: string[]): Promise<SettleCandidateRow[]>;
  applySettlement(input: { changes: SettlementChangeInput[]; actor: string; now: string; eventType?: string }): Promise<number>;
  readSplitCandidates(input: { mst?: string; from?: string; to?: string }): Promise<SettleCandidateRow[]>;
  readMstModes(): Promise<string[]>;
  putMstMode(taxCode: string, actor: string, now: string): Promise<void>;
  deleteMstMode(taxCode: string): Promise<void>;
  readMstByStaff(mst: string, sinceIsoDate: string): Promise<Array<{ staffName: string; declarations: number }>>;
} & Partial<TriageStoreLike>;

/** Phân loại máy (spec agency-machine-triage L2–L4); chỉ kho PostgreSQL có. */
export type TriageStoreLike = {
  readMachineEvidence(sinceIsoDate: string): Promise<MachineEvidence[]>;
  readOwnerGaps(): Promise<OwnerGapFacts[]>;
  markExternalItems(items: Array<{ pcName: string; note: string }>, actor: string): Promise<number>;
  readTriageSettings(): Promise<TriageSettings>;
  writeTriageSettings(settings: TriageSettings): Promise<TriageSettings>;
};

const TRIAGE_DAYS = 400;

export type MachineTriageView = MachineEvidence & MachineTriage;

/** Bằng chứng + phân nhóm cho mọi máy chờ quy đổi (máy chưa có tờ khai nào cũng có, bucket 'empty'). */
export async function buildMachineTriage(
  store: TriageStoreLike & { readMachines(): Promise<{ machines: MachineRow[] }> },
  roster: MachinesRoster,
  sinceIsoDate: string,
): Promise<MachineTriageView[]> {
  const [{ machines }, evidence] = await Promise.all([store.readMachines(), store.readMachineEvidence(sinceIsoDate)]);
  const byPc = new Map(evidence.map((entry) => [entry.pc, entry]));
  return machines
    .filter((machine) => machine.kind === 'pending')
    .map((machine) => {
      const ev = byPc.get(machine.pcName) ?? {
        pc: machine.pcName, declarations: 0, taxCodes: 0, xmlPct: 0, localPct: 0, lastDate: '', companies: [], staff: [], agencies: [],
      };
      return { ...ev, ...classifyMachine(ev, suggestOwner(machine.pcName, roster.members)) };
    })
    .sort((a, b) => b.declarations - a.declarations || a.pc.localeCompare(b.pc));
}

/** Quy tắc tự phân loại (T4): máy mới vừa ghi nhận mà bằng chứng là máy đại lý/doanh nghiệp → máy ngoài. */
async function autoClassifyNewMachines(
  store: TriageStoreLike & { readMachines(): Promise<{ machines: MachineRow[] }> },
  roster: MachinesRoster,
  names: string[],
  actor: string,
  sinceIsoDate: string,
): Promise<number> {
  if (!names.length || !(await store.readTriageSettings()).autoExternal) return 0;
  const wanted = new Set(names);
  const items = (await buildMachineTriage(store, roster, sinceIsoDate))
    .filter((machine) => wanted.has(machine.pc) && machine.autoExternal)
    .map((machine) => ({ pcName: machine.pc, note: machine.proposal.note }));
  return items.length ? store.markExternalItems(items, actor) : 0;
}

function isTriageStore(store: object): store is TriageStoreLike {
  const candidate = store as Partial<TriageStoreLike>;
  return typeof candidate.readMachineEvidence === 'function' && typeof candidate.readOwnerGaps === 'function'
    && typeof candidate.markExternalItems === 'function' && typeof candidate.readTriageSettings === 'function'
    && typeof candidate.writeTriageSettings === 'function';
}

/** members: Tổ đội hien tai kem ten goi khac (goi y chu may, T17); names: moi ten hop le de gan. */
export type MachinesRoster = {
  eligibleOn?: (staffName: string, day: string) => string;
  members: RosterMemberNames[];
  names: string[];
  /** Nguoi dang o to nao trong Tổ đội (T9: doi to theo nguoi lam thuc te). */
  memberTeams?: Array<{ name: string; team: string }>;
  /** To cua mot nguoi vao mot ngay (chia theo nguoi truyen, design 5.2 dong 6); '' khi khong biet. */
  teamOn?: (staffName: string, isoDate: string) => string;
  /** Nguoi do co countOnly vao ngay do khong (nhom quan ly — design 4.4). */
  countOnlyOn?: (staffName: string, isoDate: string) => boolean;
};

export type MachineSuggestion = { kind: 'staff' | 'external' | ''; staffName: string };

export type MachineView = {
  pcName: string;
  kind: string;
  note: string;
  owners: Array<{ id: string; staffName: string; effectiveFrom: string; effectiveTo: string }>;
  currentOwner: string;
  declarations90: number;
  lastTransmitAt: string;
  suggestion: MachineSuggestion;
};

const SUMMARY_DAYS = 90;
const MAX_SETTLE_KEYS = 5000;
const SETTLE_SAMPLE = 200;
const SETTLE_CHOICES: readonly SettleChoice[] = ['actual', 'keep', 'clear'];
const PREVIEW_STALE_MESSAGE = 'Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại.';
const MAX_SPLIT_RANGE_DAYS = 366;
const MAX_MARK_EXTERNAL = 500;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

function localIsoDate(date: Date): string {
  const pad = (num: number) => String(num).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(isoDate: string, days: number): string {
  return formatDay(new Date(new Date(`${isoDate}T00:00:00Z`).getTime() + days * DAY_MS));
}

function isYmd(value: unknown): value is string {
  return typeof value === 'string' && YMD.test(value) && formatDay(new Date(`${value}T00:00:00Z`)) === value;
}

function toPeriods(owners: OwnerRow[]): OwnerPeriod[] {
  return owners.map((owner) => ({
    pcName: owner.pcName,
    staffName: owner.staffName,
    effective_from: owner.effectiveFrom,
    effective_to: owner.effectiveTo,
  }));
}

/** Design 5.3: chi may cho quy doi moi co goi y; trung ten trong Tổ đội truoc, roi may ngoai (chi XML, 1 MST). */
function suggestionFor(machine: MachineRow, stat: MachineStat | undefined, roster: MachinesRoster): MachineSuggestion {
  if (machine.kind !== 'pending') {
    return { kind: '', staffName: '' };
  }
  // Spec agency-machine-triage F6: máy chỉ truyền file XML của 1–2 doanh nghiệp là máy ngoài dù tên giống nhân viên
  // (máy nhân viên 0–19% file XML; GCCK-HUONGNT từng bị gợi ý nhầm là máy của Ngô Thúy Hương).
  if (stat?.xmlOnly && stat.distinctTaxCodes >= 1 && stat.distinctTaxCodes <= 2) {
    return { kind: 'external', staffName: '' };
  }
  const staffName = suggestOwner(machine.pcName, roster.members);
  if (staffName) {
    return { kind: 'staff', staffName };
  }
  return { kind: '', staffName: '' };
}

/** Body cua /split/preview va /split: MST tuy chon, khoang ngay tuy chon toi da 366 ngay. */
function parseSplitInput(body: Record<string, unknown>): { mst?: string; from?: string; to?: string } {
  const mst = typeof body?.mst === 'string' ? body.mst.trim() : '';
  const from = body?.from ?? '';
  const to = body?.to ?? '';
  if ((from !== '' && !isYmd(from)) || (to !== '' && !isYmd(to)) || (isYmd(from) && isYmd(to) && from > to)) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Khoảng ngày không hợp lệ.');
  }
  if (isYmd(from) && isYmd(to)) {
    const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
    if (days > MAX_SPLIT_RANGE_DAYS) {
      throw new EcusOperatorsHttpError(400, 'invalid_request', 'Khoảng ngày tối đa 366 ngày.');
    }
  }
  return { mst, from: isYmd(from) ? from : '', to: isYmd(to) ? to : '' };
}

export function createEcusMachinesService({
  store,
  runner,
  readRoster,
  now,
}: {
  store: MachinesStoreLike;
  runner: OperatorsRunnerLike;
  readRoster: () => Promise<MachinesRoster>;
  now?: () => Date;
}) {
  const currentDate = () => (typeof now === 'function' ? now() : new Date());
  const today = () => localIsoDate(currentDate());

  async function listMachines(): Promise<MachineView[]> {
    const day = today();
    const [{ machines, owners }, stats, roster] = await Promise.all([
      store.readMachines(),
      store.readMachineStats(addDays(day, -SUMMARY_DAYS)),
      readRoster(),
    ]);
    const statByPc = new Map(stats.map((stat) => [stat.pc, stat]));
    const periods = toPeriods(owners);
    return machines.map((machine) => {
      const stat = statByPc.get(machine.pcName);
      return {
        pcName: machine.pcName,
        kind: machine.kind,
        note: machine.note,
        owners: owners
          .filter((owner) => owner.pcName === machine.pcName)
          .map(({ id, staffName, effectiveFrom, effectiveTo }) => ({ id, staffName, effectiveFrom, effectiveTo })),
        currentOwner: ownerOn(periods, machine.pcName, day),
        declarations90: stat?.declarations ?? 0,
        lastTransmitAt: stat?.lastTransmitAt ?? '',
        suggestion: suggestionFor(machine, stat, roster),
      };
    });
  }

  /** Doc ung vien + may + Tổ đội roi phan loai (design 5.2); dung chung cho xem truoc va ap dung. */
  async function planSettlement(body: Record<string, unknown>): Promise<SettlementPlan> {
    const raw = body?.keys;
    const keys = Array.isArray(raw) ? Array.from(new Set(raw.map((key) => `${key ?? ''}`.trim()).filter(Boolean))) : [];
    if (!keys.length || (Array.isArray(raw) && raw.length > MAX_SETTLE_KEYS)) {
      throw new EcusOperatorsHttpError(400, 'invalid_request', 'Cần chọn từ 1 đến 5.000 tờ khai.');
    }
    const choice = body?.choice as SettleChoice;
    if (!SETTLE_CHOICES.includes(choice)) {
      throw new EcusOperatorsHttpError(400, 'invalid_request', 'Cách xử lý không hợp lệ.');
    }
    const [candidates, { machines, owners }, roster] = await Promise.all([
      store.readSettleCandidates(keys),
      store.readMachines(),
      readRoster(),
    ]);
    const rosterTeams = new Map((roster.memberTeams ?? []).map((entry) => [fold(entry.name), entry.team]));
    return classifySettlement(candidates, {
      choice,
      machines: new Map(machines.map((machine) => [machine.pcName, machine.kind])),
      owners: toPeriods(owners),
      rosterTeams,
    });
  }

  return {
    listMachines,

    async settlePreview(body: Record<string, unknown>) {
      const plan = await planSettlement(body);
      return {
        willChange: plan.willChange.length,
        skippedReviewed: plan.skippedReviewed,
        skippedNotMismatch: plan.skippedNotMismatch,
        skippedNotSettled: plan.skippedNotSettled,
        sample: plan.willChange.slice(0, SETTLE_SAMPLE),
      };
    },

    /** Tinh lai ke hoach; so to se doi khac so da xem truoc thi 409, khong ghi gi. */
    async settle(body: Record<string, unknown>, actor: string): Promise<number> {
      const expected = body?.expectedWillChange;
      if (typeof expected !== 'number' || !Number.isInteger(expected) || expected < 0) {
        throw new EcusOperatorsHttpError(400, 'invalid_request', 'Thiếu số tờ đã xem trước.');
      }
      const plan = await planSettlement(body);
      if (plan.willChange.length !== expected) {
        throw new EcusOperatorsHttpError(409, 'preview_stale', PREVIEW_STALE_MESSAGE);
      }
      return store.applySettlement({ changes: plan.willChange, actor, now: currentDate().toISOString() });
    },

    async updateMachine(pcNameParam: string, body: Record<string, unknown>, actor: string): Promise<MachineView | null> {
      const roster = await readRoster();
      const plan = planMachineUpdate(
        { pcName: pcNameParam, kind: body?.kind, note: body?.note, owners: body?.owners },
        roster.names,
      );
      try {
        await store.replaceMachine({ ...plan, actor, now: currentDate().toISOString() });
      } catch (err) {
        if ((err as { code?: unknown })?.code === '23P01') {
          throw new EcusOperatorsHttpError(409, 'machine_owner_overlap', `Máy ${plan.pcName} có hai người phụ trách trùng ngày.`);
        }
        throw err;
      }
      return (await listMachines()).find((machine) => machine.pcName === plan.pcName) ?? null;
    },

    /** Phân loại máy chờ quy đổi + máy nhân viên thiếu giai đoạn đầu + cấu hình tự phân loại (L2–L4). */
    async triage() {
      if (!isTriageStore(store)) {
        throw new EcusOperatorsHttpError(501, 'not_supported', 'Phân loại máy chỉ dùng được khi máy chủ chạy PostgreSQL.');
      }
      const [machines, gaps, settings] = await Promise.all([
        readRoster().then((roster) => buildMachineTriage(store, roster, addDays(today(), -TRIAGE_DAYS))),
        store.readOwnerGaps(),
        store.readTriageSettings(),
      ]);
      return { machines, gaps: gaps.map(planOwnerGap), settings };
    },

    async writeTriageSettings(body: Record<string, unknown>, actor: string) {
      if (!isTriageStore(store)) {
        throw new EcusOperatorsHttpError(501, 'not_supported', 'Phân loại máy chỉ dùng được khi máy chủ chạy PostgreSQL.');
      }
      if (typeof body?.autoExternal !== 'boolean') {
        throw new EcusOperatorsHttpError(400, 'invalid_request', 'Thiếu trạng thái bật/tắt tự phân loại.');
      }
      return store.writeTriageSettings({ autoExternal: body.autoExternal, updatedAt: currentDate().toISOString(), updatedBy: actor });
    },

    async markExternal(body: Record<string, unknown>, actor: string): Promise<number> {
      if (Array.isArray(body?.items)) {
        // Kèm ghi chú từng máy (vd "Máy của đại lý JNB") — xác nhận cả nhóm ở tab Máy tính.
        if (!isTriageStore(store)) {
          throw new EcusOperatorsHttpError(501, 'not_supported', 'Ghi chú máy ngoài chỉ dùng được khi máy chủ chạy PostgreSQL.');
        }
        const seen = new Set<string>();
        const items: Array<{ pcName: string; note: string }> = [];
        for (const entry of body.items as Array<Record<string, unknown>>) {
          const pcName = normalizePcName(entry?.pcName);
          if (!pcName || seen.has(pcName)) continue;
          seen.add(pcName);
          items.push({ pcName, note: typeof entry?.note === 'string' ? entry.note.trim().slice(0, 200) : '' });
        }
        if (!items.length || items.length > MAX_MARK_EXTERNAL) {
          throw new EcusOperatorsHttpError(400, 'invalid_request', 'Danh sách máy cần có từ 1 đến 500 máy.');
        }
        return store.markExternalItems(items, actor);
      }
      const raw = body?.pcNames;
      const names = Array.isArray(raw)
        ? Array.from(new Set(raw.map((name) => normalizePcName(name)).filter(Boolean)))
        : [];
      if (!Array.isArray(raw) || !names.length || raw.length > MAX_MARK_EXTERNAL) {
        throw new EcusOperatorsHttpError(400, 'invalid_request', 'Danh sách máy cần có từ 1 đến 500 máy.');
      }
      return store.markExternal(names, actor);
    },

    async mstSummary(mstInput: unknown) {
      const mst = typeof mstInput === 'string' ? mstInput.trim() : '';
      if (!mst) {
        throw new EcusOperatorsHttpError(400, 'invalid_request', 'Thiếu mã số thuế.');
      }
      const day = today();
      const since = addDays(day, -SUMMARY_DAYS);
      const [summary, { owners }, byStaff, modes, roster] = await Promise.all([
        store.readMstSummary(mst, since),
        store.readMachines(),
        store.readMstByStaff(mst, since),
        store.readMstModes(),
        readRoster(),
      ]);
      const periods = toPeriods(owners);
      // Design 4.4: nguoi count-only hom nay (nhom quan ly) khong tham gia goi y chia — tinh cho ho thi mat diem.
      const countOnlyOn = roster.countOnlyOn ?? (() => false);
      const countableStaff = byStaff.filter((row) => !countOnlyOn(row.staffName, day));
      return {
        since,
        total: summary.total,
        byMachine: summary.byMachine.map((row) => ({
          pc: row.pc,
          staffName: ownerOn(periods, row.pc, day),
          declarations: row.declarations,
        })),
        mode: modes.includes(mst) ? 'split' : 'assignee',
        byStaff,
        suggestSplit: splitSuggestion(countableStaff) ?? { suggest: false, people: [] },
      };
    },

    /** MST đang chia theo người truyền (badge của danh sách Gán MST, R4A.5). */
    listMstModes(): Promise<string[]> {
      return store.readMstModes();
    },

    async putMstMode(body: Record<string, unknown>, actor: string): Promise<'split' | 'assignee'> {
      const mst = typeof body?.mst === 'string' ? body.mst.trim() : '';
      const mode = body?.mode;
      if (!mst || (mode !== 'split' && mode !== 'assignee')) {
        throw new EcusOperatorsHttpError(400, 'invalid_request', 'Thiếu mã số thuế hoặc chế độ không hợp lệ.');
      }
      if (mode === 'split') {
        await store.putMstMode(mst, actor, currentDate().toISOString());
      } else {
        await store.deleteMstMode(mst);
      }
      return mode;
    },

    async splitPreview(body: Record<string, unknown>) {
      const plan = await planSplit(store, await readRoster(), parseSplitInput(body));
      return {
        willChange: plan.willChange.length,
        skippedReviewed: plan.skippedReviewed,
        skippedKeep: plan.skippedKeep,
        skippedManual: plan.skippedManual,
        skippedUnresolved: plan.skippedUnresolved,
        skippedManager: plan.skippedManager,
        alreadyOk: plan.alreadyOk,
        sample: plan.willChange.slice(0, SETTLE_SAMPLE),
      };
    },

    /** Tinh lai ke hoach chia; so to se doi khac so da xem truoc thi 409, khong ghi gi. */
    async split(body: Record<string, unknown>, actor: string): Promise<number> {
      const expected = body?.expectedWillChange;
      if (typeof expected !== 'number' || !Number.isInteger(expected) || expected < 0) {
        throw new EcusOperatorsHttpError(400, 'invalid_request', 'Thiếu số tờ đã xem trước.');
      }
      const plan = await planSplit(store, await readRoster(), parseSplitInput(body));
      if (plan.willChange.length !== expected) {
        throw new EcusOperatorsHttpError(409, 'preview_stale', PREVIEW_STALE_MESSAGE);
      }
      return store.applySettlement({
        changes: plan.willChange,
        actor,
        now: currentDate().toISOString(),
        eventType: 'operator_auto',
      });
    },

    async refetch(body: Record<string, unknown>, actor: string): Promise<RecordRangeResult> {
      const from = body?.from;
      const to = body?.to;
      if (!isYmd(from) || !isYmd(to) || from > to) {
        throw new EcusOperatorsHttpError(400, 'invalid_request', 'Khoảng ngày không hợp lệ.');
      }
      const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
      if (days > MAX_STEP_DAYS) {
        throw new EcusOperatorsHttpError(400, 'invalid_request', 'Khoảng ngày lấy thông tin máy tối đa 7 ngày.');
      }
      const result: RecordRangeResult = { fetched: 0, stored: 0, machinesAdded: 0, failed: '' };
      try {
        await walkRange(store, runner, { from, to }, actor, () => currentDate().toISOString(), result);
      } catch (err) {
        throw new EcusOperatorsHttpError(
          502,
          'ecus_unavailable',
          `Không đọc được ECUS: ${errorReason(err)}. Kiểm tra kết nối ở Tờ khai › Cài đặt › ECUS.`,
        );
      }
      return result;
    },
  };
}

export type EcusMachinesService = ReturnType<typeof createEcusMachinesService>;
