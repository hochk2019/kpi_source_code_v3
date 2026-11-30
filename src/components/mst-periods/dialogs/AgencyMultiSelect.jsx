import React, { useMemo, useState } from "react";
import { Check, ChevronsUpDown, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import { normalizeAgencyLabel } from "../../../../packages/domain/src/agencyLabel.js";
import { MST_PERIODS_COPY, fillCopyTemplate } from "../mstPeriodsCopy.js";

const copy = MST_PERIODS_COPY.agencyMultiSelect;

export default function AgencyMultiSelect({
  value = [],
  onChange,
  items = [],
  loading = false,
  error = null,
  disabled = false,
  addHref,
  inputId,
  labelledBy,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = Array.isArray(value) ? value : [];
  const selectedSet = new Set(selected);

  const visibleItems = useMemo(() => {
    const needle = normalizeAgencyLabel(search);
    const list = Array.isArray(items) ? items : [];
    if (!needle) return list;
    return list.filter((item) => [item.label, item.fullName, item.shortName, item.taxCode]
      .some((part) => normalizeAgencyLabel(part).includes(needle)));
  }, [items, search]);

  const toggle = (label) => {
    if (selectedSet.has(label)) onChange?.(selected.filter((item) => item !== label));
    else onChange?.([...selected, label]);
  };

  return (
    <div className="flex flex-col gap-2">
      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((label) => (
            <button
              key={label}
              type="button"
              aria-label={fillCopyTemplate(copy.removeChip, { label })}
              disabled={disabled}
              onClick={() => toggle(label)}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-ds-border-strong bg-ds-surface-muted px-2 py-1 text-sm text-ds-text-primary hover:bg-ds-surface-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring"
            >
              <span className="truncate">{label}</span>
              <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}

      <Popover open={open} onOpenChange={disabled ? undefined : setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={inputId}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-labelledby={labelledBy}
            disabled={disabled}
            className="h-9 w-full justify-between border-ds-border-strong bg-ds-surface-card px-3 text-left font-normal text-ds-text-primary hover:bg-ds-surface-muted"
          >
            <span className="truncate">{selected.length > 0 ? fillCopyTemplate(copy.selectedCount, { n: selected.length }) : copy.placeholder}</span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-0" align="start" side="bottom">
          <Command shouldFilter={false}>
            <CommandInput placeholder={copy.searchPlaceholder} value={search} onValueChange={setSearch} aria-label={copy.searchAriaLabel} autoFocus />
            <CommandList className="max-h-64 overflow-y-auto">
              {error ? (
                <div className="px-3 py-4 text-sm text-ds-text-secondary">{copy.loadError}</div>
              ) : loading ? (
                <div className="px-3 py-4 text-sm text-ds-text-muted">{copy.loading}</div>
              ) : (
                <>
                  <CommandEmpty>{copy.empty}</CommandEmpty>
                  <CommandGroup>
                    {visibleItems.map((item) => {
                      const checked = selectedSet.has(item.label);
                      const secondary = [item.fullName, item.taxCode].filter(Boolean).join(" · ");
                      return (
                        <CommandItem key={item.id || item.label} value={item.label} onSelect={() => toggle(item.label)} className="flex items-start gap-2">
                          <Check className={`mt-0.5 h-4 w-4 shrink-0 ${checked ? "opacity-100" : "opacity-0"}`} aria-hidden="true" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{item.label}</span>
                            {secondary ? <span className="block truncate text-xs text-ds-text-muted">{secondary}</span> : null}
                          </span>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </>
              )}
              {addHref ? (
                <div className="border-t border-ds-border-subtle px-3 py-2">
                  <a href={addHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-ds-accent underline-offset-2 hover:underline">
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    {copy.addLink}
                  </a>
                </div>
              ) : null}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
