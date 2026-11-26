/**
 * Cờ "trang đang được tải lại/điều hướng đi".
 * Khi reload, trình duyệt hủy các fetch đang chạy của trang cũ (TypeError: Failed to fetch);
 * các hook dùng cờ này để không ghi console.error giả trong khoảnh khắc đó.
 * Cleanup của React không chạy khi unload nên không dùng AbortController cho mục đích này.
 */
let unloading = false;

if (typeof window !== "undefined") {
  const setUnloading = () => {
    unloading = true;
  };
  const resetUnloading = () => {
    unloading = false;
  };
  window.addEventListener("beforeunload", setUnloading);
  window.addEventListener("pagehide", setUnloading);
  window.addEventListener("pageshow", resetUnloading);
}

export function isPageUnloading() {
  return unloading;
}
