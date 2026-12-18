import { useCallback, useEffect, useState } from "react";

import { fetchRuleEditorCatalog } from "@/lib/ruleEditorApi.js";
import { RULES_SAVED_EVENT } from "@/lib/useUnknownTypeCodes.js";

const EMPTY_CATALOG = Object.freeze({
  typeOptions: [],
  licenseOptions: [],
  agencyOptions: [],
  excludedDeclarationsCount: 0,
});

export default function useRuleEditorCatalog() {
  const [catalog, setCatalog] = useState(EMPTY_CATALOG);

  const reload = useCallback(() => {
    fetchRuleEditorCatalog()
      .then((next) => {
        setCatalog({
          typeOptions: Array.isArray(next?.typeOptions) ? next.typeOptions : [],
          licenseOptions: Array.isArray(next?.licenseOptions) ? next.licenseOptions : [],
          agencyOptions: Array.isArray(next?.agencyOptions) ? next.agencyOptions : [],
          excludedDeclarationsCount: Number(next?.excludedDeclarationsCount) || 0,
        });
      })
      .catch((error) => {
        console.warn("Không thể tải danh mục gợi ý quy tắc KPI", error);
        setCatalog(EMPTY_CATALOG);
      });
  }, []);

  useEffect(() => {
    reload();
    const onSaved = () => reload();
    window.addEventListener(RULES_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(RULES_SAVED_EVENT, onSaved);
  }, [reload]);

  return catalog;
}