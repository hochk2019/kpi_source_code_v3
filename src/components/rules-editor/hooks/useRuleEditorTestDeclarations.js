import { useEffect, useState } from "react";

import { fetchRuleEditorTestDeclarations } from "@/lib/ruleEditorApi.js";

const EMPTY_ROWS = [];

export default function useRuleEditorTestDeclarations(enabled = false) {
  const [search, setSearch] = useState("");
  const query = search.trim();
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!enabled) {
      setSearch("");
      setResult(null);
      return undefined;
    }
    if (query.length === 1) return undefined;
    let cancelled = false;
    const load = () => fetchRuleEditorTestDeclarations(50, query)
      .then(rows => {
        if (!cancelled) setResult({ query, rows, error: "" });
      })
      .catch(error => {
        if (!cancelled) setResult({ query, rows: [], error: error?.message || "Không thể tải tờ khai thử quy tắc." });
      });
    const timer = window.setTimeout(load, query ? 275 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, query]);

  const current = enabled && result?.query === query ? result : null;
  return {
    rows: current?.rows ?? EMPTY_ROWS,
    error: current?.error ?? "",
    loading: enabled && query.length !== 1 && !current,
    search: query,
    setSearch,
  };
}
