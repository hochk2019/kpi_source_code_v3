import { useCallback, useEffect, useRef, useState } from "react";
import { createHqAgencyCatalogApi } from "@/lib/hqAgencyCatalogApi.js";

export function useAgencyCatalog({ api } = {}) {
  const apiRef = useRef(null);
  if (apiRef.current === null) apiRef.current = api ?? createHqAgencyCatalogApi();
  const generationRef = useRef(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    const generation = ++generationRef.current;
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRef.current.list();
      if (generation !== generationRef.current) return [];
      const nextItems = Array.isArray(payload?.items) ? payload.items : [];
      setItems(nextItems);
      return nextItems;
    } catch (caught) {
      if (generation === generationRef.current) setError(caught);
      throw caught;
    } finally {
      if (generation === generationRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload().catch(() => {});
  }, [reload]);

  useEffect(() => {
    const onFocus = () => {
      reload().catch(() => {});
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reload]);

  return { items, loading, error, reload };
}
