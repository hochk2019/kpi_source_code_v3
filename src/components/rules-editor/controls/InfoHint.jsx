import React from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { Info as InfoIcon } from "lucide-react";

// Nut ⓘ nho hien cau giai thich cong thuc tinh diem khi tro/focus (R8.10, task D8c).
export default function InfoHint({ label, text }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={`Giải thích: ${label}`} className="inline-flex size-4 align-middle text-ds-text-muted">
          <InfoIcon className="size-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs">{text}</TooltipContent>
    </Tooltip>
  );
}
