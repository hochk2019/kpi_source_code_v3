export function buildReportingReadModels(
  rowsInput: unknown[],
  options?: {
    roster?: unknown;
    rules?: unknown;
    from?: string;
    to?: string;
    adjustments?: unknown[];
    limit?: number;
    officeCatalog?: Record<string, string>;
    slipCatalog?: unknown;
    /** Hôm nay yyyy-mm-dd: kỳ so sánh cùng số ngày khi kỳ chưa hết (spec company-view-redo T1). */
    today?: string;
  },
): {
  summary: Record<string, unknown>;
  staff: { range: Record<string, unknown>; ruleSet: Record<string, unknown>; total: number; keysHash: string; items: Record<string, unknown>[] };
  teams: { range: Record<string, unknown>; ruleSet: Record<string, unknown>; total: number; keysHash: string; items: Record<string, unknown>[] };
};

export function buildMonthlyReportingAggregates(
  rowsInput: unknown[],
  options?: {
    roster?: unknown;
    rules?: unknown;
    from?: string;
    to?: string;
    adjustments?: unknown[];
    limit?: number;
    generatedAt?: Date;
    slipCatalog?: unknown;
  },
): Record<string, unknown>;

export function groupRowsByMonth(rows: unknown[]): Map<string, unknown[]>;

export function createMonthlyRange(
  period: string,
  options?: { from?: string; to?: string },
): { from: string; to: string };

export function buildMonthlyAggregateQueryKey(query?: {
  from?: string;
  to?: string;
  limit?: number;
}): string;

export function buildDefaultMonthlyAggregateQuery(
  rowsInput: unknown[],
  adjustmentsInput?: unknown[],
): {
  from: string;
  to: string;
};

export function listReportingSchedules(
  entriesInput: unknown,
  options?: { asOf?: unknown },
): {
  total: number;
  items: Record<string, unknown>[];
};
