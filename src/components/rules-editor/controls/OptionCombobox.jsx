import React, { useMemo, useState } from "react";

import { Button } from "@/components/ui/button.tsx";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import { filterOptions } from "@/components/rules-editor/model/optionSearch.js";
import { Check, ChevronsUpDown, Plus } from "lucide-react";

// Ô chọn một giá trị, lọc ngay khi gõ (không dấu, khớp cả từ khóa như tên đầy đủ / MST).
// Khác CodeMultiSelect: chọn một giá trị, không phải danh sách. Cho phép nhập giá trị mới.
export default function OptionCombobox({
  value = "",
  valueLabel,
  onChange,
  onSearchChange,
  options = [],
  placeholder = "Chọn",
  searchPlaceholder = "Tìm",
  emptyLabel = "Không tìm thấy.",
  addLabel = "Thêm",
  listHeading = "Đã ghi nhận",
  allowCustom = true,
  excludeValues = [],
  disabled = false,
  transformCustom = (text) => text,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const excluded = useMemo(
    () => new Set((excludeValues || []).map((entry) => String(entry ?? "").trim().toUpperCase())),
    [excludeValues]
  );
  const visible = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const item of options) {
      const key = String(item?.value ?? "").trim().toUpperCase();
      if (!key || seen.has(key) || excluded.has(key)) continue;
      seen.add(key);
      list.push(item);
    }
    return list;
  }, [options, excluded]);
  const filtered = useMemo(() => onSearchChange ? visible : filterOptions(visible, search), [visible, search, onSearchChange]);

  const trimmed = search.trim();
  const addText = trimmed ? `${addLabel} "${trimmed}"` : "";
  const canAdd = useMemo(() => {
    if (!allowCustom || !trimmed) return false;
    const upper = trimmed.toUpperCase();
    return !visible.some((item) => String(item?.value ?? "").trim().toUpperCase() === upper);
  }, [allowCustom, trimmed, visible]);

  const updateSearch = (nextSearch) => {
    setSearch(nextSearch);
    onSearchChange?.(nextSearch);
  };

  const handleOpenChange = (nextOpen) => {
    if (disabled) return;
    setOpen(nextOpen);
    if (!nextOpen) updateSearch("");
  };

  const pick = (nextValue) => {
    onChange?.(nextValue);
    handleOpenChange(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" disabled={disabled} className="w-full justify-between">
          <span className="truncate text-left">{valueLabel || value || placeholder}</span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-full min-w-64 p-0">
        <Command shouldFilter={false}>
          <CommandInput value={search} onValueChange={updateSearch} placeholder={searchPlaceholder} />
          <CommandList className="max-h-64 overflow-y-auto">
            <CommandEmpty>{onSearchChange ? <span role="status">{emptyLabel}</span> : emptyLabel}</CommandEmpty>
            {canAdd ? (
              <CommandGroup heading="Thêm mới">
                <CommandItem value="__custom__" onSelect={() => pick(transformCustom(trimmed))}>
                  <Plus className="mr-2 size-4" />
                  {addText}
                </CommandItem>
              </CommandGroup>
            ) : null}
            <CommandGroup heading={listHeading}>
              {filtered.map((item) => {
                const text = String(item?.value ?? "");
                const isPicked = String(value ?? "").trim().toUpperCase() === text.toUpperCase();
                return (
                  <CommandItem key={text} value={text} onSelect={() => pick(text)}>
                    <Check className={`mr-2 size-4 ${isPicked ? "opacity-100" : "opacity-0"}`} />
                    <div className="flex flex-1 flex-col">
                      <span className="font-medium">{item.label || text}</span>
                      {item?.hint ? (
                        <span className="text-xs text-muted-foreground">{item.hint}</span>
                      ) : null}
                    </div>
                    {item?.count ? (
                      <span className="ml-auto text-xs text-muted-foreground">
                        {item.count.toLocaleString("vi-VN")} tờ
                      </span>
                    ) : null}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
