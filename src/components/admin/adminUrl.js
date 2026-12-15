// admin-area-upgrade (design 2.4): doc/ghi tham so tren URL cua cac muc Quan tri. Ghi bang
// replaceState de khong them vao lich su trinh duyet; null/undefined/'' nghia la xoa khoa.

export function readParams() {
  return new URLSearchParams(window.location.search);
}

export function writeParams(updates) {
  const params = readParams();
  for (const [key, value] of Object.entries(updates)) {
    if (value === null || value === undefined || value === "") {
      params.delete(key);
    } else {
      params.set(key, value);
    }
  }
  window.history.replaceState(
    window.history.state,
    "",
    `${window.location.pathname}?${params.toString()}${window.location.hash || ""}`,
  );
}
