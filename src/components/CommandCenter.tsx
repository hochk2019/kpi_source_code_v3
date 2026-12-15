import React, { useCallback, useState } from 'react';
import { Search } from 'lucide-react';

import CommandCenterFooter from '@/components/command-center/CommandCenterFooter.jsx';
import CommandCenterResultsList from '@/components/command-center/CommandCenterResultsList.jsx';
import CommandCenterSearchInput from '@/components/command-center/CommandCenterSearchInput.jsx';
import useCommandCenterState from '@/components/command-center/useCommandCenterState.js';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useTheme } from '@/designSystem/useTheme.js';
import { t } from '@/lib/i18n.js';
import type { AuthAccountView } from '@/types/index.js';

// admin-area-upgrade E3 (design 11.2, copy 10.7): Ctrl K la cong cu tim kiem du lieu
// (to khai/doanh nghiep/nhan vien/tai khoan qua server) + dieu huong + thao tac ca nhan.
// Khong animation tren danh sach; ket qua cu khong bao gio de ket qua moi.

interface CommandCenterProps {
  currentUser: AuthAccountView | null | undefined;
  onRequestLogin: () => void;
  onRequestLogout: () => void;
  onRequestChangePassword: () => void;
  className?: string;
  hideTrigger?: boolean;
}

export default function CommandCenter({
  currentUser,
  onRequestLogin,
  onRequestLogout,
  onRequestChangePassword,
  className = '',
  hideTrigger = false,
}: CommandCenterProps) {
  const { theme, setTheme } = useTheme();

  const {
    closeDialog,
    dialogId,
    dialogTitleId,
    entries,
    handleKeyNavigation,
    handleRunEntry,
    highlightedIndex,
    inputRef,
    open,
    openDialog,
    query,
    searching,
    setHighlightedIndex,
    updateQuery,
    visibleCommands,
  } = useCommandCenterState({
    currentUser,
    onRequestLogin,
    onRequestLogout,
    onRequestChangePassword,
    setTheme,
    themePreference: theme,
  });

  // UX-005: Inline search state for collapsed header
  const [inlineQuery, setInlineQuery] = useState('');
  const handleInlineChange = useCallback((value: string) => {
    setInlineQuery(value);
    if (value.trim()) {
      updateQuery(value);
      openDialog();
    }
  }, [updateQuery, openDialog]);

  // WCAG 2.1 AA focus management (Req 5.5): trap Tab focus inside the modal
  // and restore focus to the trigger on close. `autoFocus` is disabled because
  // useCommandCenterState already moves focus to the search input on open.
  const dialogRef = useFocusTrap<HTMLDivElement>({
    active: open,
    onEscape: closeDialog,
    autoFocus: false,
  });

  const trimmedQuery = query.trim();
  const showEmpty = !searching && visibleCommands.length === 0 && trimmedQuery.length > 0;
  const showSearching = searching && visibleCommands.length === 0;

  return (
    <>
      {/* UX-005: Inline search bar in collapsed header */}
      {!open && !hideTrigger ? (
        <div className={`flex items-center gap-2 rounded-full border border-gray-300 bg-white px-3 py-1.5 shadow-sm transition hover:border-gray-400 dark:border-gray-700 dark:bg-slate-900 ${className}`.trim()}>
          <Search className="h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={inlineQuery}
            onChange={(e) => handleInlineChange(e.target.value)}
            onFocus={openDialog}
            placeholder={t('command.triggerPlaceholder')}
            className="bg-transparent text-sm text-gray-700 placeholder-gray-400 outline-none dark:text-gray-200 w-32 sm:w-48"
            aria-label={t('command.searchAria')}
          />
        </div>
      ) : null}

      {open ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 px-4 py-24 backdrop-blur-sm">
          <div
            ref={dialogRef}
            id={dialogId}
            role="dialog"
            aria-modal="true"
            aria-labelledby={dialogTitleId}
            className="w-full max-w-3xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl transition dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center gap-2 border-b border-gray-200 px-5 py-4 dark:border-slate-700">
              <h2 id={dialogTitleId} className="sr-only">
                Command Center
              </h2>
              <CommandCenterSearchInput
                inputRef={inputRef}
                query={query}
                onChange={(event) => updateQuery(event.target.value)}
                onKeyDown={handleKeyNavigation}
              />
            </div>

            <div className="max-h-[60vh] overflow-y-auto px-2 py-3">
              {searching && visibleCommands.length > 0 ? (
                <p className="px-3 pb-2 text-xs text-gray-500 dark:text-gray-400">
                  {t('command.searching')}
                </p>
              ) : null}

              {showSearching ? (
                <p className="px-3 py-6 text-sm text-gray-500 dark:text-gray-400">
                  {t('command.searching')}
                </p>
              ) : null}

              {showEmpty ? (
                <p className="px-3 py-6 text-sm text-gray-500 dark:text-gray-400">
                  {t('command.empty', { q: trimmedQuery })}
                </p>
              ) : null}

              {!showEmpty && !showSearching && visibleCommands.length > 0 ? (
                <CommandCenterResultsList
                  entries={entries}
                  highlightedIndex={highlightedIndex}
                  onRunEntry={handleRunEntry}
                  onHoverEntry={setHighlightedIndex}
                />
              ) : null}
            </div>

            <CommandCenterFooter />
          </div>
        </div>
      ) : null}
    </>
  );
}
