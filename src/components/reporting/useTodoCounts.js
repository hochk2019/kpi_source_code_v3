import { useEffect, useState } from "react";

import { createDeclarationsApi } from "@/components/declarations/declarationsApi.js";

const defaultApi = createDeclarationsApi();

/**
 * Số việc cần xử lý của kỳ đang xem (spec report-page-upgrade design 6.5): lấy từ dải số `strip`
 * của trang Tờ khai cho đúng kỳ, nên bấm sang trang đó thấy đúng con số này.
 * Trả null khi chưa có kỳ, đang tải hoặc lỗi (khi đó khối dùng số dự phòng của báo cáo).
 */
export function useTodoCounts({ from = "", to = "", enabled = true, api = defaultApi } = {}) {
  const [counts, setCounts] = useState(null);

  useEffect(() => {
    if (!enabled || !from || !to) {
      setCounts(null);
      return undefined;
    }
    const controller = new AbortController();
    let cancelled = false;
    api
      .getPage({ range: "custom", from, to, size: 25 }, { signal: controller.signal })
      .then((page) => {
        if (cancelled) return;
        const strip = page?.strip;
        setCounts(
          strip
            ? { noStaff: strip.noStaff, noTeam: strip.noTeam, unreviewed: strip.unreviewed, late: strip.late }
            : null,
        );
      })
      .catch(() => {
        if (!cancelled) setCounts(null);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [api, enabled, from, to]);

  return counts;
}

export default useTodoCounts;
