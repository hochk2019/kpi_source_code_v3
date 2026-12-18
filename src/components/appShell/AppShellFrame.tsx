import React from 'react';

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import RuntimeErrorBoundary from '@/components/errorBoundaries/RuntimeErrorBoundary.jsx';
import { ShellPageTitleContext } from '../../../packages/ui/src/pageTitleContext';
import { BackgroundStatusIndicator } from '@/components/appShell/BackgroundStatusIndicator';
import AccountMenu from '@/components/appShell/AccountMenu.tsx';
import RestoredFiltersNotice from '@/components/appShell/RestoredFiltersNotice.jsx';

import { Tooltip, TooltipProvider, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Menu } from 'lucide-react';
import { t } from '@/lib/i18n.js';
import { buildAppRailSections } from '@/lib/appShellNavigation.ts';
import type { NavSection, TabDefinition } from '@/lib/appShellNavigation.ts';
import type { AuthAccountView } from '@/types/index.js';

// ─── Types ─────────────────────────────────────────────────────────────────

interface AppShellFrameProps {
  sections: NavSection[];
  value: string;
  onValueChange: (value: string) => void;
  // Bắn khi click lại đúng tab đang active (Radix Tabs không bắn onValueChange cho trường hợp này)
  // — shell dùng để "về trang gốc": xóa tham số lọc của tab.
  onTabReselect?: (value: string) => void;
  currentTab: TabDefinition | null;
  currentSection: NavSection | null;
  accountAuth?: AuthAccountView | null;
  onLogin?: () => void;
  onLogout?: () => void;
  onChangePassword?: () => void;
  topBarEnd?: React.ReactNode;
  onOpenCommandCenter?: () => void;
  children: React.ReactNode;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function useCompactShellLayout(query = '(max-width: 1023px)'): boolean {
  const getMatches = React.useCallback(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }

    return window.matchMedia(query).matches;
  }, [query]);

  const [matches, setMatches] = React.useState(getMatches);

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia(query);
    const handleChange = (event: MediaQueryListEvent) => {
      setMatches(event.matches);
    };

    setMatches(mediaQuery.matches);

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, [getMatches, query]);

  return matches;
}

export default function AppShellFrame({
  sections,
  value,
  onValueChange,
  onTabReselect,
  currentTab,
  accountAuth = null,
  onLogin,
  onLogout,
  onChangePassword,
  topBarEnd,
  onOpenCommandCenter,
  children,
}: AppShellFrameProps) {
  const currentTabLabel = currentTab?.label || t('shell.defaultTabLabel');
  const isCompactLayout = useCompactShellLayout();
  const railSections = React.useMemo(
    () => buildAppRailSections(sections.flatMap((section) => section.tabs)),
    [sections],
  );
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [contentKey, setContentKey] = React.useState(0);
  const menuButtonRef = React.useRef(null);
  const drawerWasOpenRef = React.useRef(false);
  const activeAtPressRef = React.useRef<string | null>(null);

  // ui-refresh-2026 task 1.2c: radix khong quan ly focus vi trigger nam ngoai Dialog root;
  // tu tra focus ve nut menu khi drawer vua dong.
  React.useEffect(() => {
    if (drawerWasOpenRef.current && !drawerOpen) {
      menuButtonRef.current?.focus();
    }
    drawerWasOpenRef.current = drawerOpen;
  }, [drawerOpen]);

  return (
    <Tabs
      value={value}
      onValueChange={onValueChange}
      // cng-nmdd: Tab bàn phím chỉ di chuyển focus qua rail; Enter/Space/click mới chuyển trang.
      activationMode="manual"
      orientation="vertical"
      className="ds-app-shell"
      data-shell-layout={isCompactLayout ? 'compact' : 'full'}
    >
      <div
        className="ds-app-shell__layout"
        data-shell-layout={isCompactLayout ? 'compact' : 'full'}
      >
        {!isCompactLayout ? (
          <aside className="ds-app-shell__sidebar" aria-label={t('shell.nav.ariaLabel')}>
            <nav className="ds-app-shell__rail">
              <div className="ds-app-shell__logo-block">
                <img
                  className="ds-app-shell__brand-logo"
                  src="/brand/golden-logistics-logo.png"
                  alt="Golden Logistics"
                  width="128"
                  height="128"
                />
                <hr className="ds-app-shell__logo-rule" />
              </div>
              {railSections.map((group) => {
                return (
                  <div
                    key={group.label || group.tabs.map((tab) => tab.id).join('-')}
                    className={group.dock ? 'ds-app-shell__rail-dock' : 'ds-app-shell__rail-group'}
                  >
                    {group.label ? (
                      <div className="ds-app-shell__rail-group-label">{group.label}</div>
                    ) : null}
                    <TabsList unstyled className="ds-app-shell__rail-list">
                      {group.tabs.map((tab) => {
                        const Icon = tab.icon;
                        return (
                          <Tooltip key={tab.id} delayDuration={300}>
                            <TooltipTrigger asChild>
                              <TabsTrigger
                                unstyled
                                value={tab.id}
                                aria-label={tab.label}
                                className="ds-app-shell__rail-trigger"
                                onPointerDownCapture={() => {
                                  activeAtPressRef.current = value;
                                }}
                                onClick={() => {
                                  // Radix Tabs kích hoạt ở mousedown — tới lúc click thì state đã đổi,
                                  // nên phải so với tab active đã ghi ở pointerdown (trước kích hoạt).
                                  if (activeAtPressRef.current === tab.id) {
                                    onTabReselect?.(tab.id);
                                  }
                                  activeAtPressRef.current = null;
                                }}
                              >
                                {Icon ? <Icon size={20} aria-hidden="true" /> : null}
                                <span className="ds-app-shell__rail-label">{tab.railLabel || tab.label}</span>
                              </TabsTrigger>
                            </TooltipTrigger>
                            <TooltipContent side="right">{tab.label}</TooltipContent>
                          </Tooltip>
                        );
                      })}
                    </TabsList>
                  </div>
                );
              })}
            </nav>
          </aside>
        ) : null}

        <div className="ds-app-shell__main">
          <header className="ds-app-shell__topbar">
            {isCompactLayout ? (
              <button
                type="button"
                ref={menuButtonRef}
                className="ds-app-shell__menu-button"
                aria-label={t('shell.nav.openMenu')}
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
              >
                <Menu size={20} aria-hidden="true" />
              </button>
            ) : null}
            <h1 className="ds-app-shell__topbar-title">{currentTabLabel}</h1>
            <div className="ds-app-shell__topbar-end">
              {typeof onOpenCommandCenter === 'function' ? (
                <button
                  type="button"
                  onClick={onOpenCommandCenter}
                  className="ds-app-shell__command-search"
                  aria-label={t('shell.hero.commandCenterAriaLabel')}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  <span className="ds-app-shell__command-search-label">{t('command.triggerPlaceholder')}</span>
                  <kbd className="ds-app-shell__command-search-kbd">Ctrl K</kbd>
                </button>
              ) : null}
              {topBarEnd}
              {!accountAuth ? (
                <span className="ds-app-shell__guest-note">{t('app.guestNotice')}</span>
              ) : null}
              <AccountMenu
                auth={accountAuth}
                onLogin={onLogin || (() => {})}
                onLogout={onLogout || (() => {})}
                onChangePassword={onChangePassword || (() => {})}
              />
            </div>
          </header>

          <div className="ds-app-shell__content">
            <RuntimeErrorBoundary
              level="panel"
              resetKeys={[value]}
            >
              <RestoredFiltersNotice onCleared={() => setContentKey((key) => key + 1)} />
              <ShellPageTitleContext.Provider value>
                {/* "Bỏ lọc" đổi key để trang dựng lại và đọc URL mới (kể cả trang chỉ đọc URL lúc mount). */}
                <React.Fragment key={contentKey}>{children}</React.Fragment>
              </ShellPageTitleContext.Provider>
            </RuntimeErrorBoundary>
          </div>
        </div>
      </div>

      {isCompactLayout ? (
        <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
          <DialogContent className="ds-app-shell__drawer" aria-label={t('shell.nav.ariaLabel')}>
            <DialogTitle className="ds-app-shell__drawer-title">
              <img
                className="ds-app-shell__brand-logo ds-app-shell__brand-logo--drawer"
                src="/brand/golden-logistics-logo.png"
                alt="Golden Logistics"
                width="72"
                height="72"
              />
            </DialogTitle>
            <nav className="ds-app-shell__drawer-nav" aria-label={t('shell.nav.ariaLabel')}>
              {railSections.map((group) => (
                <div
                  key={group.label || group.tabs.map((tab) => tab.id).join('-')}
                  className={group.dock ? 'ds-app-shell__rail-dock' : 'ds-app-shell__rail-group'}
                >
                  {group.label ? (
                    <div className="ds-app-shell__rail-group-label">{group.label}</div>
                  ) : null}
                  <TabsList unstyled className="ds-app-shell__drawer-list">
                    {group.tabs.map((tab) => {
                      const Icon = tab.icon;
                      return (
                        <TabsTrigger
                          key={tab.id}
                          unstyled
                          value={tab.id}
                          className="ds-app-shell__drawer-trigger"
                          onClick={() => setDrawerOpen(false)}
                        >
                          {Icon ? <Icon size={20} aria-hidden="true" /> : null}
                          <span className="ds-app-shell__drawer-label">{tab.label}</span>
                        </TabsTrigger>
                      );
                    })}
                  </TabsList>
                </div>
              ))}
            </nav>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Persistent, non-blocking background operation indicator (Req 4.5) */}
      <BackgroundStatusIndicator />
    </Tabs>
  );
}
