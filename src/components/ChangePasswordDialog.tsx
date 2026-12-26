import React, { useCallback, useState } from 'react';

import { useFocusTrap } from '@/hooks/useFocusTrap';

import {
  changeOwnPassword,
  getNewPasswordMinLengthMessage,
  MIN_PASSWORD_LENGTH,
} from '@/auth/localAuth.js';
import { t } from '@/lib/i18n.js';
import { toast } from '@/shared/toast';
import type { AuthAccountView } from '@/types';

interface ChangePasswordDialogProps {
  currentUser?: AuthAccountView | null;
  onClose?: (changed: boolean) => void;
  forced?: boolean;
  onLogout?: () => void;
}

// admin-area-upgrade E1 (design 10.8, 4.4): forced mode khi mustChangePassword — khong nut Huy,
// Escape/click ngoai khong dong, nut phu 'Dang xuat'; success toast 'Da doi mat khau.';
// hai loi client: mismatch va trung mat khau hien tai; autocomplete chuan.
export default function ChangePasswordDialog({
  currentUser,
  onClose,
  forced = false,
  onLogout,
}: ChangePasswordDialogProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleEscape = useCallback(() => {
    if (!forced) onClose?.(false);
  }, [forced, onClose]);

  const dialogRef = useFocusTrap<HTMLDivElement>({
    active: true,
    onEscape: forced ? undefined : handleEscape,
  });

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!currentUser?.username) {
      setError(t('changePassword.invalidSession'));
      return;
    }

    if (!newPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(getNewPasswordMinLengthMessage());
      return;
    }

    if (newPassword === currentPassword) {
      setError(t('changePassword.sameAsCurrent'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(t('changePassword.passwordMismatch'));
      return;
    }

    try {
      setLoading(true);
      await changeOwnPassword(currentUser.username, currentPassword, newPassword);
      toast.success(t('changePassword.success'), { prefix: false });
      onClose?.(true);
    } catch (err) {
      setError((err as Error)?.message || t('changePassword.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleBackdropClick = (event: React.MouseEvent) => {
    if (forced) return;
    if (event.target === event.currentTarget) {
      onClose?.(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        className="w-full max-w-md rounded-lg bg-ds-surface-card p-6 shadow-ds-strong"
      >
        <h2 id="change-password-title" className="text-lg font-semibold text-ds-text-primary">
          {forced ? t('changePassword.forcedTitle') : t('changePassword.title')}
        </h2>
        {forced && (
          <p className="mt-2 text-sm text-ds-text-muted">{t('changePassword.forcedBody')}</p>
        )}
        <form className="mt-4 space-y-3" onSubmit={handleSubmit} noValidate>
          <div className="space-y-1">
            <label
              htmlFor="change-password-current"
              className="text-sm font-medium text-ds-text-primary"
            >
              {t('changePassword.currentPassword')}
            </label>
            <input
              id="change-password-current"
              name="current-password"
              autoComplete="current-password"
              type="password"
              className="w-full rounded border border-ds-border-subtle bg-ds-surface-base px-3 py-2 text-sm text-ds-text-primary"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="change-password-new"
              className="text-sm font-medium text-ds-text-primary"
            >
              {t('changePassword.newPassword')}
            </label>
            <input
              id="change-password-new"
              name="new-password"
              autoComplete="new-password"
              type="password"
              className="w-full rounded border border-ds-border-subtle bg-ds-surface-base px-3 py-2 text-sm text-ds-text-primary"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={MIN_PASSWORD_LENGTH}
              aria-describedby="change-password-new-hint"
            />
            <p id="change-password-new-hint" className="text-xs text-ds-text-muted">
              {t('changePassword.newPasswordHint')}
            </p>
          </div>
          <div className="space-y-1">
            <label
              htmlFor="change-password-confirm"
              className="text-sm font-medium text-ds-text-primary"
            >
              {t('changePassword.confirmPassword')}
            </label>
            <input
              id="change-password-confirm"
              name="confirm-password"
              autoComplete="new-password"
              type="password"
              className="w-full rounded border border-ds-border-subtle bg-ds-surface-base px-3 py-2 text-sm text-ds-text-primary"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
          {error && (
            <div role="alert" className="text-sm text-ds-destructive">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            {forced ? (
              <button
                type="button"
                onClick={() => onLogout?.()}
                className="rounded border border-ds-border-subtle px-4 py-2 text-sm text-ds-text-primary hover:bg-ds-surface-muted"
                disabled={loading}
                data-tooltip="Đăng xuất khỏi tài khoản này"
              >
                {t('changePassword.logout')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onClose?.(false)}
                className="rounded border border-ds-border-subtle px-4 py-2 text-sm text-ds-text-primary hover:bg-ds-surface-muted"
                disabled={loading}
                data-tooltip="Đóng hộp thoại mà không thay đổi mật khẩu"
              >
                {t('changePassword.cancel')}
              </button>
            )}
            <button
              type="submit"
              className="rounded bg-ds-success px-4 py-2 text-sm font-semibold text-ds-text-inverse hover:bg-ds-success/90 disabled:opacity-50"
              disabled={loading}
              data-tooltip="Lưu mật khẩu mới cho tài khoản của bạn"
            >
              {loading ? t('changePassword.updating') : t('changePassword.update')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
