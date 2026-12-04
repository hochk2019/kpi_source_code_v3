// Kiểu của slipPoints.js (spec kpi-adjustments-upgrade, design 2.2).

export type SlipKind = "quantity" | "grade";

export interface SlipOption {
  optionKey: string;
  label: string;
  group: string;
  groupLabel: string;
  category: string;
  kind: SlipKind;
  fullLabel: string;
  needsDeclaration: boolean;
  noteAlways: boolean;
  hasExtra: boolean;
  licenseCode?: string;
}

export interface SlipGroup {
  key: string;
  label: string;
  options: readonly SlipOption[];
}

export const SLIP_GROUPS: readonly SlipGroup[];
export const GRADE_CATEGORIES: readonly string[];

export function listSlipOptions(): SlipOption[];
export function findSlipOption(optionKey: string): SlipOption | null;
export function slipOptionKeyOf(category: string, licenseCode?: string): string;

export interface SlipUnits {
  unit: number;
  extraUnit: number | null;
  grades: { value: number; label: string }[] | null;
}

export function resolveSlipUnits(optionKey: string, settings?: unknown): SlipUnits | null;

export function roundSlipPoint(value: number): number;

export type SlipPointsError = "invalid_type" | "invalid_quantity" | "invalid_grade" | "invalid_extra";

export type SlipPointsResult =
  | {
      ok: true;
      quantity: number;
      unitPoints: number;
      extraQuantity: number | null;
      extraUnitPoints: number | null;
      totalPoints: number;
    }
  | { ok: false; error: SlipPointsError };

export function computeSlipPoints(input: {
  optionKey: string;
  quantity?: number;
  grade?: number;
  extraQuantity?: number;
  settings?: unknown;
}): SlipPointsResult;
