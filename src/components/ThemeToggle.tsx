import React from 'react';

import { Check, Contrast, History, MonitorSmartphone, MoonStar, Sun } from 'lucide-react';

import {

  DropdownMenu,

  DropdownMenuCheckboxItem,

  DropdownMenuContent,

  DropdownMenuItem,

  DropdownMenuLabel,

  DropdownMenuSeparator,

  DropdownMenuTrigger,

} from '@/components/ui/dropdown-menu';

import { useTheme } from '@/designSystem/useTheme.js';
import { t } from '@/lib/i18n.js';
import { readRememberPageState, setRememberPageState, subscribeRememberPageState } from '@/lib/pageStateMemory.js';
import { toast } from '@/shared/toast';
import type { ThemeMode } from '@/types/index.js';

// ─── Types ─────────────────────────────────────────────────────────────────

interface ThemeToggleProps {
  className?: string;
}

interface ThemeOption {
  value: ThemeMode | 'system';
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

export default function ThemeToggle({ className = '' }: ThemeToggleProps) {

  const { theme, setTheme } = useTheme();
  // "Nhớ trạng thái trang" (Lan 2026-12-07): tùy chọn theo trình duyệt, mặc định bật (Lan đổi 2026-12-07), đặt cạnh các
  // tùy chọn hiển thị khác vì cũng dùng được khi chưa đăng nhập.
  const [rememberPageState, setRememberPageStateView] = React.useState<boolean>(() => readRememberPageState());
  React.useEffect(() => {
    const unsubscribe = subscribeRememberPageState(setRememberPageStateView);
    return () => {
      unsubscribe();
    };
  }, []);
  const toggleRememberPageState = (next: boolean) => {
    setRememberPageState(next);
    toast.success(t(next ? 'theme.rememberPageStateOn' : 'theme.rememberPageStateOff'), { prefix: false });
  };

  const OPTIONS: ThemeOption[] = [
    { value: 'system', label: t('theme.system'), description: t('theme.systemDesc'), icon: MonitorSmartphone },
    { value: 'light', label: t('theme.light'), description: t('theme.lightDesc'), icon: Sun },
    { value: 'dark', label: t('theme.dark'), description: t('theme.darkDesc'), icon: MoonStar },
    { value: 'high-contrast', label: t('theme.highContrast'), description: t('theme.highContrastDesc'), icon: Contrast },
  ];

  const active = theme;

  const ActiveIcon =

    active === 'dark'

      ? MoonStar

      : active === 'light'

        ? Sun

        : active === 'high-contrast'

          ? Contrast

          : MonitorSmartphone;



  return (

    <DropdownMenu>

      <DropdownMenuTrigger

        className={`flex items-center gap-2 rounded-full border border-transparent bg-[color:var(--ds-surface-card)] px-3 py-1.5 text-sm font-medium text-[color:var(--ds-text-secondary)] shadow-sm transition hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ds-accent-ring)] ${className}`.trim()}

        aria-label={t('theme.ariaLabel')}

      >

        <ActiveIcon className="h-4 w-4" />

        <span className="hidden sm:inline">{active === 'dark' ? t('theme.dark') : active === 'light' ? t('theme.light') : active === 'high-contrast' ? t('theme.highContrast') : t('theme.system')}</span>

      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">

        <DropdownMenuLabel>{t('theme.chooseStyle')}</DropdownMenuLabel>

        <DropdownMenuSeparator />

        {OPTIONS.map((option) => {

          const Icon = option.icon;

          const selected = theme === option.value;

          return (

            <DropdownMenuItem

              key={option.value}

              onSelect={() => setTheme(option.value)}

              aria-current={selected ? 'true' : undefined}

              className={`flex items-start gap-3 text-sm ${selected ? 'text-[var(--ds-accent-strong)]' : ''}`}

            >

              <Icon className="mt-0.5 h-4 w-4 flex-shrink-0" />

              <span className="min-w-0 flex-1">

                <span className="block font-semibold">{option.label}</span>

                <span className="block text-xs text-[color:var(--ds-text-muted)]">{option.description}</span>

              </span>

              {selected ? <Check className="mt-0.5 h-4 w-4 flex-shrink-0" aria-label={t('theme.active')} /> : null}

            </DropdownMenuItem>

          );

        })}

        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={rememberPageState}
          onCheckedChange={(value) => toggleRememberPageState(value === true)}
          className="items-start text-sm"
        >
          <History className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          <span>
            <span className="block font-semibold">{t('theme.rememberPageState')}</span>
            <span className="block text-xs text-[var(--ds-text-muted)]">{t('theme.rememberPageStateDesc')}</span>
          </span>
        </DropdownMenuCheckboxItem>

      </DropdownMenuContent>

    </DropdownMenu>

  );

}

