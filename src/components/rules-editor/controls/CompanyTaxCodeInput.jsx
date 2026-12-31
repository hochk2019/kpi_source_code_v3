import { useEffect, useId, useState } from "react";

import { Input } from "@/components/ui/input.tsx";
import { filterOptions } from "../model/optionSearch.js";

export default function CompanyTaxCodeInput({ value, onChange, options, catalogStatus }) {
  const id = useId();
  const [searching, setSearching] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const query = value.trim();
  const needle = /^\d[\d\s-]*$/.test(query) ? query.replace(/[\s-]/g, "") : query;
  const exactMatch = options.find(option => option.value === needle);
  const showResults = searching && needle.length >= 2;
  const matches = showResults
    ? exactMatch ? [exactMatch] : filterOptions(options, needle).slice(0, 7)
    : [];
  const active = highlighted < matches.length ? highlighted : -1;
  const listId = id + "-companies";
  const choose = (option) => {
    onChange(option.value);
    setSearching(false);
    setHighlighted(-1);
  };

  useEffect(() => {
    if (active >= 0) document.getElementById(listId + "-" + active)?.scrollIntoView?.({ block: "nearest" });
  }, [active, listId]);

  return (
    <div className="grid min-w-0 gap-1 text-sm font-medium">
      <label htmlFor={id}>MST doanh nghiệp</label>
      <Input id={id} name="taxCode" autoComplete="off" role="combobox" aria-autocomplete="list"
        aria-expanded={showResults && matches.length > 0}
        aria-controls={showResults && matches.length > 0 ? listId : undefined}
        aria-activedescendant={active >= 0 ? listId + "-" + active : undefined}
        data-company-search=""
        value={value} placeholder="Gõ tên công ty hoặc MST…"
        onBlur={() => setHighlighted(-1)}
        onChange={(event) => {
          onChange(event.target.value);
          setSearching(true);
          setHighlighted(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && showResults) {
            setSearching(false);
            setHighlighted(-1);
          } else if (matches.length && ["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            const next = event.key === "ArrowDown" ? active + 1 : active < 0 ? matches.length - 1 : active - 1;
            setHighlighted(Math.max(0, Math.min(next, matches.length - 1)));
          } else if (event.key === "Enter" && active >= 0) {
            event.preventDefault();
            choose(matches[active]);
          }
        }} />
      {showResults && matches.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Doanh nghiệp phù hợp"
          className="max-h-36 w-full overflow-y-auto overscroll-contain rounded-md border border-ds-border-subtle bg-ds-surface-card p-1">
          {matches.map((option, index) => (
            <li key={option.value} role="presentation">
              <button type="button" role="option" id={listId + "-" + index} tabIndex={-1}
                aria-selected={active === index} onMouseDown={event => event.preventDefault()}
                onClick={() => choose(option)}
                className="block min-h-11 w-full rounded-sm px-2 py-1 text-left hover:bg-ds-surface-muted aria-selected:bg-ds-surface-muted">
                <span className="block break-words text-xs font-semibold">{option.hint || "MST " + option.value}</span>
                {option.hint && <span className="block text-xs tabular-nums text-ds-text-secondary">{option.value}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!showResults && exactMatch?.hint && <span role="status" className="text-xs font-normal text-ds-text-secondary">{exactMatch.hint}</span>}
      {showResults && matches.length === 0 && <span role="status" className="text-xs font-normal text-ds-text-secondary">
        {catalogStatus === "loading" ? "Đang tải danh mục doanh nghiệp…" :
          catalogStatus === "error" ? "Chưa tải được danh mục. Bạn vẫn có thể nhập MST." :
          "Không tìm thấy doanh nghiệp. Bạn vẫn có thể nhập MST."}
      </span>}
    </div>
  );
}
