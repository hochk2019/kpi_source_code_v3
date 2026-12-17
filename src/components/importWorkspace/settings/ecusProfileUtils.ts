import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { EcusConnectionProfileView, EcusSyncConfig } from '../importWorkspaceTypes';
import { normalizeEcusConnectionDraft, validateEcusConnection } from './ecusConnectionUtils';

const COPY = IMPORT_COPY.settings.connection;

export type ProfileDraft = { name: string; connection: EcusSyncConfig['connection'] };

export function normalizeProfileDraft(profile: EcusConnectionProfileView): ProfileDraft {
  const config = normalizeEcusConnectionDraft({ connection: profile.connection } as EcusSyncConfig);
  return { name: profile.name, connection: config.connection };
}

export function validateEcusProfileDraft(draft: ProfileDraft): Record<string, string> {
  const errors = validateEcusConnection({ connection: draft.connection } as EcusSyncConfig);
  const name = draft.name.trim();
  if (!name) {
    errors['profile-name'] = formatCopy(COPY.required, { field: COPY.profileName.toLowerCase() });
  } else if (name.length > 60) {
    errors['profile-name'] = COPY.invalidProfileName;
  }
  return errors;
}

export function suggestNewProfileName(profiles: EcusConnectionProfileView[]): string {
  const base = 'Hồ sơ mới';
  const names = new Set(profiles.map((p) => p.name.trim().toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  let i = 2;
  while (names.has(`${base} ${i}`.toLowerCase())) i += 1;
  return `${base} ${i}`;
}

export function defaultNewProfileConnection(): EcusSyncConfig['connection'] {
  return {
    server: '',
    database: 'ECUS5VNACCS',
    user: '',
    password: '',
    port: 1433,
    requestTimeout: 120,
    hasPassword: false,
    options: { encrypt: false, trustServerCertificate: true },
  };
}

export function profileApiErrorMessage(code: string): string | null {
  switch (code) {
    case 'profile_name_taken':
      return COPY.profileNameTaken;
    case 'invalid_profile_name':
      return COPY.invalidProfileName;
    case 'profile_limit':
      return COPY.profileLimit;
    case 'profile_active':
      return COPY.cannotDeleteActive;
    case 'profile_last':
      return COPY.profileLast;
    case 'profile_not_found':
      return COPY.profileNotFound;
    default:
      return null;
  }
}

export function profileSubtitle(profile: EcusConnectionProfileView): string {
  const server = profile.connection.server?.trim();
  const database = profile.connection.database?.trim() ?? '';
  if (!server) return COPY.noServer;
  return database ? `${server} · ${database}` : server;
}