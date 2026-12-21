import * as React from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";

import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import { cn } from "@/lib/utils";
import {
  buildCalendarMonthGrid,
  getTodayIso,
  isIsoOutOfRange,
  isValidIsoDate,
  isoToDisplayDate,
  parseDateTextToIso,
} from "./date-input.utils.ts";

const WEEKDAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;
const MONTH_LABELS = [
  "Tháng 1",
  "Tháng 2",
  "Tháng 3",
  "Tháng 4",
  "Tháng 5",
  "Tháng 6",
  "Tháng 7",
  "Tháng 8",
  "Tháng 9",
  "Tháng 10",
  "Tháng 11",
  "Tháng 12",
] as const;

export interface DateInputChangeEvent {
  target: {
    value: string;
    name?: string;
  };
}

export interface DateInputProps {
  id?: string;
  name?: string;
  value?: string;
  onChange?: (event: DateInputChangeEvent) => void;
  onValueChange?: (iso: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  align?: "start" | "center" | "end";
  "aria-label"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  "data-testid"?: string;
}

function resolveInitialView(value?: string, min?: string, max?: string): { year: number; month: number } {
  const seed = isValidIsoDate(value)
    ? String(value)
    : (() => {
        const today = getTodayIso();
        if (min && isValidIsoDate(min) && today < min) return min;
        if (max && isValidIsoDate(max) && today > max) return max;
        return today;
      })();
  const [y, m] = seed.split("-").map(Number);
  return { year: y, month: m - 1 };
}

function buildYearOptions(viewYear: number, min?: string, max?: string): number[] {
  const currentYear = Number(getTodayIso().slice(0, 4));
  const minYear = min && isValidIsoDate(min) ? Number(min.slice(0, 4)) : Math.min(2018, viewYear - 5);
  const maxYear = max && isValidIsoDate(max) ? Number(max.slice(0, 4)) : Math.max(currentYear + 5, viewYear + 5);
  const start = Math.min(minYear, viewYear);
  const end = Math.max(maxYear, viewYear);
  const years: number[] = [];
  for (let y = start; y <= end; y += 1) {
    years.push(y);
  }
  return years;
}

export function DateInput({
  id,
  name,
  value = "",
  onChange,
  onValueChange,
  min,
  max,
  disabled = false,
  required = false,
  placeholder = "dd/mm/yyyy",
  className,
  inputClassName,
  align = "start",
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  "data-testid": dataTestId,
}: DateInputProps) {
  const normalizedValue = isValidIsoDate(value) ? value.trim() : "";
  const [text, setText] = React.useState<string>(() => isoToDisplayDate(normalizedValue));
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<{ year: number; month: number }>(() =>
    resolveInitialView(normalizedValue, min, max),
  );
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setText((prev) => {
      const parsedPrev = parseDateTextToIso(prev);
      if (parsedPrev === normalizedValue) return prev;
      return isoToDisplayDate(normalizedValue);
    });
  }, [normalizedValue]);

  const emitIso = React.useCallback(
    (nextIso: string) => {
      onValueChange?.(nextIso);
      onChange?.({ target: { value: nextIso, name } });
    },
    [name, onChange, onValueChange],
  );

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (disabled) return;
      if (nextOpen) {
        setView(resolveInitialView(normalizedValue, min, max));
      }
      setOpen(nextOpen);
    },
    [disabled, max, min, normalizedValue],
  );

  const handleTextChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    setText(raw);
    const parsed = parseDateTextToIso(raw);
    if (parsed !== null) {
      if (parsed !== normalizedValue) {
        emitIso(parsed);
      }
      if (parsed) {
        const [y, m] = parsed.split("-").map(Number);
        setView({ year: y, month: m - 1 });
      }
    }
  };

  const handleBlur = () => {
    const parsed = parseDateTextToIso(text);
    if (parsed === null) {
      setText(isoToDisplayDate(normalizedValue));
      return;
    }
    setText(isoToDisplayDate(parsed));
    if (parsed !== normalizedValue) {
      emitIso(parsed);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && !disabled) {
      event.preventDefault();
      handleOpenChange(true);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  const handlePickIso = (iso: string) => {
    setText(isoToDisplayDate(iso));
    if (iso !== normalizedValue) {
      emitIso(iso);
    }
    setOpen(false);
    inputRef.current?.focus();
  };

  const handlePrevMonth = () => {
    setView((prev) => (prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }));
  };

  const handleNextMonth = () => {
    setView((prev) => (prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }));
  };

  const todayIso = getTodayIso();
  const todayDisabled = isIsoOutOfRange(todayIso, min, max);
  const cells = React.useMemo(() => buildCalendarMonthGrid(view.year, view.month), [view.year, view.month]);
  const years = React.useMemo(() => buildYearOptions(view.year, min, max), [view.year, min, max]);
  const isInvalid = ariaInvalid === true || ariaInvalid === "true";

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverAnchor asChild>
        <div
          data-slot="date-input-wrapper"
          data-iso-value={normalizedValue}
          className={cn(
            "inline-flex h-9 w-full min-w-0 items-center rounded-md border border-ds-border-subtle bg-ds-surface-card text-sm text-ds-text-primary shadow-xs transition-[color,box-shadow,border-color]",
            "focus-within:border-ds-accent focus-within:ring-2 focus-within:ring-ds-accent-ring/40",
            isInvalid && "border-ds-destructive focus-within:border-ds-destructive focus-within:ring-ds-destructive/30",
            disabled && "cursor-not-allowed opacity-50",
            className,
          )}
        >
          <input
            ref={inputRef}
            id={id}
            name={name}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={text}
            min={min}
            max={max}
            placeholder={placeholder}
            disabled={disabled}
            required={required}
            aria-label={ariaLabel}
            aria-invalid={ariaInvalid}
            aria-describedby={ariaDescribedBy}
            data-testid={dataTestId}
            data-slot="date-input"
            onChange={handleTextChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className={cn(
              "h-full w-full min-w-0 flex-1 bg-transparent pl-2.5 pr-1 text-inherit tabular-nums outline-hidden placeholder:text-ds-text-muted-soft disabled:cursor-not-allowed",
              inputClassName,
            )}
          />
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              aria-label="Chọn ngày từ lịch"
              aria-expanded={open}
              className="inline-flex h-full shrink-0 items-center justify-center rounded-r-md px-2 text-ds-text-muted transition-colors hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ds-accent-ring disabled:pointer-events-none"
            >
              <Calendar className="size-4" aria-hidden="true" />
            </button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent
        align={align}
        className="w-[17.5rem] border-ds-border-subtle bg-ds-surface-overlay p-3 text-ds-text-primary shadow-[var(--ds-shadow-lg)]"
      >
        <div className="mb-2 flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Tháng trước"
            className="inline-flex size-7 items-center justify-center rounded-md text-ds-text-secondary transition-colors hover:bg-ds-surface-muted hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-1">
            <select
              aria-label="Chọn tháng"
              value={view.month}
              onChange={(event) => setView((prev) => ({ ...prev, month: Number(event.target.value) }))}
              className="h-7 rounded-md border border-ds-border-subtle bg-ds-surface-card px-1.5 text-xs font-medium text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              {MONTH_LABELS.map((label, index) => (
                <option key={label} value={index}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Chọn năm"
              value={view.year}
              onChange={(event) => setView((prev) => ({ ...prev, year: Number(event.target.value) }))}
              className="h-7 rounded-md border border-ds-border-subtle bg-ds-surface-card px-1.5 text-xs font-medium tabular-nums text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Tháng sau"
            className="inline-flex size-7 items-center justify-center rounded-md text-ds-text-secondary transition-colors hover:bg-ds-surface-muted hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mb-1 grid grid-cols-7 gap-0.5 text-center text-xs font-medium text-ds-text-muted">
          {WEEKDAY_LABELS.map((label) => (
            <span key={label} className="py-1">
              {label}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5">
          {cells.map((cell) => {
            const isSelected = cell.iso === normalizedValue;
            const isToday = cell.iso === todayIso;
            const outOfRange = isIsoOutOfRange(cell.iso, min, max);
            return (
              <button
                key={cell.iso}
                type="button"
                disabled={outOfRange}
                aria-label={isoToDisplayDate(cell.iso)}
                aria-pressed={isSelected}
                aria-current={isToday ? "date" : undefined}
                onClick={() => handlePickIso(cell.iso)}
                className={cn(
                  "inline-flex h-8 w-full items-center justify-center rounded-md text-xs tabular-nums transition-[color,background-color,transform] duration-(--ds-duration-press) active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-ds-accent-ring",
                  isSelected
                    ? "bg-ds-accent font-semibold text-ds-on-accent"
                    : isToday
                      ? "border border-ds-accent font-semibold text-ds-accent hover:bg-ds-accent-soft"
                      : cell.inCurrentMonth
                        ? "text-ds-text-primary hover:bg-ds-surface-muted"
                        : "text-ds-text-muted-soft hover:bg-ds-surface-muted",
                  outOfRange && "cursor-not-allowed opacity-35 hover:bg-transparent active:scale-100",
                )}
              >
                {cell.day}
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex items-center justify-between border-t border-ds-border-subtle pt-2">
          <button
            type="button"
            disabled={todayDisabled}
            onClick={() => handlePickIso(todayIso)}
            className="rounded-md px-2 py-1 text-xs font-medium text-ds-accent transition-colors hover:bg-ds-accent-soft focus-visible:outline-2 focus-visible:outline-ds-accent-ring disabled:pointer-events-none disabled:opacity-40"
          >
            Hôm nay
          </button>
          {!required && normalizedValue ? (
            <button
              type="button"
              onClick={() => handlePickIso("")}
              className="rounded-md px-2 py-1 text-xs font-medium text-ds-text-secondary transition-colors hover:bg-ds-surface-muted hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              Xóa
            </button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
