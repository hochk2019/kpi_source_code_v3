import React from "react";
import { Filter, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { filterPartOf, planClearFilters } from "@/lib/appShellNavigation";
import { t } from "@/lib/i18n.js";
import {
  readRestoredFilters,
  readTabStateMemory,
  setRestoredFilters,
  subscribeRestoredFilters,
  subscribeUrlChanges,
  writeTabStateMemory,
} from "@/lib/pageStateMemory.js";

// Dải cảnh báo "đang lọc" (Lan 2026-12-07): shell vừa khôi phục bộ lọc đã nhớ cho trang đang mở.
// Tự ẩn khi người dùng đổi lọc hoặc rời trang; "Bỏ lọc" xoá lọc khỏi URL + bộ nhớ của trang rồi nhờ
// shell nạp lại nội dung trang (onCleared) để trang đọc lại URL.
// Trang có thể tự ghi lại URL theo thứ tự tham số của riêng nó — so theo tập, không theo thứ tự.
const sameParams = (a, b) => {
  const sorted = (value) => {
    const params = new URLSearchParams(value);
    params.sort();
    return params.toString();
  };
  return sorted(a) === sorted(b);
};

export default function RestoredFiltersNotice({ onCleared }) {
  const [restored, setRestored] = React.useState(() => readRestoredFilters());

  React.useEffect(() => subscribeRestoredFilters(setRestored), []);

  React.useEffect(() => {
    if (!restored) return undefined;
    const check = () => {
      const search = window.location.search;
      const tab = new URLSearchParams(search).get("tab");
      if (tab !== restored.tab || !sameParams(filterPartOf(search, restored.tab), restored.filters)) {
        setRestoredFilters(null);
      }
    };
    return subscribeUrlChanges(check);
  }, [restored]);

  if (!restored) return null;

  const clearFilters = () => {
    const plan = planClearFilters({
      currentSearch: window.location.search,
      tab: restored.tab,
      memory: readTabStateMemory(),
    });
    writeTabStateMemory(plan.memory);
    setRestoredFilters(null);
    window.history.replaceState(window.history.state, "", window.location.pathname + plan.nextSearch + window.location.hash);
    onCleared?.();
  };

  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text"
    >
      <Filter size={16} aria-hidden="true" className="shrink-0" />
      <span className="min-w-0 flex-1">{t("shell.restoredFilters.message")}</span>
      <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
        {t("shell.restoredFilters.clear")}
      </Button>
      <button
        type="button"
        aria-label={t("shell.restoredFilters.dismiss")}
        className="rounded p-1 hover:bg-ds-warning/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        onClick={() => setRestoredFilters(null)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
