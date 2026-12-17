import React from "react";

import { cn } from "@/lib/utils";
import { normalizeCustomsChannel } from "../../../packages/domain/src/customsChannel.js";
import { CHANNEL_LABELS } from "./model/rowView.js";

const CHANNEL_DOT_CLASS = {
  xanh: "bg-ds-success",
  vang: "bg-ds-warning",
  do: "bg-ds-destructive",
};

/**
 * Hiển thị phân luồng với chấm màu token + chữ (không dùng màu làm tín hiệu duy nhất).
 */
export default function DeclChannelBadge({ channel }) {
  const key = normalizeCustomsChannel(channel);
  const label = CHANNEL_LABELS[key];
  if (!label) {
    return <span className="text-ds-text-muted">—</span>;
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-ds-text-primary">
      <span className={cn("size-2 shrink-0 rounded-full", CHANNEL_DOT_CLASS[key])} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
