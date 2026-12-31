export const MANUAL_LICENSE_STAMP: 'manual';

export function ruleStampOf(
  ruleSet: { id?: unknown; updatedAt?: unknown } | null | undefined,
): string;

export interface LicenseReconcileResult {
  sourceCodes: string[];
  includedCodes: string[];
  excludedCodes: string[];
  pendingCodes?: string[];
}

export function reconcileLicenseCodes(
  input: { sourceCodes?: unknown; agencyText?: unknown; [key: string]: unknown },
  ruleSet: Record<string, unknown> | null | undefined,
): LicenseReconcileResult;

export type LicenseReconcileState = 'none' | 'manual' | 'current' | 'frozen' | 'stale';

export function licenseReconcileState(input: {
  sourceCount: number;
  stamp?: string | null;
  activeStamp?: string | null;
  reviewed?: boolean;
  declaredAt?: string | null;
  activeApplyFrom?: string | null;
}): LicenseReconcileState;

export function applyLicenseReconcileToRecord(
  record: Record<string, unknown>,
  result: LicenseReconcileResult,
): Record<string, unknown>;
