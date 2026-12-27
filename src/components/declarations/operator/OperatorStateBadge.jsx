import React from "react";

import { cn } from "@/lib/utils";
import { OPERATOR_COPY } from "./operatorCopy.js";
import { operatorBadgeTone, rowOperatorState } from "./operatorState.js";

const TONE_CLASSES = {
  warning: "bg-ds-warning-soft text-ds-warning-text",
  muted: "bg-ds-surface-muted text-ds-text-secondary",
  success: "bg-ds-success-soft text-ds-success-text",
};

const reviewLabel = (review) => {
  switch (review?.source) {
    case "auto": return "Tự động · " + ({ cover: "làm hộ", transmit: "truyền hộ", draft: "nháp hộ", provisional: "truyền nháp hộ" }[review.kind] || "đã xử lý");
    case "manual": return "Đã xác minh";
    case "undo": return "Đã hoàn tác";
    case "edited": return "Đã sửa tay";
    default: return "";
  }
};

/** Badge trạng thái người làm trong ô "Trạng thái" (design 6.2); trạng thái khác không có badge. */
export default function OperatorStateBadge({ row }) {
  const state = rowOperatorState(row);
  const label = reviewLabel(row?.operator?.review);
  const tone = label ? (row?.operator?.review?.source === "auto" ? "success" : "muted") : operatorBadgeTone(state);
  if (!tone) return null;
  return (
    <span
      data-testid="operator-state-badge"
      className={cn("mr-1 inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", TONE_CLASSES[tone])}
    >
      {label || OPERATOR_COPY.badges[state]}
    </span>
  );
}
