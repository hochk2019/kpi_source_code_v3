export type ReportingPreviousSummary = {
  range: { from: string; to: string };
  summary: { decls: number; kpi: number };
  teams: { key: string; name: string; kpi: number; decls: number }[];
  staff: { key: string; name: string; kpi: number; decls: number; rank: number }[];
};

export function attachViewExtras<T extends Record<string, unknown>>(
  readModels: T,
  range?: { from?: string; to?: string },
): T;

export function buildPreviousSummary(
  rowsInput: readonly Record<string, unknown>[],
  options?: Record<string, unknown>,
): ReportingPreviousSummary | null;

export function stripDetailRows<T extends Record<string, unknown>>(readModels: T): T;

export function pickDetailRows(
  readModels: Record<string, unknown>,
  scope: 'staff' | 'team',
  key: string,
): Record<string, unknown>[];
