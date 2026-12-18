import { useEffect, useState } from "react";

import { fetchRuleEditorTestDeclarations } from "@/lib/ruleEditorApi.js";

export default function useRuleEditorTestDeclarations(enabled = false) {
  const [state, setState] = useState({ loading: false, rows: [], error: "" });

  useEffect(() => {
    if (!enabled) {
      setState({ loading: false, rows: [], error: "" });
      return undefined;
    }

    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    fetchRuleEditorTestDeclarations(50)
      .then((rows) => {
        if (!cancelled) {
          setState({ loading: false, rows, error: "" });
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setState({
            loading: false,
            rows: [],
            error: error?.message || "Không thể tải tờ khai thử quy tắc.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return state;
}