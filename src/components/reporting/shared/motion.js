// Motion dùng chung của trang Báo cáo KPI (spec report-page-upgrade design mục 12, R9):
// - useReducedMotion: true khi người dùng bật prefers-reduced-motion (mọi hiệu ứng phải tắt).
// - useEntranceKey(periodKey): hiệu ứng vào trang chạy đúng một lần cho mỗi kỳ báo cáo —
//   đổi view rồi quay lại không phát lại, đổi kỳ thì phát lại một lần. Luôn false khi reduced motion.
// - useCountUp(target, { duration, decimals, animate }): đếm từ 0 lên target bằng
//   requestAnimationFrame, ease-out cubic; khi reduced motion hoặc animate false thì trả target ngay.
import { useEffect, useRef, useState } from "react";

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleChange = () => setReduced(media.matches);
    media.addEventListener?.("change", handleChange);
    return () => media.removeEventListener?.("change", handleChange);
  }, []);

  return reduced;
}

// Set module-level ghi nhớ các kỳ đã phát hiệu ứng: mount lại cùng key không phát lại (design 12).
const playedKeys = new Set();

export function useEntranceKey(periodKey) {
  const reduced = useReducedMotion();
  const key = String(periodKey);
  // Quyết định một lần cho mỗi key trong vòng đời mount này: khi key đổi (đổi kỳ), đánh giá
  // lại — key đã nằm trong Set (đã phát) thì không phát lại. Ghi vào Set trong effect, nên
  // unmount rồi mount lại cùng key (đổi view rồi quay lại) sẽ thấy key đã có -> không phát lại.
  const decisionRef = useRef(null);
  if (decisionRef.current === null || decisionRef.current.key !== key) {
    decisionRef.current = { key, first: !playedKeys.has(key) };
  }

  useEffect(() => {
    playedKeys.add(key);
  }, [key]);

  return { animate: decisionRef.current.first && !reduced, key };
}

export function useCountUp(target, { duration = 600, decimals = 0, animate = false } = {}) {
  const reduced = useReducedMotion();
  const shouldAnimate = Boolean(animate) && !reduced;
  const numericTarget = Number(target) || 0;
  const [value, setValue] = useState(() => (shouldAnimate ? 0 : numericTarget));

  useEffect(() => {
    if (!shouldAnimate) {
      setValue(numericTarget);
      return undefined;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(numericTarget * eased);
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [numericTarget, duration, shouldAnimate]);

  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
