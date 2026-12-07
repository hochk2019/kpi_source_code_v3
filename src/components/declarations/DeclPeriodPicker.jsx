import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import { PERIOD, fillCopy } from "./declarationsCopy.js";
import { PERIOD_PRESETS, activePreset, presetPatch, validateCustomRange } from "./model/period.js";

// Bộ chọn kỳ (Lan yêu cầu 2026-12-07): nút mang nhãn kỳ đang xem nằm giữa hai mũi tên của dải số;
// bấm mở popover gồm lọc nhanh (tuần/tháng/quý/năm/tất cả, cùng từ vựng với Báo cáo KPI) và khoảng
// ngày tự chọn. Kết quả là một bản vá URL range/month/from/to (model/period.js).

export default function DeclPeriodPicker({ url, label = "", today = new Date(), onApply = () => {} }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const selected = activePreset(url, today);

  const handleOpenChange = (next) => {
    if (next) {
      setFrom(url?.range === "custom" ? url.from : "");
      setTo(url?.range === "custom" ? url.to : "");
      setError("");
    }
    setOpen(next);
  };

  const applyPreset = (option) => {
    const patch = presetPatch(option, today);
    if (!patch) return;
    onApply(patch);
    setOpen(false);
  };

  const applyRange = (event) => {
    event.preventDefault();
    const message = validateCustomRange(from, to);
    setError(message);
    if (message) return;
    onApply({ range: "custom", month: "", from, to });
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={fillCopy(PERIOD.pickerAria, { label })}
          className="inline-flex min-h-7 min-w-28 items-center justify-center gap-1 rounded-md px-2 text-sm font-semibold text-ds-text-primary transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
        >
          <span className="whitespace-nowrap tabular-nums">{label}</span>
          <ChevronDown className="h-3.5 w-3.5 text-ds-text-muted" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={PERIOD.pickerTitle} className="w-80 space-y-3 p-3">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-ds-text-muted">{PERIOD.quickTitle}</p>
          <div className="grid grid-cols-3 gap-1">
            {PERIOD_PRESETS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected === option.value}
                onClick={() => applyPreset(option.value)}
                className={cn(
                  "min-h-8 rounded-md px-2 text-left text-sm text-ds-text-secondary transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring",
                  selected === option.value && "bg-ds-accent-surface font-medium text-ds-text-primary",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <form className="space-y-2 border-t border-ds-border-subtle pt-3" onSubmit={applyRange} noValidate>
          <p className="text-xs font-medium text-ds-text-muted">{PERIOD.rangeTitle}</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs text-ds-text-secondary">
              <span className="block">{PERIOD.from}</span>
              <Input
                type="date"
                name="from"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                aria-invalid={error ? true : undefined}
                className="h-8 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs text-ds-text-secondary">
              <span className="block">{PERIOD.to}</span>
              <Input
                type="date"
                name="to"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                aria-invalid={error ? true : undefined}
                className="h-8 text-sm"
              />
            </label>
          </div>
          <p aria-live="polite" className="min-h-4 text-xs text-ds-destructive-text">
            {error}
          </p>
          <Button type="submit" size="sm" variant="secondary" className="w-full">
            {PERIOD.apply}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
