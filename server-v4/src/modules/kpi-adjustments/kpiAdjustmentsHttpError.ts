// Lỗi HTTP của module kpi-adjustments, tách riêng để slipRules.ts (thuần) va service cung dung
// ma khong tao vong import. kpiAdjustmentsService.ts re-export de moi import cu van chay.

export class KpiAdjustmentsHttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'KpiAdjustmentsHttpError';
  }
}
