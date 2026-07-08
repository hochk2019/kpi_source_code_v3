import * as React from 'react';
import { cn } from '@/lib/utils';
import { clampTimeout } from '@/lib/ecusTimeoutUtils';

export interface TimeoutControlProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}

/**
 * Numeric input for ECUS SQL query timeout (seconds).
 * Clamps value to [min, max] on blur/Enter.
 *
 * Feature: ecus-sync-redesign
 * Requirements: 2.4, 2.6
 */
export function TimeoutControl({
  value,
  onChange,
  min = 10,
  max = 600,
  disabled = false,
}: TimeoutControlProps) {
  const [draft, setDraft] = React.useState(String(value));

  // Sync draft when external value changes
  React.useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number(draft);
    const clamped = clampTimeout(parsed, min, max);
    setDraft(String(clamped));
    if (clamped !== value) {
      onChange(clamped);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      commit();
      (e.target as HTMLInputElement).blur();
    }
  };

  return (
    <label className="flex items-center gap-1.5 text-sm whitespace-nowrap">
      <span className="text-muted-foreground">Timeout</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        aria-label="Timeout (giây)"
        className={cn(
          'border-input h-8 w-16 rounded-md border bg-transparent px-2 text-center text-sm shadow-xs',
          'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] outline-none',
          'disabled:pointer-events-none disabled:opacity-50',
        )}
      />
      <span className="text-muted-foreground text-xs">s</span>
    </label>
  );
}
