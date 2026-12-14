// admin-area-upgrade B2 (design 6.3): kieu LogItem co dinh va ham tron thuan.
// Sap xep theo `at` giam dan roi `id` (chuoi) giam dan; `at` la chuoi ISO UTC
// nen so sanh chuoi tuong duong so sanh thoi gian.

export type LogItem = {
  id: string; // '<source>:<row id>'; slip: 'slip:<adjustment id>:<history id>'
  at: string;
  actor: string | null;
  actorName: string; // display name of the account, else the username, else 'Hệ thống'
  area: string;
  areaLabel: string;
  summary: string;
  subject: { label: string; href: string | null } | null;
};

export type LogCursor = {
  at: string;
  id: string;
};

function compareItems(left: LogItem, right: LogItem): number {
  if (left.at !== right.at) {
    return left.at < right.at ? 1 : -1;
  }
  if (left.id === right.id) {
    return 0;
  }
  return left.id < right.id ? 1 : -1;
}

/** Tron nhieu trang (moi trang da moi nhat truoc) thanh toi da `limit` muc moi nhat. */
export function mergeLogPages(pages: readonly (readonly LogItem[])[], limit: number): LogItem[] {
  const all: LogItem[] = [];
  for (const page of pages) {
    for (const item of page) {
      all.push(item);
    }
  }
  all.sort(compareItems);
  return all.slice(0, Math.max(0, limit));
}

/** Chuoi cursor `<at>|<id>` cua mot muc — dung cho tham so `before` cua trang sau. */
export function formatLogCursor(item: Pick<LogItem, 'at' | 'id'>): string {
  return `${item.at}|${item.id}`;
}

/**
 * Doc chuoi cursor `<at>|<id>`. `at` la ISO nen khong bao gio chua `|`;
 * cat o dau `|` dau tien de id van nguyen ven neu no chua `|`.
 */
export function parseLogCursor(raw: unknown): LogCursor | null {
  if (typeof raw !== 'string' || raw.length === 0) {
    return null;
  }
  const separator = raw.indexOf('|');
  if (separator <= 0 || separator === raw.length - 1) {
    return null;
  }
  return {
    at: raw.slice(0, separator),
    id: raw.slice(separator + 1),
  };
}

/**
 * Muc `item` co dung truoc cursor trong thu tu moi-nhat-truoc khong
 * (tuc thuoc cac trang sau cursor). Dung trong cac nguon doc bang bo nho.
 */
export function isOlderThanCursor(item: Pick<LogItem, 'at' | 'id'>, cursor: LogCursor): boolean {
  if (item.at !== cursor.at) {
    return item.at < cursor.at;
  }
  return item.id < cursor.id;
}
