import { createRequire } from 'node:module';

import { normalizeDeclarationNumber } from '../../legacy/legacy-normalizers.js';

type OperatorRulesModule = {
  normalizePcName: (value: unknown) => string;
};

const require = createRequire(import.meta.url);
const { normalizePcName } = require('../../../../packages/domain/src/operatorRules.js') as OperatorRulesModule;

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
};

type OperatorsStoreLike = {
  upsertFacts(rows: MappedOperatorFacts[], now: string): Promise<number>;
  ensureMachines(pcNames: string[], actor: string, now: string): Promise<string[]>;
};

type OperatorsRunnerLike = {
  fetchOperators(range: { from: string; to: string }, options?: { requestTimeout?: number }): Promise<unknown[]>;
};

const MAX_STEP_DAYS = 7;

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
  const dayMs = 24 * 60 * 60 * 1000;
  const steps: Array<{ from: string; to: string }> = [];
  let cursor = start.getTime();
  while (cursor <= end.getTime()) {
    const stepEnd = Math.min(cursor + (maxDays - 1) * dayMs, end.getTime());
    steps.push({ from: formatDay(new Date(cursor)), to: formatDay(new Date(stepEnd)) });
    cursor = stepEnd + dayMs;
  }
  return steps;
}

export function createEcusOperatorsService({
  store,
  runner,
  now,
}: {
  store: OperatorsStoreLike;
  runner: OperatorsRunnerLike;
  now?: () => string;
}) {
  const nowIso = () => (typeof now === 'function' ? now() : new Date().toISOString());

  return {
    async recordRange(range: { from: string; to: string }, actor: string): Promise<RecordRangeResult> {
      const result: RecordRangeResult = { fetched: 0, stored: 0, machinesAdded: 0, failed: '' };
      const steps = splitRangeSteps(range?.from, range?.to);
      try {
        for (const step of steps) {
          const rawRows = await runner.fetchOperators({ from: step.from, to: step.to });
          const rows = mapOperatorRows((Array.isArray(rawRows) ? rawRows : []) as RawOperatorRow[]);
          result.fetched += Array.isArray(rawRows) ? rawRows.length : 0;
          if (rows.length) {
            result.stored += await store.upsertFacts(rows, nowIso());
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
          }
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : `${err}`;
        result.failed = `Chưa lấy được thông tin máy từ ECUS: ${reason}`;
      }
      return result;
    },
  };
}

export type EcusOperatorsService = ReturnType<typeof createEcusOperatorsService>;
