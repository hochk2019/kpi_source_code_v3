import React, { useEffect, useRef, useState } from "react";
import { XIcon } from "lucide-react";

import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { FORM as copy, fillCopy } from "./pointSlipsCopy.js";

// Ô tra cứu và các tờ khai đã chọn của form phiếu (design 5.6 mục 2).
// Debounce 300 ms, tối thiểu 3 ký tự; component không biết nghiệp vụ phiếu,
// chỉ báo onPick/onRemove cho SlipFormPanel quyết định điền người/tháng.

const INPUT_CLASS =
  "h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm text-ds-text-primary placeholder:text-ds-text-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring";

const digitsOf = (value) => String(value ?? "").replace(/\D+/g, "");

function emptyLookupItem(number) {
  return {
    soTk: number,
    date: "",
    month: "",
    company: "",
    mst: "",
    staffRaw: "",
    staffName: "",
    deleted: false,
    slips: [],
    notInSystem: true,
  };
}

function ownerLine(item) {
  if (!item.staffRaw) return "";
  if (!item.staffName) return item.staffRaw;
  return fillCopy(copy.declarationOwner, { rawName: item.staffRaw, canonical: item.staffName });
}

export default function SlipDeclarationPicker({
  required = false,
  picked = [],
  optionKey = "",
  editingSlipId = "",
  onPick = () => {},
  onRemove = () => {},
  lookup = async () => ({ items: [] }),
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const requestSeq = useRef(0);

  useEffect(() => {
    const value = query.trim();
    if (value.length < 3) {
      setResults([]);
      setSearched(false);
      return undefined;
    }
    let cancelled = false;
    setResults([]);
    setSearched(false);
    const timer = window.setTimeout(() => {
      const seq = ++requestSeq.current;
      Promise.resolve(lookup(value))
        .then((payload) => {
          if (cancelled || seq !== requestSeq.current) return;
          setResults(Array.isArray(payload?.items) ? payload.items : []);
          setSearched(true);
        })
        .catch(() => {
          if (cancelled || seq !== requestSeq.current) return;
          setResults([]);
          setSearched(true);
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, lookup]);

  const pickedNumbers = new Set(picked.map((item) => item.soTk));
  const visibleResults = results.filter((item) => item?.soTk && !pickedNumbers.has(item.soTk));
  const queryDigits = digitsOf(query);
  const canUseNumber =
    (queryDigits.length === 11 || queryDigits.length === 12) && !pickedNumbers.has(queryDigits);
  const duplicate = picked
    .flatMap((item) => (Array.isArray(item.slips) ? item.slips : []))
    .find((entry) => entry.optionKey === optionKey && entry.id !== editingSlipId);

  const pick = (item) => {
    onPick(item);
    setQuery("");
    setResults([]);
    setSearched(false);
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="slip-declaration-search" className="text-sm font-medium text-ds-text-primary">
        {required ? copy.declarations : copy.declarationsOptional}
      </label>
      <input
        id="slip-declaration-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={copy.declarationPlaceholder}
        autoComplete="off"
        className={INPUT_CLASS}
      />

      {visibleResults.length > 0 ? (
        <div className="overflow-hidden rounded-md border border-ds-border-subtle bg-ds-surface-card">
          {visibleResults.map((item) => (
            <button
              key={item.soTk}
              type="button"
              onClick={() => pick(item)}
              className="flex w-full flex-col gap-0.5 border-b border-ds-border-subtle px-3 py-2 text-left last:border-b-0 hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-mono text-xs font-medium text-ds-text-primary">{item.soTk}</span>
                {item.date ? <span className="text-xs text-ds-text-muted">{formatDisplayDate(item.date)}</span> : null}
                {item.deleted ? <span className="text-xs text-ds-warning-text">{copy.declarationDeleted}</span> : null}
              </span>
              <span className="text-xs text-ds-text-secondary">
                {fillCopy(copy.declarationResultLine2, {
                  company: item.company,
                  name: item.staffName || item.staffRaw,
                })}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {searched && visibleResults.length === 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-ds-text-muted">{copy.declarationNone}</span>
          {canUseNumber ? (
            <button
              type="button"
              onClick={() => pick(emptyLookupItem(queryDigits))}
              className="text-sm font-medium text-ds-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              {copy.useThisNumber}
            </button>
          ) : null}
        </div>
      ) : null}

      {picked.map((item) => (
        <div
          key={item.soTk}
          className="flex items-start gap-2 rounded-md border border-ds-border-subtle bg-ds-surface-card px-3 py-2"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-mono text-xs font-medium text-ds-text-primary">{item.soTk}</span>
              {item.date ? <span className="text-xs text-ds-text-muted">{formatDisplayDate(item.date)}</span> : null}
            </div>
            {item.notInSystem ? (
              <p className="mt-0.5 text-xs text-ds-warning-text">{copy.notInSystem}</p>
            ) : (
              <>
                {item.company || item.mst ? (
                  <p className="mt-0.5 truncate text-xs text-ds-text-secondary" title={item.company}>
                    {fillCopy(copy.declarationCard, { company: item.company, mst: item.mst })}
                  </p>
                ) : null}
                {ownerLine(item) ? <p className="mt-0.5 text-xs text-ds-text-muted">{ownerLine(item)}</p> : null}
              </>
            )}
          </div>
          <button
            type="button"
            aria-label={fillCopy(copy.removeDeclarationAria, { number: item.soTk })}
            onClick={() => onRemove(item.soTk)}
            className="rounded-md p-1 text-ds-text-secondary hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}

      {duplicate ? (
        <p className="rounded-md border border-ds-warning bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text">
          {fillCopy(copy.duplicateWarning, {
            name: duplicate.staffName,
            status: duplicate.status === "approved" ? copy.duplicateApproved : copy.duplicatePending,
          })}
        </p>
      ) : null}
    </div>
  );
}
