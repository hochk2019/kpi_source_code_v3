import { useCallback, useEffect, useRef, useState } from "react";

import { getAuth } from "@/auth/localAuth.js";
import { createPointSlipsApi } from "./pointSlipsApi.js";

// Hộp thư điểm cộng trừ của chuông thông báo (design 5.9): khi có người đăng nhập,
// gọi getInbox() lúc mount, khi có window event "kpi:point-slips-changed" (trang Điểm
// cộng trừ bắn sau mỗi lệnh ghi) và 60 s một nhịp khi tài liệu hiện. Lỗi bị nuốt:
// count về 0, chuông không hiện block — khách và phiên hỏng không thấy gì.

export const POINT_SLIPS_CHANGED_EVENT = "kpi:point-slips-changed";
const POLL_INTERVAL_MS = 60_000;
const EMPTY_INBOX = { pending: [], rejected: [], count: 0 };

const toInbox = (data) => ({
  pending: Array.isArray(data?.pending) ? data.pending : [],
  rejected: Array.isArray(data?.rejected) ? data.rejected : [],
  count: Number.isFinite(Number(data?.count)) ? Number(data.count) : 0,
});

export function usePointSlipInbox() {
  const apiRef = useRef(null);
  if (!apiRef.current) apiRef.current = createPointSlipsApi();
  const [inbox, setInbox] = useState(EMPTY_INBOX);

  const reload = useCallback(() => {
    // Không gọi /inbox khi không ai đăng nhập (design 5.9): endpoint luôn cần phiên,
    // gọi thừa chỉ nhận 401. Phiên thật nằm ở getAuth(); tài khoản khách của
    // getViewerAuth() không qua sessionCache nên không bao giờ qua cửa này.
    if (!getAuth()?.username) {
      setInbox(EMPTY_INBOX);
      return;
    }
    apiRef.current
      .getInbox()
      .then((data) => setInbox(toInbox(data)))
      .catch(() => setInbox(EMPTY_INBOX));
  }, []);

  useEffect(() => {
    reload();
    const onChanged = () => reload();
    window.addEventListener(POINT_SLIPS_CHANGED_EVENT, onChanged);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, POLL_INTERVAL_MS);
    return () => {
      window.removeEventListener(POINT_SLIPS_CHANGED_EVENT, onChanged);
      window.clearInterval(timer);
    };
  }, [reload]);

  return inbox;
}

export default usePointSlipInbox;
