import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import { subscribeCommand } from '@/lib/commandBus.js';
import { buildCommandCenterCommands } from '@/components/command-center/commandCenterCommands.js';
import {
  formatCommandEntries,
  listSelectableEntries,
} from '@/components/command-center/commandCenterResults.js';
import { adminApi } from '@/components/admin/adminApi.js';
import { t } from '@/lib/i18n.js';

// admin-area-upgrade E3 (design 11.2): go phim gui tim kiem server sau 250ms dung go;
// cau tra loi cu hon khong bao gio de len cau moi hon (seq guard); duoi 2 ky tu khong goi server.

const SEARCH_DEBOUNCE_MS = 250;
const MIN_QUERY_LENGTH = 2;

function groupTitle(key) {
  return t(`command.group.${key}`);
}

export function useCommandCenterState({
  currentUser,
  onRequestLogin,
  onRequestLogout,
  onRequestChangePassword,
  setTheme,
  themePreference,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [serverGroups, setServerGroups] = useState([]);
  const [searching, setSearching] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const inputRef = useRef(null);
  const dialogId = useId();
  const dialogTitleId = useId();
  const searchSeqRef = useRef(0);
  const debounceTimerRef = useRef(null);

  const commands = useMemo(
    () =>
      buildCommandCenterCommands({
        currentUser,
        onRequestLogin,
        onRequestLogout,
        onRequestChangePassword,
        setTheme,
        themePreference,
      }),
    [
      currentUser,
      onRequestChangePassword,
      onRequestLogin,
      onRequestLogout,
      setTheme,
      themePreference,
    ],
  );

  const entries = useMemo(
    () => formatCommandEntries({ commands, serverGroups, query, groupTitle }),
    [commands, serverGroups, query],
  );
  const visibleCommands = useMemo(() => listSelectableEntries(entries), [entries]);

  const clearDebounce = useCallback(() => {
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  // design 11.2: moi thay doi truy van deu vo hieu cau tra loi dang cho (seq tang) —
  // chi cau tra loi cua lan goi moi nhat duoc ap vao state.
  useEffect(() => {
    if (!open) {
      return undefined;
    }

    searchSeqRef.current += 1;
    const seq = searchSeqRef.current;
    const trimmed = query.trim();

    if (trimmed.length < MIN_QUERY_LENGTH) {
      clearDebounce();
      setServerGroups([]);
      setSearching(false);
      return undefined;
    }

    setSearching(true);
    clearDebounce();
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      adminApi
        .search(trimmed)
        .then((payload) => {
          if (searchSeqRef.current !== seq) {
            return;
          }
          const groups = Array.isArray(payload?.groups) ? payload.groups : [];
          setServerGroups(groups);
          setSearching(false);
        })
        .catch(() => {
          if (searchSeqRef.current !== seq) {
            return;
          }
          setServerGroups([]);
          setSearching(false);
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearDebounce();
    };
  }, [query, open, clearDebounce]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setServerGroups([]);
      setSearching(false);
      setHighlightedIndex(0);
      // Vo hieu moi cau tra loi dang cho khi dong dialog.
      searchSeqRef.current += 1;
      clearDebounce();
      return;
    }

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, clearDebounce]);

  useEffect(() => {
    if (highlightedIndex < visibleCommands.length) {
      return;
    }

    setHighlightedIndex(0);
  }, [highlightedIndex, visibleCommands.length]);

  const openDialog = useCallback(() => {
    setOpen(true);
  }, []);

  const closeDialog = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.key === 'k' || event.key === 'K') && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      } else if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeCommand((id) => {
      if (id === 'open:command-center') {
        openDialog();
      }
    });

    return () => unsubscribe();
  }, [openDialog]);

  const openHref = useCallback((href) => {
    if (!href) {
      return;
    }
    window.location.assign(href);
  }, []);

  const handleRunCommand = useCallback(
    (command) => {
      if (!command) {
        return;
      }

      if (command.href) {
        closeDialog();
        openHref(command.href);
        return;
      }
      if (typeof command.run !== 'function') {
        return;
      }

      closeDialog();
      window.setTimeout(() => {
        try {
          command.run();
        } catch (error) {
          console.error('Không thể thực thi command', command.id, error);
        }
      }, 10);
    },
    [closeDialog, openHref],
  );

  const handleRunEntry = useCallback(
    (entry) => {
      if (!entry) {
        return;
      }
      if (entry.type === 'server-item') {
        closeDialog();
        openHref(entry.href);
        return;
      }
      handleRunCommand(entry.command);
    },
    [closeDialog, handleRunCommand, openHref],
  );

  const handleKeyNavigation = useCallback(
    (event) => {
      if (!visibleCommands.length) {
        return;
      }

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setHighlightedIndex((previousIndex) => (previousIndex + 1) % visibleCommands.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setHighlightedIndex(
          (previousIndex) => (previousIndex - 1 + visibleCommands.length) % visibleCommands.length,
        );
      } else if (event.key === 'Enter') {
        event.preventDefault();
        handleRunEntry(visibleCommands[highlightedIndex]);
      }
    },
    [handleRunEntry, highlightedIndex, visibleCommands],
  );

  const updateQuery = useCallback((nextQuery) => {
    setQuery(nextQuery);
    setHighlightedIndex(0);
  }, []);

  return {
    closeDialog,
    dialogId,
    dialogTitleId,
    entries,
    handleKeyNavigation,
    handleRunCommand,
    handleRunEntry,
    highlightedIndex,
    inputRef,
    open,
    openDialog,
    query,
    searching,
    serverGroups,
    setHighlightedIndex,
    updateQuery,
    visibleCommands,
  };
}

export default useCommandCenterState;
