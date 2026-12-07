// Tùy chọn "Nhớ trạng thái trang" (Lan chọn 2026-12-07): lưu theo trình duyệt (localStorage) nên
// dùng được cả khi chưa đăng nhập. Mặc định tắt. Khi bật, shell nhớ tab con + lọc nhanh của từng
// trang (pickRememberedParams); khi tắt, mọi trạng thái đã nhớ bị xoá.
import { pickRememberedParams } from "./appShellNavigation";

export const REMEMBER_PAGE_STATE_KEY = "kpi_remember_page_state_v1";
export const TAB_STATE_MEMORY_KEY = "kpi_tab_state_memory_v2";
// Bộ nhớ luôn-bật cũ (sessionStorage, 2026-12-05) — không còn dùng, dọn khi gặp.
const LEGACY_SESSION_MEMORY_KEY = "kpi_tab_url_memory_v1";

const listeners = new Set();

const storage = () => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

export function readRememberPageState() {
  return storage()?.getItem(REMEMBER_PAGE_STATE_KEY) === "1";
}

export function readTabStateMemory() {
  try {
    const raw = storage()?.getItem(TAB_STATE_MEMORY_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function writeTabStateMemory(memory) {
  const store = storage();
  if (!store) return;
  try {
    if (memory && Object.keys(memory).length) {
      store.setItem(TAB_STATE_MEMORY_KEY, JSON.stringify(memory));
    } else {
      store.removeItem(TAB_STATE_MEMORY_KEY);
    }
  } catch {
    // Đầy bộ nhớ hoặc chế độ riêng tư: thôi không nhớ, điều hướng vẫn hoạt động.
  }
}

/** Bật/tắt. Bật thì nhớ ngay trang đang mở để F5 liền sau đó đã vào đúng chỗ. */
export function setRememberPageState(on) {
  const store = storage();
  if (store) {
    try {
      if (on) {
        store.setItem(REMEMBER_PAGE_STATE_KEY, "1");
        const params = new URLSearchParams(window.location.search);
        const tab = params.get("tab");
        if (tab) writeTabStateMemory({ ...readTabStateMemory(), [tab]: pickRememberedParams(params) });
      } else {
        store.removeItem(REMEMBER_PAGE_STATE_KEY);
        store.removeItem(TAB_STATE_MEMORY_KEY);
      }
    } catch {
      // như trên
    }
  }
  for (const listener of [...listeners]) listener(Boolean(on));
}

export function subscribeRememberPageState(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Kiểu điều hướng của lần tải trang hiện tại: 'navigate' | 'reload' | 'back_forward'. */
export function readNavigationType() {
  try {
    const entry = window.performance?.getEntriesByType?.("navigation")?.[0];
    return typeof entry?.type === "string" ? entry.type : "navigate";
  } catch {
    return "navigate";
  }
}

export function clearLegacySessionMemory() {
  try {
    window.sessionStorage.removeItem(LEGACY_SESSION_MEMORY_KEY);
  } catch {
    // không quan trọng
  }
}
