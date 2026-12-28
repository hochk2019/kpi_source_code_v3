import React, { useEffect, useMemo, useRef, useState } from 'react';

import clsx from 'clsx';

import { t } from '@/lib/i18n.js';

import { subscribeCommand } from '@/lib/commandBus.js';

import { usePointSlipInbox } from '@/components/point-slips/usePointSlipInbox.js';
import { useSyncInbox } from '@/components/declarations/useSyncInbox.js';
import { useOperatorSignalCount } from '@/components/mst-periods/useOperatorSignalCount.js';
import { SIGNALS_HREF } from '@/components/mst-periods/operatorSignalsApi.js';
import { SYNC_BELL } from '@/components/declarations/declarationsCopy.js';
import { getAuth } from '@/auth/localAuth.js';
import { useUnknownTypeCodes } from '@/lib/useUnknownTypeCodes.js';
import { formatUnknownTypeCodesLine, UNKNOWN_TYPE_CODES_BELL } from '@/lib/unknownTypeCodes.js';
import { rulesHref } from '@/components/reporting/shared/reportLinks.js';
import { useAdminInbox } from '@/components/admin/useAdminInbox.js';
import { operationsWarnings, useOperationsInbox } from '@/components/ai-assistant/useOperationsInbox';
import { resolveAdminViews } from '@/components/admin/adminAccess.js';

import { BELL, fillCopy } from '@/components/point-slips/pointSlipsCopy.js';

import { formatPoints } from '@/components/point-slips/model/slipView.js';

// admin-area-upgrade E2 (design 11.1 + copy 10.7): chuong chi con 4 hop thu —
// quan tri (useAdminInbox), phieu diem, dong bo, ma loai hinh chua phan loai.
// Khong con lich su/live events/stream; count = tong 4 hop thu. Component mount
// mot lan trong shell (topBarEnd), khong remount khi doi tab.

interface NotificationCenterProps {
  className?: string;
}

interface AdminInboxItem {
  id?: string;
  level?: 'incident' | 'todo';
  text?: string;
  action?: { label?: string; href?: string; requires?: string[] } | null;
}

const linkClass = 'font-medium text-ds-accent hover:underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring';

export default function NotificationCenter({ className }: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const pointSlipInbox = usePointSlipInbox();
  const syncInbox = useSyncInbox();
  // spec unknown-type-codes R4.4: chỉ quản trị viên (quyền sửa quy tắc hoặc quản lý tài khoản —
  // khớp endpoint B2) mới bật hook; nhân viên và khách không gọi, không thấy block.
  const account = getAuth();
  const authPermissions = account?.permissions as { rulesEdit?: boolean; accountManage?: boolean; mstEdit?: boolean } | undefined;
  const reviewCount = useOperatorSignalCount(authPermissions?.mstEdit || authPermissions?.accountManage ? account?.username : undefined);
  const canManageRules = Boolean(authPermissions?.rulesEdit || authPermissions?.accountManage);
  const unknownTypeCodes = useUnknownTypeCodes({ enabled: canManageRules });
  const adminInbox = useAdminInbox();
  const operationsKey = account?.role === 'admin' && !account.viewAs && account.permissions?.aiUse
    ? JSON.stringify([account.username, account.permissions]) : '';
  const operations = useOperationsInbox(operationsKey);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!panelRef.current) return;
      if (panelRef.current.contains(event.target as Node)) {
        return;
      }
      setOpen(false);
    };
    // kpi-ui-craft 8: khung noi dong bang Escape va tra focus ve nut chuong.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleKeyDown);
      };
    }
    return undefined;
  }, [open]);

  useEffect(() => {
    const unsubscribe = subscribeCommand((id) => {
      if (id === 'open:notifications') {
        setOpen(true);
      }
    });
    return () => unsubscribe();
  }, []);

  // design 11.1: moi lan mo chuong la mot lan refetch inbox quan tri.
  const adminRefetch = adminInbox.refetch;
  const refreshOperations = operations.refetch;
  useEffect(() => {
    if (open) {
      adminRefetch();
      void refreshOperations();
    }
  }, [open, adminRefetch, refreshOperations]);

  const pointSlipCount = Number(pointSlipInbox?.count) || 0;
  const syncCount = Number(syncInbox?.count) || 0;
  // Một mục chuông duy nhất khi còn ít nhất một mã chưa phân loại (design mục 4 bullet bell):
  // đóng góp đúng 1 vào badge, bất kể bao nhiêu mã hay bao nhiêu tờ.
  const unknownItems = Array.isArray(unknownTypeCodes?.items) ? unknownTypeCodes.items : [];
  const unknownLine = formatUnknownTypeCodesLine(unknownItems);
  const unknownCount = unknownLine ? 1 : 0;
  const rawAdmin: AdminInboxItem[] = Array.isArray(adminInbox?.items) ? adminInbox.items : [];
  const syncAlert = syncInbox.items?.some((item: {kind?: string}) => item.kind === 'sync_failed');
  const backupCurrent = operations.items.some(item => item.id === 'backup' && item.level !== 'unknown');
  const adminItems = rawAdmin.filter(item => {
    // Người quản lý đồng bộ dùng hộp thư có Đã xem, không nhắc lại qua Quản trị.
    if (item.id === 'sync-failing' && (account?.permissions?.syncManage || syncAlert)) return false;
    return !(item.id === 'backup-stale' && backupCurrent);
  });
  const adminCount = Math.max(0, (Number(adminInbox?.count) || 0) - (rawAdmin.length - adminItems.length));
  const warnings = operationsWarnings(operations.items, new Set(adminItems.map(item => item.id || '')));
  const badgeCount = pointSlipCount + syncCount + unknownCount + adminCount + reviewCount + warnings.length;

  // Mỗi phiếu chờ duyệt (người duyệt) hoặc phiếu của mình bị từ chối (người tạo) một dòng,
  // câu copy 6.8; link "Mở phiếu" là <a> thường — shell resolve tab từ URL khi điều hướng.
  const pointSlipLines = useMemo(() => {
    const pendingLines = (Array.isArray(pointSlipInbox?.pending) ? pointSlipInbox.pending : []).map((slip) => ({
      key: `pending-${slip?.id ?? ''}`,
      text: fillCopy(BELL.waiting, {
        creator: slip?.createdBy ?? '',
        fullLabel: slip?.fullLabel ?? '',
        name: slip?.staffName ?? '',
        points: formatPoints(slip?.totalPoints),
      }),
      href: `?tab=adjustments&month=${encodeURIComponent(slip?.month ?? '')}&slip=${encodeURIComponent(slip?.id ?? '')}`,
    }));
    const rejectedLines = (Array.isArray(pointSlipInbox?.rejected) ? pointSlipInbox.rejected : []).map((slip) => ({
      key: `rejected-${slip?.id ?? ''}`,
      text: fillCopy(BELL.rejected, {
        fullLabel: slip?.fullLabel ?? '',
        reason: slip?.reason ?? '',
      }),
      href: `?tab=adjustments&month=${encodeURIComponent(slip?.month ?? '')}&slip=${encodeURIComponent(slip?.id ?? '')}`,
    }));
    return [...pendingLines, ...rejectedLines];
  }, [pointSlipInbox]);

  // copy 10.7: footer la link mo muc Tinh trang he thong khi user mo duoc status,
  // nguoc lai la dong ghi chu pham vi quyen.
  const mayOpenStatus = resolveAdminViews(getAuth()?.permissions as Record<string, unknown> | undefined).includes('status');

  return (
    <div className={clsx('relative', className)} ref={panelRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={clsx(
          'relative flex h-9 w-9 items-center justify-center rounded-full border border-ds-border-strong text-ds-text-secondary transition hover:bg-ds-surface-muted'
        )}
        aria-label={t('notification.ariaLabel', { count: badgeCount })}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
          <path
            d="M12 3c-3.314 0-6 2.686-6 6v3.086l-.707.707A1 1 0 0 0 6 14h12a1 1 0 0 0 .707-1.707L18 12.086V9c0-3.314-2.686-6-6-6z"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M9 18a3 3 0 0 0 6 0" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {badgeCount > 0 && (
          <span
            data-testid="bell-badge"
            className="absolute -top-1 -right-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-ds-destructive px-1 text-xs font-semibold text-ds-text-inverse"
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 max-w-[90vw] rounded border border-ds-border-subtle bg-ds-surface-overlay text-sm shadow-xl">
          <div className="border-b border-ds-border-subtle px-3 py-2 text-sm font-semibold text-ds-text-primary">
            <span>{t('notification.title')}</span>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {adminCount > 0 ? (
              <div className="border-b border-ds-border-subtle px-3 py-2" data-testid="admin-inbox-bell-block">
                <ul className="flex flex-col gap-1.5">
                  {adminItems.map((item, index) => (
                    <li key={item?.id ?? `admin-${index}`} className="text-xs leading-relaxed text-ds-text-secondary">
                      <span>{item?.text ?? ''}</span>{' '}
                      {item?.action?.label && item?.action?.href ? (
                        <a href={item.action.href} className={linkClass}>
                          {item.action.label}
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {warnings.length > 0 && (
              <div className="border-b border-ds-border-subtle px-3 py-2">
                <h3 className="text-sm font-semibold text-ds-text-primary">Vận hành cần xem</h3>
                <ul className="mt-1.5 grid gap-2 text-xs leading-relaxed text-ds-text-secondary">
                  {warnings.map(item => (
                    <li key={item.id}>
                      <strong className={item.level === 'error' ? 'text-ds-destructive-text' : 'text-ds-warning-text'}>
                        {item.title}
                      </strong>
                      <p>{item.detail}</p>
                      <a className={linkClass} href={item.href}>{item.action}</a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {operations.unavailable && (
              <p className="px-3 py-2 text-xs text-ds-text-secondary">Chưa đọc đủ dữ liệu vận hành. Mở lại chuông để thử lại.</p>
            )}
            {reviewCount > 0 ? (
              <p className="border-b border-ds-border-subtle px-3 py-2 text-xs text-ds-text-secondary">
                {reviewCount} dấu hiệu thay đổi người làm.{' '}
                <a href={SIGNALS_HREF} className={linkClass}>Cần xem phân công</a>
              </p>
            ) : null}

            {pointSlipCount > 0 ? (
              <div className="border-b border-ds-border-subtle px-3 py-2" data-testid="point-slips-bell-block">
                <h3 className="text-sm font-semibold text-ds-text-primary">{BELL.blockTitle}</h3>
                <ul className="mt-1.5 flex flex-col gap-1.5">
                  {pointSlipLines.slice(0, 5).map((line) => (
                    <li key={line.key} className="text-xs leading-relaxed text-ds-text-secondary">
                      <span>{line.text}</span>{' '}
                      <a href={line.href} className={linkClass}>
                        {BELL.openSlip}
                      </a>
                    </li>
                  ))}
                </ul>
                {pointSlipLines.length > 5 ? (
                  <a
                    href="?tab=adjustments&status=pending"
                    className={clsx(linkClass, 'mt-1.5 inline-block text-xs')}
                  >
                    {fillCopy(BELL.seeAll, { n: pointSlipCount })}
                  </a>
                ) : null}
              </div>
            ) : null}

            {syncCount > 0 ? (
              <div className="border-b border-ds-border-subtle px-3 py-2" data-testid="sync-bell-block">
                <h3 className="text-sm font-semibold text-ds-text-primary">{SYNC_BELL.blockTitle}</h3>
                <ul className="mt-1.5 flex flex-col gap-1.5">
                  {(Array.isArray(syncInbox?.items) ? syncInbox.items : []).map((item, index) => (
                    <li key={`${item?.kind ?? 'sync'}-${index}`} className="text-xs leading-relaxed text-ds-text-secondary">
                      <span>{item?.text ?? ''}</span>{' '}
                      <a
                        href={item?.kind === 'late_arrivals' ? SYNC_BELL.lateHref : SYNC_BELL.settingsHref}
                        className={linkClass}
                      >
                        {item?.kind === 'late_arrivals' ? SYNC_BELL.viewLate : SYNC_BELL.openSettings}
                      </a>{' '}
                      <button
                        type="button"
                        className={linkClass}
                        onClick={() => {
                          void syncInbox.ack(item?.kind);
                        }}
                      >
                        {SYNC_BELL.ack}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {unknownCount > 0 ? (
              <div className="border-b border-ds-border-subtle px-3 py-2" data-testid="rules-bell-block">
                <h3 className="text-sm font-semibold text-ds-text-primary">{UNKNOWN_TYPE_CODES_BELL.blockTitle}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ds-text-secondary">
                  <span>{unknownLine}</span>{' '}
                  <a href={rulesHref()} className={linkClass}>
                    {UNKNOWN_TYPE_CODES_BELL.linkLabel}
                  </a>
                </p>
              </div>
            ) : null}

            {badgeCount === 0 && !operations.unavailable ? (
              <p className="px-3 py-2 text-xs text-ds-text-secondary">{t('notification.empty')}</p>
            ) : null}
          </div>

          <div className="border-t border-ds-border-subtle px-3 py-2">
            {mayOpenStatus ? (
              <a href="?tab=admin&view=status" className={clsx(linkClass, 'text-xs')}>
                {t('notification.systemStatus')}
              </a>
            ) : (
              <p className="text-xs text-ds-text-muted">{t('notification.scopeNote')}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
