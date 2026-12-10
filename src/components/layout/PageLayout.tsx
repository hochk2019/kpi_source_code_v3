import React, { type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Breadcrumbs, type BreadcrumbsProps } from "./Breadcrumbs";
import { useShellOwnsPageTitle } from "../../../packages/ui/src/pageTitleContext";

export interface PageLayoutProps {
  /** Page title shown in the header (h1). Inside the app shell the shell top bar owns the h1, so it is not rendered. */
  title: string;
  /** Optional action buttons rendered in the header (right side) */
  actions?: ReactNode;
  /** Optional plain meta information (period, counts) shown in the sub-header row, left side */
  meta?: ReactNode;
  /** Optional sidebar content rendered beside the main content area */
  sidebar?: ReactNode;
  /** Main content area */
  children: ReactNode;
  /** Additional className for the root container */
  className?: string;
  /** Whether to show breadcrumb navigation (default: true) */
  showBreadcrumbs?: boolean;
  /** Custom route labels for breadcrumb display */
  breadcrumbLabels?: BreadcrumbsProps["routeLabels"];
  /** Override the route path used for breadcrumbs */
  breadcrumbPath?: string;
}

/**
 * Unified page layout wrapper applied across all 13 Page_Modules.
 * Provides a consistent structure: page header (title + actions), content area, optional sidebar.
 *
 * @example
 * <PageLayout title="Dashboard" actions={<Button>Export</Button>}>
 *   <MainContent />
 * </PageLayout>
 *
 * @example with sidebar
 * <PageLayout title="Reports" sidebar={<FilterPanel />}>
 *   <ReportList />
 * </PageLayout>
 */
export function PageLayout({
  title,
  actions,
  meta,
  sidebar,
  children,
  className,
  showBreadcrumbs = true,
  breadcrumbLabels,
  breadcrumbPath,
}: PageLayoutProps) {
  // Trong app shell, h1 = nhãn menu đã ở thanh trên (cng-6u2): không lặp tên trang ở đây.
  const shellOwnsTitle = useShellOwnsPageTitle();
  const hasBreadcrumbs = showBreadcrumbs && breadcrumbPath != null;

  if (shellOwnsTitle) {
    // Khung phẳng trong shell (task 1.3): không <header>, chỉ một hàng subhead khi có meta/actions.
    const hasSubhead = hasBreadcrumbs || Boolean(meta) || Boolean(actions);
    return (
      <div className={cn("page-layout flex flex-col h-full", className)}>
        {hasSubhead ? (
          <div className="page-layout__subhead flex flex-wrap items-center gap-x-3 gap-y-2 pb-3">
            {hasBreadcrumbs ? (
              <Breadcrumbs routePath={breadcrumbPath} routeLabels={breadcrumbLabels} />
            ) : null}
            {meta ? (
              <div className="page-layout__meta flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ds-text-muted min-w-0">
                {meta}
              </div>
            ) : null}
            {actions ? (
              <div className="page-layout__actions ml-auto flex flex-wrap items-center gap-2 shrink-0">
                {actions}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="page-layout__body flex flex-1 min-h-0">
          {sidebar ? (
            <aside className="page-layout__sidebar w-64 shrink-0 border-r border-ds-border-subtle overflow-y-auto pr-4">
              {sidebar}
            </aside>
          ) : null}
          <main className="page-layout__content flex-1 min-w-0 overflow-y-auto">
            {children}
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("page-layout flex flex-col h-full", className)}>
      {/* Page Header */}
      <header className="page-layout__header flex flex-col px-6 py-4 border-b border-ds-border-subtle shrink-0">
        {hasBreadcrumbs && (
          <Breadcrumbs
            routePath={breadcrumbPath}
            routeLabels={breadcrumbLabels}
            className="mb-2"
          />
        )}
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold text-ds-text-primary sm:text-xl truncate">
            {title}
          </h1>
          {actions ? (
            <div className="page-layout__actions ml-auto flex items-center gap-2 shrink-0">
              {actions}
            </div>
          ) : null}
        </div>
        {meta ? (
          <div className="page-layout__meta mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ds-text-muted min-w-0">
            {meta}
          </div>
        ) : null}
      </header>

      {/* Content Area (with optional sidebar) */}
      <div className="page-layout__body flex flex-1 min-h-0">
        {sidebar ? (
          <aside className="page-layout__sidebar w-64 shrink-0 border-r border-ds-border-subtle overflow-y-auto p-4">
            {sidebar}
          </aside>
        ) : null}
        <main className="page-layout__content flex-1 min-w-0 overflow-y-auto p-6">
          {children}
        </main>
      </div>
    </div>
  );
}

export default PageLayout;
