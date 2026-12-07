import { useEffect, useMemo, useState } from "react";

import { loadRuleTimeline, loadRules } from "@/lib/rules.js";
import { RULES_KEY } from "@/lib/store.js";
import { subscribe as subscribeStorage } from "@/lib/storageClient.js";
import { vietnamYmd } from "../../../packages/domain/src/ruleTimeline.js";

// Ngữ cảnh chọn bộ quy tắc KPI theo ngày tờ khai, dùng chung cho ô Điểm của bảng, file Excel và
// tab Điểm KPI của panel. Bộ quy tắc nằm trong cache và có thể tải về SAU khi trang đã hiện
// (mở thẳng link, F5) — phải đọc lại khi cache đổi, không thì bảng chốt bộ quy tắc mặc định.
export function useKpiRuleContext() {
  const [version, setVersion] = useState(0);
  useEffect(() => subscribeStorage(RULES_KEY, () => setVersion((value) => value + 1)), []);
  return useMemo(
    () => ({ timeline: loadRuleTimeline(), fallback: loadRules(), today: vietnamYmd(new Date()) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version là tín hiệu "cache quy tắc vừa đổi"
    [version],
  );
}
