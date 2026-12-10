import type { ImportWorkspaceAccess } from '../importWorkspaceAccess';

export const IMPORT_SECTION_PARAM = 'importSection';

export type ImportSettingsSectionId = 'connection' | 'filters' | 'coCodes' | 'coMonitor' | 'alerts';

const SOURCE_SECTIONS: ImportSettingsSectionId[] = ['connection', 'filters', 'coCodes', 'coMonitor'];

export function resolveSettingsSections(
  access: Pick<ImportWorkspaceAccess, 'canManageSources' | 'canManageAlerts'>,
): ImportSettingsSectionId[] {
  const sections: ImportSettingsSectionId[] = access.canManageSources ? [...SOURCE_SECTIONS] : [];
  if (access.canManageAlerts) sections.push('alerts');
  return sections;
}

export function resolveSettingsSection(search: string, sections: ImportSettingsSectionId[]): ImportSettingsSectionId | null {
  const raw = new URLSearchParams(search).get(IMPORT_SECTION_PARAM);
  if (raw && (sections as string[]).includes(raw)) return raw as ImportSettingsSectionId;
  return sections[0] ?? null;
}
