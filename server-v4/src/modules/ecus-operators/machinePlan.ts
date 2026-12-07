import { createRequire } from 'node:module';

type OperatorRulesModule = {
  normalizePcName: (value: unknown) => string;
  samePerson: (a: unknown, b: unknown) => boolean;
};

const require = createRequire(import.meta.url);
const { normalizePcName, samePerson } = require('../../../../packages/domain/src/operatorRules.js') as OperatorRulesModule;

export class EcusOperatorsHttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'EcusOperatorsHttpError';
  }
}

export const MACHINE_KINDS = ['staff', 'external', 'shared', 'pending'] as const;
export type MachineKind = (typeof MACHINE_KINDS)[number];

export type OwnerInput = { staffName: string; effectiveFrom: string; effectiveTo: string };

export type MachineUpdateInput = {
  pcName: unknown;
  kind: unknown;
  note?: unknown;
  owners?: unknown;
};

export type PlannedMachine = { pcName: string; kind: MachineKind; note: string; owners: OwnerInput[] };

const YMD = /^\d{4}-\d{2}-\d{2}$/;

function isValidYmd(value: string): boolean {
  if (!YMD.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function toDmy(value: string): string {
  return value ? `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}` : '…';
}

function rangeText(owner: OwnerInput): string {
  return `${toDmy(owner.effectiveFrom)}–${toDmy(owner.effectiveTo)}`;
}

function overlaps(a: OwnerInput, b: OwnerInput): boolean {
  const aStartsBeforeBEnds = !a.effectiveFrom || !b.effectiveTo || a.effectiveFrom <= b.effectiveTo;
  const bStartsBeforeAEnds = !b.effectiveFrom || !a.effectiveTo || b.effectiveFrom <= a.effectiveTo;
  return aStartsBeforeBEnds && bStartsBeforeAEnds;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Design 5.2: chuan hoa lenh sua mot may hoac nem loi HTTP; staff_name luu theo cach viet trong Tổ đội. */
export function planMachineUpdate(input: MachineUpdateInput, rosterNames: readonly string[]): PlannedMachine {
  const pcName = normalizePcName(input?.pcName);
  if (!pcName) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Thiếu tên máy.');
  }
  const kind = text(input?.kind) as MachineKind;
  if (!MACHINE_KINDS.includes(kind)) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Loại máy không hợp lệ.');
  }
  const note = text(input?.note);
  const rawOwners = Array.isArray(input?.owners) ? (input.owners as unknown[]) : [];
  if (kind !== 'staff') {
    return { pcName, kind, note, owners: [] };
  }
  if (!rawOwners.length) {
    throw new EcusOperatorsHttpError(400, 'invalid_request', 'Máy của nhân viên cần ít nhất một người phụ trách.');
  }

  const owners: OwnerInput[] = rawOwners.map((raw) => {
    const row = (raw ?? {}) as Record<string, unknown>;
    const name = text(row.staffName);
    const rosterName = rosterNames.find((candidate) => samePerson(candidate, name));
    if (!rosterName) {
      throw new EcusOperatorsHttpError(400, 'unknown_staff', `Không tìm thấy nhân viên ${name} trong Tổ đội.`);
    }
    return { staffName: rosterName, effectiveFrom: text(row.effectiveFrom), effectiveTo: text(row.effectiveTo) };
  });

  for (const owner of owners) {
    const badFrom = owner.effectiveFrom !== '' && !isValidYmd(owner.effectiveFrom);
    const badTo = owner.effectiveTo !== '' && !isValidYmd(owner.effectiveTo);
    const reversed = owner.effectiveFrom !== '' && owner.effectiveTo !== '' && owner.effectiveTo < owner.effectiveFrom;
    if (badFrom || badTo || reversed) {
      throw new EcusOperatorsHttpError(400, 'invalid_request', `Ngày của người phụ trách máy ${pcName} không hợp lệ.`);
    }
  }

  for (let i = 0; i < owners.length; i += 1) {
    for (let j = i + 1; j < owners.length; j += 1) {
      if (overlaps(owners[i], owners[j])) {
        throw new EcusOperatorsHttpError(
          409,
          'machine_owner_overlap',
          `Máy ${pcName} có hai người phụ trách trùng ngày: ${rangeText(owners[i])} và ${rangeText(owners[j])}.`,
        );
      }
    }
  }

  return { pcName, kind, note, owners };
}
