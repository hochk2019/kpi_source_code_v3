import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Toaster } from 'sonner';

const KPICalculator = React.lazy(() => import('./components/KPICalculator'));

const Login = React.lazy(() => import('./components/Login.tsx'));

const ChangePasswordDialog = React.lazy(() => import('./components/ChangePasswordDialog.tsx'));

import { getAuth, getViewerAuth, loadSession, logout, getShellState, subscribeShellState } from './auth/localAuth.js';
import ViewAsBanner from './components/appShell/ViewAsBanner.jsx';
import MachineBlockedScreen from './components/appShell/MachineBlockedScreen.jsx';

import './App.css';

import {
  APP_SHELL_FALLBACK_TAB,
  parseAppShellLocation,
  resolveHydratedDeepLink,
  planTabReselect,
  pickRememberedParams,
  planTabShellWrite,
  type ShellNavigationType,
} from './lib/appShellNavigation';

// "Nhớ trạng thái trang" (Lan chọn 2026-12-07, thay bộ nhớ luôn-bật ngày 2026-12-05): tùy chọn
// theo trình duyệt, mặc định bật. Tắt thì chuyển trang/F5 về mặc định; bật thì nhớ tab con +
// lọc nhanh của từng trang + kỳ trang Tờ khai, kèm dải cảnh báo đang lọc (src/lib/pageStateMemory.js).
import {
  clearLegacySessionMemory,
  readNavigationType,
  readRememberPageState,
  readTabStateMemory as readTabParamMemory,
  setRestoredFilters,
  writeTabStateMemory as writeTabParamMemory,
} from './lib/pageStateMemory.js';

import useTooltipTitles from './hooks/useTooltipTitles.js';

import ThemeToggle from './components/ThemeToggle';

import NotificationCenter from './components/NotificationCenter';
import { AssistantWidget } from '@/components/ai-assistant/AssistantWidget.jsx';
import { AssistantAccess } from '@/components/ai-assistant/AskAbout.jsx';
import { canShowNotifications } from './lib/notificationAccess.js';

import CommandCenter from './components/CommandCenter';

import { subscribeCommand } from './lib/commandBus.js';
import { t } from './lib/i18n.js';
import { clearStorageCache, loadSharedBootstrap } from './lib/storageClient.js';
import type { AuthAccountView, AccountPermissions } from './types/index.js';

// ─── Types ─────────────────────────────────────────────────────────────────

interface NavigationIntent {
  tab: string;
  focus: string | null;
  nonce: number;
}



export default function App() {

  const [auth, setAuth] = useState<AuthAccountView | null>(null);

  const [showLogin, setShowLogin] = useState(false);

  const [showChangePassword, setShowChangePassword] = useState(false);

  // admin-area-upgrade D1 (design 2.3): true khi request phien luc khoi dong da xong (co hay khong
  // co phien). Truoc do shell giu nguyen tab duoc yeu cau tren URL thay vi ha ve tab du phong.
  const [authResolved, setAuthResolved] = useState(false);

  // admin-area-upgrade D4 (design 7.6): shell state muc ung dung — machineBlocked thay toan bo
  // shell bang man hinh bi chan; sessionVersion tang khi phien duoc tai lai sau 403 view_as_read_only.
  const [shellState, setShellState] = useState(() => getShellState());

  // cng-agoy: URL lúc khởi động (trước khi bị viết lại vì phiên chưa tải) để khôi phục tab cần quyền.
  const bootDeepLinkRef = useRef<{ search: string; tab: string } | null>(null);

  const [activeTab, setActiveTab] = useState(() => {
    const initialUser =
      getAuth() ||
      getViewerAuth() || {
        username: 'guest',
        role: 'viewer',
        permissions: {
          importUpload: false,
          importEdit: false,
          syncManage: false,
          alertsManage: false,
          mstEdit: false,
          teamsEdit: false,
          rulesEdit: false,
          adjustSubmit: false,
          adjustApprove: false,
          adjustOverridePoints: false,
          reportsExport: false,
          reportsSchedule: false,
          dataHealthView: false,
          auditView: false,
          dataOverride: false,
          dataHealthManage: false,
          accountManage: false,
        } satisfies AccountPermissions,
      };

    if (typeof window === 'undefined') {
      return APP_SHELL_FALLBACK_TAB;
    }

    const initialTab = parseAppShellLocation(window.location.search, initialUser, APP_SHELL_FALLBACK_TAB, {
      authResolved: false,
    }).tab;
    bootDeepLinkRef.current = { search: window.location.search, tab: initialTab };
    // Lần tải đầu: áp "Nhớ trạng thái trang" TRƯỚC khi các trang con đọc URL trong lần render đầu
    // (F5 khi tắt → về mặc định; bật → khôi phục tab con + lọc nhanh đã nhớ).
    clearLegacySessionMemory();
    const remember = readRememberPageState();
    const initialPlan = planTabShellWrite({
      currentSearch: window.location.search,
      activeTab: initialTab,
      previousTab: null,
      memory: readTabParamMemory(),
      remember,
      navigationType: readNavigationType() as ShellNavigationType,
      currentUser: initialUser as AuthAccountView,
      fallbackTab: APP_SHELL_FALLBACK_TAB,
      authResolved: false,
    });
    writeTabParamMemory(initialPlan.memory);
    setRestoredFilters(initialPlan.restoredFilters ? { tab: initialTab, filters: initialPlan.restoredFilters } : null);
    if (initialPlan.nextSearch !== window.location.search) {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + initialPlan.nextSearch + (window.location.hash || ''),
      );
    }
    return initialTab;
  });
  const [navigationIntent, setNavigationIntent] = useState<NavigationIntent | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const effectiveAuthRef = useRef<AuthAccountView | null | undefined>(null);
  const lastShellTabRef = useRef<string | null>(null);



  useTooltipTitles(rootRef, [auth, showLogin, showChangePassword]);



  useEffect(() => {

    setAuth(getAuth());

    loadSession()

      .then((session) => {

        if (!session) {
          bootDeepLinkRef.current = null;
        }
        setAuth(session);
        setAuthResolved(true);

      })

      .catch(() => {

        bootDeepLinkRef.current = null;
        setAuth(null);
        setAuthResolved(true);

      });

  }, []);



  // admin-area-upgrade D4 (design 7.6): nghe shell state — phien duoc tai lai tu co che
  // view_as_read_only thi dong bo lai auth vao state (banner xem thu bien mat khi het xem thu).
  useEffect(() => {

    let lastSessionVersion = shellState.sessionVersion;

    const unsubscribe = subscribeShellState((next) => {

      setShellState(next);

      if (next.sessionVersion !== lastSessionVersion) {

        lastSessionVersion = next.sessionVersion;
        setAuth(getAuth());

      }

    });

    return () => {

      unsubscribe();

    };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);



  // Nạp lại snapshot dùng chung từ máy chủ mỗi khi phiên đăng nhập đổi; đăng xuất thì xóa cache

  // để dữ liệu của tài khoản trước không lọt sang phiên sau.

  useEffect(() => {

    if (!auth?.username) {

      clearStorageCache();

      return;

    }

    void loadSharedBootstrap();

  }, [auth?.username]);



  const effectiveAuth = useMemo(() => auth || (getViewerAuth() as AuthAccountView), [auth]);

  useEffect(() => {
    effectiveAuthRef.current = effectiveAuth;
  }, [effectiveAuth]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const nextTab = parseAppShellLocation(
      window.location.search,
      effectiveAuth,
      APP_SHELL_FALLBACK_TAB,
      { authResolved },
    ).tab;

    setActiveTab((currentTab) => (currentTab === nextTab ? currentTab : nextTab));
  }, [authResolved, effectiveAuth]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const applyLocationState = () => {
      const nextTab = parseAppShellLocation(
        window.location.search,
        effectiveAuthRef.current,
        APP_SHELL_FALLBACK_TAB,
      ).tab;
      setActiveTab((currentTab) => (currentTab === nextTab ? currentTab : nextTab));
    };

    window.addEventListener('popstate', applyLocationState);
    return () => window.removeEventListener('popstate', applyLocationState);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const plan = planTabShellWrite({
      currentSearch: window.location.search,
      activeTab,
      previousTab: lastShellTabRef.current,
      memory: readTabParamMemory(),
      remember: readRememberPageState(),
      currentUser: effectiveAuth,
      fallbackTab: APP_SHELL_FALLBACK_TAB,
      authResolved,
    });
    const switchedTab = lastShellTabRef.current !== null && lastShellTabRef.current !== activeTab;
    lastShellTabRef.current = activeTab;
    writeTabParamMemory(plan.memory);
    // Lần chạy đầu (lastShellTabRef null) chỉ xác nhận URL lần tải đầu — cảnh báo đã đặt ở trên.
    if (switchedTab) {
      setRestoredFilters(plan.restoredFilters ? { tab: activeTab, filters: plan.restoredFilters } : null);
    }

    if (plan.nextSearch === window.location.search) {
      return;
    }

    const nextUrl = `${window.location.pathname}${plan.nextSearch}${window.location.hash || ''}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  }, [activeTab, authResolved, effectiveAuth]);

  // Chạy SAU effect ghi URL ở trên: nếu chạy trước, effect đó (cùng lượt đổi phiên) sẽ viết đè URL vừa khôi phục.
  useEffect(() => {
    const boot = bootDeepLinkRef.current;
    if (!boot || !auth?.username || typeof window === 'undefined') {
      return;
    }
    bootDeepLinkRef.current = null;
    const restored = resolveHydratedDeepLink({
      bootSearch: boot.search,
      bootTab: boot.tab,
      currentTab: lastShellTabRef.current ?? boot.tab,
      currentUser: auth,
      fallbackTab: APP_SHELL_FALLBACK_TAB,
    });
    if (!restored) {
      return;
    }
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + restored.search + (window.location.hash || ''),
    );
    setActiveTab(restored.tab);
  }, [auth]);

  // Các trang tự ghi bộ lọc bằng history.replaceState (shell không thấy) — khi đang bật "Nhớ trạng
  // thái trang", cất tab con + lọc nhanh lúc rời trang (F5, đóng tab, đóng trình duyệt).
  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    const saveOnLeave = () => {
      if (!readRememberPageState()) {
        return;
      }
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab) {
        writeTabParamMemory({ ...readTabParamMemory(), [tab]: pickRememberedParams(window.location.search, tab) });
      }
    };
    window.addEventListener('pagehide', saveOnLeave);
    return () => window.removeEventListener('pagehide', saveOnLeave);
  }, []);






  const handleLogout = useCallback(() => {

    logout().finally(() => {

      setAuth(getAuth());

    });

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.username]);

  // Click lại đúng mục sidebar của tab đang mở = "về trang gốc" (Lan 2026-12-05): xóa bộ nhớ
  // tham số của tab đó và cắt mọi tham số nội dung khỏi URL, chỉ giữ tab/section. Click mục
  // khác vẫn điều hướng bình thường (khôi phục trạng thái đã nhớ của tab đích).
  const handleSidebarTabChange = useCallback((target: string) => {
    if (target !== activeTab) {
      setActiveTab(target);
      return;
    }
    if (typeof window === 'undefined') {
      return;
    }
    const plan = planTabReselect({
      currentSearch: window.location.search,
      tab: target,
      memory: readTabParamMemory(),
    });
    writeTabParamMemory(plan.memory);
    if (plan.nextSearch !== window.location.search) {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${plan.nextSearch}${window.location.hash || ''}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  }, [activeTab]);

  const handleSkipToContent = useCallback((event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (typeof document === 'undefined') {
      return;
    }
    const target = document.getElementById('app-main-content');
    if (!target) {
      return;
    }
    target.focus();
    target.scrollIntoView?.({ block: 'start' });
  }, []);



  useEffect(() => {

    const unsubscribe = subscribeCommand((id, payload) => {

      if (id === 'navigate:tab') {

        const target = typeof payload?.tab === 'string' ? payload.tab : null;

        if (target) {

          setActiveTab(target);
          setNavigationIntent({
            tab: target,
            focus: typeof payload?.focus === 'string' ? payload.focus : null,
            nonce: Date.now(),
          });

          if (rootRef.current) {

            rootRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });

          }

        }

      } else if (id === 'open:login') {

        setShowLogin(true);

      } else if (id === 'open:change-password') {

        setShowChangePassword(true);

      } else if (id === 'open:logout') {

        handleLogout();

      }

    });

    return () => unsubscribe();

  }, [handleLogout]);



  const handlePasswordDialogClose = (changed: boolean) => {

    setShowChangePassword(false);

    if (changed) {

      setAuth(getAuth());

    }

  };



  // admin-area-upgrade D4 (design 7.6): may bi chan thi man hinh bi chan THAY toan bo shell —
  // khong render khung trang, menu hay noi dung nao khac.
  if (shellState.machineBlocked) {

    return <MachineBlockedScreen />;

  }



  return (

    <div ref={rootRef} className="min-h-screen bg-ds-surface-base text-ds-text-primary transition-colors duration-300">
      <a
        href="#app-main-content"
        onClick={handleSkipToContent}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-md focus:bg-ds-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ds-text-inverse focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ds-accent-ring"
      >
        {t('app.skipToContent')}
      </a>



      {auth?.viewAs ? (

        <ViewAsBanner viewAs={auth.viewAs} onExited={() => setAuth(getAuth())} />

      ) : null}



      <CommandCenter
        currentUser={effectiveAuth}
        onRequestLogin={() => setShowLogin(true)}
        onRequestLogout={handleLogout}
        onRequestChangePassword={() => setShowChangePassword(true)}
        hideTrigger
      />

      <main id="app-main-content" tabIndex={-1}>

        <Suspense fallback={<div className="text-sm text-[color:var(--ds-text-muted)]">{t('app.loadingDashboard')}</div>}>

          <AssistantAccess account={auth}>
          <KPICalculator
            authResolved={authResolved}
            auth={effectiveAuth}
            accountAuth={auth}
            topBarEnd={(
              <>
                {canShowNotifications(auth) ? <NotificationCenter /> : null}
                {!auth?.viewAs && <AssistantWidget key={auth?.username} userKey={auth?.username ?? ''} />}
                <ThemeToggle />
              </>
            )}
            onLoginRequest={() => setShowLogin(true)}
            onLogoutRequest={handleLogout}
            onChangePasswordRequest={() => setShowChangePassword(true)}
            activeTab={activeTab}
            onTabChange={handleSidebarTabChange}
            navigationIntent={navigationIntent}
          />
          </AssistantAccess>

        </Suspense>

      </main>



      <Suspense fallback={null}>

        {showLogin && (

          <Login

            variant="modal"

            onLoggedIn={(user) => {

              setAuth(user);

              setShowLogin(false);

            }}

            onCancel={() => setShowLogin(false)}

          />

        )}

      </Suspense>



      <Suspense fallback={null}>

        {(showChangePassword || auth?.mustChangePassword === true) && auth && (

          <ChangePasswordDialog
            currentUser={auth}
            forced={auth?.mustChangePassword === true}
            onClose={handlePasswordDialogClose}
            onLogout={handleLogout}
          />

        )}

      </Suspense>



      <Toaster position="top-right" richColors />

    </div>

  );

}

