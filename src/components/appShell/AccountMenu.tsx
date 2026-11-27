import React from 'react';
import { ChevronDown, LogIn, LogOut, KeyRound } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.tsx';
import { t } from '@/lib/i18n.js';
import type { AuthAccountView } from '@/types/index.js';

interface AccountMenuProps {
  auth: AuthAccountView | null | undefined;
  onLogin: () => void;
  onLogout: () => void;
  onChangePassword: () => void;
}

export default function AccountMenu({ auth, onLogin, onLogout, onChangePassword }: AccountMenuProps) {
  if (!auth) {
    return (
      <button
        type="button"
        onClick={onLogin}
        className="ds-account-menu__login"
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        {t('app.login')}
      </button>
    );
  }

  const displayName = auth.name || auth.username;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        type="button"
        className="ds-account-menu__trigger"
        aria-label={displayName}
      >
        <span className="ds-account-menu__name">{displayName}</span>
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="ds-account-menu__content">
        <DropdownMenuLabel className="ds-account-menu__header">
          <span className="ds-account-menu__header-name">{displayName}</span>
          <span className="ds-account-menu__header-role">{auth.role}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onChangePassword}>
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          {t('app.changePassword')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onLogout}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {t('app.logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
