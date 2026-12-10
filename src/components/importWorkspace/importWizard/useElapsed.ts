import { useEffect, useState } from 'react';

/** Số ms đã trôi qua kể từ `startedAt`; interval 1s chỉ tạo lại khi `startedAt` đổi (RV-24). */
export function useElapsed(startedAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  return Math.max(0, now - startedAt);
}
