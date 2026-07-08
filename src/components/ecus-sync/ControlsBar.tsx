import * as React from 'react';
import { formatMstBadge } from '@/lib/ecusMstBadge';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { TimeoutControl } from './TimeoutControl';

export interface ControlsBarProps {
  period: { from: string; to: string };
  onPeriodChange: (period: { from: string; to: string }) => void;
  includeTaxCodes: string[];
  timeout: number;
  onTimeoutChange: (seconds: number) => void;
  disabled?: boolean;
}

/**
 * Single-line control strip: period selector, MST filter badge, and timeout.
 * Sticky-positioned so it remains visible while scrolling results.
 *
 * Feature: ecus-sync-redesign
 * Requirements: 2.1, 2.2, 2.3, 7.3
 */
export function ControlsBar({
  period,
  onPeriodChange,
  includeTaxCodes,
  timeout,
  onTimeoutChange,
  disabled = false,
}: ControlsBarProps) {
  const badgeText = formatMstBadge(includeTaxCodes);
  const hasTaxCodes = includeTaxCodes.length > 0;

  return (
    <div
      className="sticky top-0 z-10 flex items-center gap-4 border-b bg-white px-4 py-2"
      role="toolbar"
      aria-label="Điều khiển đồng bộ"
    >
      {/* Period selector */}
      <div className="flex items-center gap-2 text-sm">
        <label className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="text-muted-foreground">Từ</span>
          <input
            type="date"
            value={period.from}
            onChange={(e) =>
              onPeriodChange({ ...period, from: e.target.value })
            }
            disabled={disabled}
            aria-label="Ngày bắt đầu"
            className="border-input h-8 rounded-md border bg-transparent px-2 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] outline-none disabled:pointer-events-none disabled:opacity-50"
          />
        </label>
        <label className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="text-muted-foreground">Đến</span>
          <input
            type="date"
            value={period.to}
            onChange={(e) =>
              onPeriodChange({ ...period, to: e.target.value })
            }
            disabled={disabled}
            aria-label="Ngày kết thúc"
            className="border-input h-8 rounded-md border bg-transparent px-2 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] outline-none disabled:pointer-events-none disabled:opacity-50"
          />
        </label>
      </div>

      {/* MST badge with popover */}
      {hasTaxCodes ? (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-input bg-muted/50 px-3 text-sm font-medium shadow-xs hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
              aria-label={`Lọc MST: ${badgeText}`}
            >
              {badgeText}
              <ChevronDownIcon />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="max-h-60 w-56 overflow-y-auto p-2">
            <p className="mb-1 px-1 text-xs font-medium text-muted-foreground">
              Mã số thuế đang lọc
            </p>
            <ul className="space-y-0.5" role="list">
              {includeTaxCodes.map((code) => (
                <li
                  key={code}
                  className="rounded px-2 py-1 text-sm hover:bg-muted"
                >
                  {code}
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      ) : (
        <span className="inline-flex h-8 items-center rounded-md border border-input bg-muted/50 px-3 text-sm text-muted-foreground">
          {badgeText}
        </span>
      )}

      {/* Timeout control */}
      <TimeoutControl
        value={timeout}
        onChange={onTimeoutChange}
        disabled={disabled}
      />
    </div>
  );
}

/** Simple chevron-down icon (inline SVG to avoid external deps) */
function ChevronDownIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="ml-0.5 opacity-60"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
