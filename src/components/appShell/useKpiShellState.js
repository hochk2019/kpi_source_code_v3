import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  APP_SHELL_FALLBACK_TAB,
  APP_SHELL_TAB_ALIASES,
  getVisibleAppNavigationSections,
  getVisibleAppTabIds,
  getAppTabDefinition,
  getVisibleAppTabs,
  resolveVisibleAppTab,
} from '@/lib/appShellNavigation';
import {
  APP_SHELL_WORKFLOW_TARGETS,
  getAppTabRootId,
  resolveAppShellFocusTarget,
} from '@/components/appShell/appShellWorkflowState.js';

function resolveTabRootFallbackTarget(targetId) {
  if (!targetId) {
    return null;
  }

  if (targetId.startsWith('app-tab-root-')) {
    return targetId;
  }

  const matchingTabId = Object.entries(APP_SHELL_WORKFLOW_TARGETS).find(([, targets]) =>
    Object.values(targets).includes(targetId),
  )?.[0];

  return matchingTabId ? getAppTabRootId(matchingTabId) : null;
}

function ensureLoadedTab(previousTabs, tabId) {
  if (previousTabs.has(tabId)) {
    return previousTabs;
  }

  return new Set([...previousTabs, tabId]);
}

export function useKpiShellState({
  activeTab = APP_SHELL_FALLBACK_TAB,
  currentUser,
  onTabChange,
  navigationIntent = null,
  // admin-area-upgrade D1 (design 2.3): phien khoi dong chua tai xong thi giu tab duoc yeu cau.
  authResolved = true,
}) {
  const visibleTabs = useMemo(() => getVisibleAppTabs(currentUser), [currentUser]);
  const navigationSections = useMemo(
    () => getVisibleAppNavigationSections(currentUser),
    [currentUser],
  );
  const allowedTabs = useMemo(() => getVisibleAppTabIds(currentUser), [currentUser]);
  const initialTab = useMemo(
    () => resolveVisibleAppTab(activeTab, currentUser, APP_SHELL_FALLBACK_TAB, null, { authResolved }),
    [activeTab, authResolved, currentUser],
  );

  const [tabValue, setTabValue] = useState(initialTab);
  const [loadedTabs, setLoadedTabs] = useState(() => new Set([initialTab]));
  const [pendingFocusTarget, setPendingFocusTarget] = useState(null);

  const markTabLoaded = useCallback((tabId) => {
    setLoadedTabs((previousTabs) => ensureLoadedTab(previousTabs, tabId));
  }, []);

  useEffect(() => {
    const nextTab = resolveVisibleAppTab(activeTab, currentUser, APP_SHELL_FALLBACK_TAB, null, { authResolved });
    markTabLoaded(nextTab);
    setTabValue(nextTab);
  }, [activeTab, authResolved, currentUser, markTabLoaded]);

  useEffect(() => {
    if (!authResolved || allowedTabs.has(tabValue)) {
      return;
    }

    const fallbackTab = resolveVisibleAppTab(tabValue, currentUser);
    markTabLoaded(fallbackTab);
    setTabValue(fallbackTab);

    if (fallbackTab !== tabValue) {
      onTabChange?.(fallbackTab);
    }
  }, [allowedTabs, authResolved, currentUser, markTabLoaded, onTabChange, tabValue]);

  const handleTabChange = useCallback(
    (value) => {
      // admin-area-upgrade D6: value co the la id tab cu (health/accounts/audit/export-audit).
      // Canonical hoa de render/danh dau da tai, nhung gui id goc len shell de alias machinery
      // trong planTabShellWrite tiem view mac dinh tuong ung.
      const canonical = APP_SHELL_TAB_ALIASES[value] || value;
      if (!allowedTabs.has(canonical)) {
        return;
      }

      setTabValue(canonical);
      markTabLoaded(canonical);
      onTabChange?.(value);
    },
    [allowedTabs, markTabLoaded, onTabChange],
  );

  useEffect(() => {
    const nextTarget = resolveAppShellFocusTarget(navigationIntent?.tab, navigationIntent?.focus);
    if (nextTarget) {
      setPendingFocusTarget(nextTarget);
    }
  }, [navigationIntent]);

  useEffect(() => {
    if (!pendingFocusTarget || typeof window === 'undefined') {
      return undefined;
    }

    let attempts = 0;
    let timeoutId = null;

    const scrollToTarget = () => {
      const target = document.getElementById(pendingFocusTarget);
      if (target) {
        if (typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        if (typeof target.focus === 'function') {
          target.focus({ preventScroll: true });
        }
        setPendingFocusTarget(null);
        return;
      }

      const fallbackTargetId = resolveTabRootFallbackTarget(pendingFocusTarget);
      if (fallbackTargetId && fallbackTargetId !== pendingFocusTarget) {
        const fallbackTarget = document.getElementById(fallbackTargetId);
        if (fallbackTarget) {
          if (typeof fallbackTarget.scrollIntoView === 'function') {
            fallbackTarget.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          if (typeof fallbackTarget.focus === 'function') {
            fallbackTarget.focus({ preventScroll: true });
          }
          setPendingFocusTarget(null);
          return;
        }
      }

      attempts += 1;
      if (attempts < 8) {
        timeoutId = window.setTimeout(scrollToTarget, 90);
      }
    };

    timeoutId = window.setTimeout(scrollToTarget, 60);

    return () => {
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [pendingFocusTarget, tabValue]);

  const requestTabNavigation = useCallback(
    (tabId, focus = null) => {
      const targetId = resolveAppShellFocusTarget(tabId, focus);
      if (targetId) {
        setPendingFocusTarget(targetId);
      }
      handleTabChange(tabId);
    },
    [handleTabChange],
  );

  const currentTab = useMemo(
    () =>
      visibleTabs.find((tab) => tab.id === tabValue) ||
      (!authResolved ? getAppTabDefinition(tabValue) : null) ||
      visibleTabs[0] ||
      null,
    [authResolved, tabValue, visibleTabs],
  );
  const currentSection = useMemo(
    () =>
      navigationSections.find((section) =>
        section.tabs.some((tab) => tab.id === currentTab?.id),
      ) ||
      navigationSections[0] ||
      null,
    [currentTab, navigationSections],
  );

  return {
    currentSection,
    currentTab,
    handleTabChange,
    loadedTabs,
    navigationSections,
    requestTabNavigation,
    tabValue,
    visibleTabs,
  };
}

export default useKpiShellState;
