import { useCallback, useEffect, useRef, useState } from "react";

import { fetchRuleEditorCatalog } from "@/lib/ruleEditorApi.js";
import { RULES_SAVED_EVENT } from "@/lib/useUnknownTypeCodes.js";

const EMPTY_CATALOG = Object.freeze({
  typeOptions: [],
  licenseOptions: [],
  agencyOptions: [],
  companyOptions: [],
  excludedDeclarationsCount: 0,
  status: "loading",
});

export default function useRuleEditorCatalog() {
  const [catalog, setCatalog] = useState(EMPTY_CATALOG);
  const requestId = useRef(0);

  const reload = useCallback(() => {
    const id = ++requestId.current;
    setCatalog(previous => ({ ...previous, status: "loading" }));
    fetchRuleEditorCatalog()
      .then((next) => {
        if (id !== requestId.current) return;
        setCatalog({
          typeOptions: Array.isArray(next?.typeOptions) ? next.typeOptions : [],
          licenseOptions: Array.isArray(next?.licenseOptions) ? next.licenseOptions : [],
          agencyOptions: Array.isArray(next?.agencyOptions) ? next.agencyOptions : [],
          companyOptions: Array.isArray(next?.companyOptions) ? next.companyOptions : [],
          excludedDeclarationsCount: Number(next?.excludedDeclarationsCount) || 0,
          status: "ready",
        });
      })
      .catch((error) => {
        if (id !== requestId.current) return;
        console.warn("Không thể tải danh mục gợi ý quy tắc KPI", error);
        setCatalog(previous => ({ ...previous, status: "error" }));
      });
  }, []);

  useEffect(() => {
    reload();
    const onSaved = () => reload();
    window.addEventListener(RULES_SAVED_EVENT, onSaved);
    return () => {
      requestId.current += 1;
      window.removeEventListener(RULES_SAVED_EVENT, onSaved);
    };
  }, [reload]);

  return { ...catalog, reload };
}
