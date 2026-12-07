import { requestV4Json } from "@/lib/v4WriteRequest.js";

// Client xử lý lệch người làm (design 5.3): xem trước và áp dụng trên /api/v4/ecus-operators.
export const OPERATOR_ROUTES = Object.freeze({
  settlePreview: "/api/v4/ecus-operators/settle/preview",
  settle: "/api/v4/ecus-operators/settle",
});

export function createOperatorApi({ request = requestV4Json } = {}) {
  return {
    /** { keys, choice: 'actual'|'keep'|'clear' } -> { willChange, skippedReviewed, skippedNotMismatch, skippedNotSettled, sample } */
    previewSettle({ keys, choice }) {
      return request("POST", OPERATOR_ROUTES.settlePreview, { keys, choice });
    },
    /** Áp dụng với số tờ đã xem trước; lệch thì máy chủ trả 409 preview_stale. */
    async settle({ keys, choice, expectedWillChange }) {
      const body = await request("POST", OPERATOR_ROUTES.settle, { keys, choice, expectedWillChange });
      return Number(body?.changed) || 0;
    },
  };
}
