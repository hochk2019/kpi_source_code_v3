import React, { useRef, useState } from 'react';

import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card.tsx';
import { Input } from '@/components/ui/input.tsx';
import { Button } from '@/components/ui/button.tsx';
import { login } from '@/auth/localAuth.js';
import { t } from '@/lib/i18n.js';
import type { AuthAccountView } from '@/types';

interface LoginProps {
  onLoggedIn?: (user: AuthAccountView) => void;
  onCancel?: () => void;
  variant?: 'page' | 'modal';
}

// admin-area-upgrade E1 (design 10.8, 11.3): form that — <form onSubmit> de Enter submit,
// label htmlFor + name/autocomplete, nut Hien/An type=button khong submit, loi client co
// role=alert va focus o trong dau tien, cau server 401/429 hien nguyen van.
export default function Login({ onLoggedIn, onCancel, variant = 'page' }: LoginProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;

    if (!username.trim() || !password) {
      setError(t('login.errorRequired'));
      if (!username.trim()) {
        usernameRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
      return;
    }

    setLoading(true);
    setError(null);
    const response = await login(username.trim(), password);
    setLoading(false);
    if (response.ok) {
      onLoggedIn?.(response.user);
    } else {
      setError(response.error || t('login.error'));
    }
  };

  const form = (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>{t('login.title')}</CardTitle>
        <p className="text-sm text-ds-text-muted">{t('login.subtitle')}</p>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <div className="space-y-2">
            <label htmlFor="login-username" className="text-sm text-ds-text-primary">
              {t('login.username')}
            </label>
            <Input
              id="login-username"
              name="username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t('login.usernamePlaceholder')}
              autoFocus
              ref={usernameRef}
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="login-password" className="text-sm text-ds-text-primary">
              {t('login.password')}
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="login-password"
                name="password"
                autoComplete="current-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                ref={passwordRef}
                className="flex-1"
              />
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowPassword((current) => !current)}
                data-tooltip="Hiện hoặc ẩn mật khẩu đang nhập"
              >
                {showPassword ? t('login.hidePassword') : t('login.showPassword')}
              </Button>
            </div>
          </div>
          {error && (
            <div role="alert" className="text-sm text-ds-destructive">
              {error}
            </div>
          )}
          <Button
            type="submit"
            disabled={loading}
            className="w-full"
            data-tooltip="Gửi thông tin đăng nhập"
          >
            {loading ? t('login.submitting') : t('login.submit')}
          </Button>
          {variant === 'modal' && onCancel && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => onCancel?.()}
              disabled={loading}
              data-tooltip="Đóng hộp thoại và quay lại màn hình trước"
            >
              {t('login.cancel')}
            </Button>
          )}
          {variant === 'page' && onCancel && (
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => onCancel?.()}
              disabled={loading}
              data-tooltip="Vào xem ở chế độ khách, chỉ đọc"
            >
              {t('login.guestLink')}
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );

  if (variant === 'modal') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="w-full max-w-md">{form}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ds-surface-base p-4 flex items-center justify-center">
      {form}
    </div>
  );
}
