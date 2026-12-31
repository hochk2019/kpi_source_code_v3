import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';

import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { AuthAccountView } from '@/types/index.js';
import { resolveAdminView, resolveAdminViews } from './adminAccess.js';
import { FRAME } from './adminCopy.js';

// admin-area-upgrade D1 (design 2, 10.1): khung trang Quan tri — muc theo quyen, ?view= tren URL,
// moi muc la mot chunk React.lazy rieng. Muc chua co (D2-D5) chi hien khung trong cho toi khi
// task cua no gan component vao VIEW_COMPONENTS.

type AdminViewProps = {
  currentUser: AuthAccountView | null | undefined;
  views: string[];
  onOpenView: (view: string, params?: Record<string, string>) => void;
};

const VIEW_COMPONENTS: Record<string, React.LazyExoticComponent<React.ComponentType<AdminViewProps>>> = {
  status: React.lazy(() => import('./status/AdminStatusView.jsx')),
  log: React.lazy(() => import('./log/AdminLogView.jsx')),
  accounts: React.lazy(() => import('./accounts/AdminAccountsView.jsx')),
  access: React.lazy(() => import('./access/AdminAccessView.jsx')),
  backup: React.lazy(() => import('./backup/AdminBackupView.jsx')),
  schedule: React.lazy(() => import('./schedule/AdminScheduleView.jsx')),
  'email-accounts': React.lazy(() => import('./email-accounts/AdminEmailAccountsView.jsx')),
  assistant: React.lazy(() => import('./assistant/AdminAssistantView.jsx')),
};

// design 2.4: tham so rieng cua tung muc — doi muc thi bo tham so cua muc cu.
const VIEW_PARAMS = ['q', 'area', 'actor', 'range', 'from', 'to', 'event', 'mode', 'role', 'status', 'account', 'create'];

function readViewParam(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('view');
}

function writeViewParam(view: string, { dropViewParams, extraParams }: { dropViewParams: boolean; extraParams?: Record<string, string> }) {
  const params = new URLSearchParams(window.location.search);
  if (dropViewParams) VIEW_PARAMS.forEach((key) => params.delete(key));
  params.set('view', view);
  if (extraParams) {
    for (const [key, value] of Object.entries(extraParams)) {
      if (value) params.set(key, value);
    }
  }
  const next = `?${params.toString()}`;
  if (next !== window.location.search) {
    window.history.replaceState(window.history.state, '', window.location.pathname + next + (window.location.hash || ''));
  }
}

export default function AdminPage({
  currentUser,
  authResolved = true,
}: {
  currentUser: AuthAccountView | null | undefined;
  authResolved?: boolean;
}) {
  const views = useMemo(() => resolveAdminViews(currentUser?.permissions), [currentUser]);
  const [requested, setRequested] = useState<string | null>(readViewParam);
  const view = authResolved ? resolveAdminView(requested, views) : null;

  // design 2.4: view la/khong duoc phep → muc dau tien duoc phep, va URL ghi lai dung muc do.
  // Phien chua tai xong (2.3) thi khong dong vao URL.
  useEffect(() => {
    if (view && view !== readViewParam()) writeViewParam(view, { dropViewParams: false });
  }, [view]);

  const openView = useCallback(
    (next: string, extraParams?: Record<string, string>) => {
      if (!views.includes(next)) return;
      writeViewParam(next, { dropViewParams: true, extraParams });
      if (next !== view) setRequested(next);
    },
    [view, views],
  );

  if (!view) {
    return authResolved ? null : (
      <p className="py-6 text-sm text-ds-text-muted" role="status">
        {FRAME.loading}
      </p>
    );
  }

  const ViewComponent = VIEW_COMPONENTS[view];
  const content = (
    <Suspense fallback={<p className="py-6 text-sm text-ds-text-muted" role="status">{FRAME.loading}</p>}>
      <ViewComponent currentUser={currentUser} views={views} onOpenView={openView} />
    </Suspense>
  );
  return (
    <div data-testid="admin-page">
      {views.length > 1 ? (
        <Tabs value={view} onValueChange={openView} className="gap-4">
        <div className="border-b border-ds-border-subtle">
          <TabsList unstyled className="flex flex-wrap gap-1" aria-label={FRAME.tabListLabel}>
            {views.map((id) => {
              const selected = id === view;
              return (
                <TabsTrigger
                  key={id}
                  value={id}
                  unstyled
                  id={`admin-tab-${id}`}
                  aria-controls={`admin-view-panel-${id}`}
                  className={cn(
                    'min-h-9 border-b-2 px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ds-accent-ring',
                    selected
                      ? 'border-ds-accent text-ds-accent'
                      : 'border-transparent text-ds-text-secondary hover:text-ds-text-primary',
                  )}
                >
                  {FRAME.tabs[id as keyof typeof FRAME.tabs]}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>
        {views.map(id => (
          <TabsContent key={id} value={id} id={`admin-view-panel-${id}`} aria-labelledby={`admin-tab-${id}`}
            data-testid={id === view ? `admin-view-${id}` : undefined} className="focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
            {id === view && content}
          </TabsContent>
        ))}
        </Tabs>
      ) : <section id="admin-view-panel" data-testid={`admin-view-${view}`}>{content}</section>}
    </div>
  );
}
