import { createContext, useContext } from 'react';

export interface ImportAnnouncer {
  announce: (message: string) => void;
}

const NOOP_ANNOUNCER: ImportAnnouncer = { announce: () => undefined };

export const ImportAnnouncerContext = createContext<ImportAnnouncer>(NOOP_ANNOUNCER);

export function useImportAnnouncer(): ImportAnnouncer {
  return useContext(ImportAnnouncerContext);
}
