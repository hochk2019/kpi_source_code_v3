import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export interface ImportAnnouncer {
  announce: (message: string) => void;
}

const NOOP_ANNOUNCER: ImportAnnouncer = { announce: () => undefined };

const ImportAnnouncerContext = createContext<ImportAnnouncer>(NOOP_ANNOUNCER);

const REANNOUNCE_DELAY_MS = 50;

export function ImportAnnouncerProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const announce = useCallback((next: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setMessage('');
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setMessage(next);
    }, REANNOUNCE_DELAY_MS);
  }, []);

  const value = useMemo<ImportAnnouncer>(() => ({ announce }), [announce]);

  return (
    <ImportAnnouncerContext.Provider value={value}>
      {children}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {message}
      </div>
    </ImportAnnouncerContext.Provider>
  );
}

export function useImportAnnouncer(): ImportAnnouncer {
  return useContext(ImportAnnouncerContext);
}
