const KNOWN_THEMES = new Set(['light', 'dark', 'high-contrast']);

// Quyết định giao diện khi mở app: lựa chọn đã lưu thắng; chưa có (hoặc 'system') thì theo máy.
export function resolveInitialTheme(stored, prefersDark) {
  if (stored && KNOWN_THEMES.has(stored)) {
    return stored;
  }
  return prefersDark ? 'dark' : 'light';
}
