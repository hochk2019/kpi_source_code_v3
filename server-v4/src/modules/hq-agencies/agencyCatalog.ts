import { planAgencyWrite as planAgencyWriteShared } from '../../../../packages/domain/src/agencyCatalogRules.js';

export type AgencyCatalogEntry = {
  id: string;
  taxCode: string;
  fullName: string;
  shortName: string;
  label: string;
  labelNormalized: string;
  usageCount: number;
};

export type AgencyCatalogInput = {
  taxCode?: unknown;
  fullName?: unknown;
  shortName?: unknown;
};

export type AgencyCatalogWriteValues = {
  taxCode: string;
  fullName: string;
  shortName: string;
  label: string;
  labelNormalized: string;
};

export type AgencyCatalogPlan =
  | { ok: true; action: 'create' | 'update'; value: AgencyCatalogWriteValues }
  | { ok: true; action: 'delete' }
  | {
      ok: false;
      statusCode: number;
      code: string;
      message: string;
      details?: Record<string, unknown>;
    };

export type PlanAgencyWriteInput = {
  action: 'create' | 'update' | 'delete';
  input?: AgencyCatalogInput;
  current?: AgencyCatalogEntry | null;
  existing?: readonly AgencyCatalogEntry[];
};

export function planAgencyWrite(plan: PlanAgencyWriteInput): AgencyCatalogPlan {
  return planAgencyWriteShared(plan) as AgencyCatalogPlan;
}
