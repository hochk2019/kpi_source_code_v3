import React from "react";

import { cn } from "@/lib/utils";
import { OPERATOR_COPY } from "./operatorCopy.js";
import { operatorBadgeTone, rowOperatorState } from "./operatorState.js";

const TONE_CLASSES = {
  warning: "bg-ds-warning-soft text-ds-warning-text",
  muted: "bg-ds-surface-muted text-ds-text-secondary",
};

/** Badge trạng thái người làm trong ô "Trạng thái" (design 6.2); trạng thái khác không có badge. */
export default function OperatorStateBadge({ row }) {
  const state = rowOperatorState(row);
  const tone = operatorBadgeTone(state);
  if (!tone) return null;
  return (
    <span
      data-testid="operator-state-badge"
      className={cn("mr-1 inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", TONE_CLASSES[tone])}
    >
      {OPERATOR_COPY.badges[state]}
    </span>
  );
}
