import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImportWorkspaceTabId } from './importWorkspaceAccess';

export const IMPORT_TAB_QUERY_PARAM = 'importTab';

const ALL_IMPORT_TAB_IDS: readonly string[] = ['list', 'import', 'history', 'settings'];

export function isImportTabId(raw: string | null): boolean {
  return raw != null && ALL_IMPORT_TAB_IDS.includes(raw);
}

export function resolveImportTab(
  search: string,
  visibleTabs: ImportWorkspaceTabId[],
): ImportWorkspaceTabId {
  const raw = new URLSearchParams(search).get(IMPORT_TAB_QUERY_PARAM);
  if (raw && (visibleTabs as string[]).includes(raw)) return raw as ImportWorkspaceTabId;
  return visibleTabs[0] ?? 'list';
}

/** Trả "?..." giữ mọi param khác; chỉ đặt `importTab`. */
export function serializeImportTab(search: string, tab: ImportWorkspaceTabId): string {
  const params = new URLSearchParams(search);
  params.set(IMPORT_TAB_QUERY_PARAM, tab);
  return `?${params.toString()}`;
}

function currentUrlFor(tab: ImportWorkspaceTabId): string {
  const { pathname, search, hash } = window.location;
  return pathname + serializeImportTab(search, tab) + hash;
}

export function useImportWorkspaceTab(visibleTabs: ImportWorkspaceTabId[]): {
  activeTab: ImportWorkspaceTabId;
  setActiveTab: (tab: string) => void;
} {
  const tabsKey = visibleTabs.join(',');
  const tabsRef = useRef(visibleTabs);
  tabsRef.current = visibleTabs;

  const [activeTab, setActiveTabState] = useState<ImportWorkspaceTabId>(() =>
    resolveImportTab(window.location.search, visibleTabs),
  );

  // Mount / visibleTabs đổi: resolve lại, chuẩn hóa URL bằng replaceState nếu lệch.
  useEffect(() => {
    // Quyền chưa load xong (visibleTabs rỗng): giữ nguyên deep-link, chờ resolve khi quyền có.
    if (tabsRef.current.length === 0) return;
    const resolved = resolveImportTab(window.location.search, tabsRef.current);
    const current = new URLSearchParams(window.location.search).get(IMPORT_TAB_QUERY_PARAM);
    // Id hợp lệ (list/import/history/settings) không bao giờ bị rewrite khỏi URL:
    // quyền có thể tải theo giai đoạn (ví dụ lúc đầu chỉ thấy 'list'), và deep-link
    // phải sống sót để resolve đúng khi quyền đầy đủ. Chỉ normalize giá trị rác.
    if (current !== resolved && !isImportTabId(current)) {
      window.history.replaceState(window.history.state, '', currentUrlFor(resolved));
    }
    setActiveTabState(resolved);
  }, [tabsKey]);

  useEffect(() => {
    const onPopState = () => {
      setActiveTabState(resolveImportTab(window.location.search, tabsRef.current));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const setActiveTab = useCallback((tab: string) => {
    if (!(tabsRef.current as string[]).includes(tab)) return;
    const next = tab as ImportWorkspaceTabId;
    window.history.pushState(window.history.state, '', currentUrlFor(next));
    setActiveTabState(next);
  }, []);

  return { activeTab, setActiveTab };
}
