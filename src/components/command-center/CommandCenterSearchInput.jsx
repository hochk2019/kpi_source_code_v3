import React from 'react';

import { SearchField } from '@/components/designSystem/shellPrimitives.tsx';
import { t } from '@/lib/i18n.js';

// admin-area-upgrade E3 (copy 10.7): placeholder moi noi ro du lieu tim duoc.
export default function CommandCenterSearchInput({
  inputRef,
  query,
  onChange,
  onKeyDown,
}) {
  return (
    <SearchField
      ref={inputRef}
      label={t('command.inputAria')}
      hideLabel
      value={query}
      onChange={onChange}
      onKeyDown={onKeyDown}
      placeholder={t('command.inputPlaceholder')}
      className="flex-1"
      controlClassName="min-h-0 border-0 bg-transparent px-0"
      trailingContent={
        <span className="hidden text-xs text-[color:var(--ds-text-muted-soft)] sm:inline-flex sm:items-center sm:gap-1">
          <kbd className="rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[color:var(--ds-text-secondary)]">
            Ctrl
          </kbd>
          +
          <kbd className="rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[color:var(--ds-text-secondary)]">
            K
          </kbd>
        </span>
      }
    />
  );
}
