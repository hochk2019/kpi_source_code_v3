import React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

// Mũi tên lên/xuống hạng so với kỳ trước (spec report-page-upgrade design mục 4):
// move > 0 lên hạng, move < 0 xuống hạng, 0 giữ hạng, null không có dữ liệu thì không hiện gì.
export function RankMove({ move }) {
  if (move === null || move === undefined || !Number.isFinite(move)) return null;

  if (move > 0) {
    return (
      <span
        aria-label={`Lên ${move} hạng`}
        className="inline-flex shrink-0 items-center text-xs font-medium tabular-nums text-[color:var(--ds-success-text)]"
      >
        <ChevronUp size={14} aria-hidden="true" />
        {move}
      </span>
    );
  }
  if (move < 0) {
    return (
      <span
        aria-label={`Xuống ${Math.abs(move)} hạng`}
        className="inline-flex shrink-0 items-center text-xs font-medium tabular-nums text-[color:var(--ds-destructive)]"
      >
        <ChevronDown size={14} aria-hidden="true" />
        {Math.abs(move)}
      </span>
    );
  }
  return (
    <span aria-label="Giữ hạng" className="inline-flex shrink-0 items-center text-xs text-[color:var(--ds-text-muted)]">
      —
    </span>
  );
}

export default RankMove;
