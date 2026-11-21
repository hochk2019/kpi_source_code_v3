import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import useUnsavedChangesGuard from '@/hooks/useUnsavedChangesGuard';
import type { ImportWorkspaceAccess } from '../importWorkspaceAccess';
import { createImportWorkspaceApi } from '../importWorkspaceApi';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { CoCodeConfigForm } from './CoCodeConfigForm';
import { CoDiscrepancyMonitorForm } from './CoDiscrepancyMonitorForm';
import { DeclarationAlertConfigForm } from './DeclarationAlertConfigForm';
import { EcusConnectionForm } from './EcusConnectionForm';
import { EcusFilterScheduleForm } from './EcusFilterScheduleForm';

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

function writeSectionToUrl(section: ImportSettingsSectionId) {
  const url = new URL(window.location.href);
  url.searchParams.set(IMPORT_SECTION_PARAM, section);
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
}

export interface ImportSettingsTabProps {
  access: ImportWorkspaceAccess;
  /** Cho phép tiêm api (test); mặc định tạo từ fetchWithAuth. */
  api?: ImportWorkspaceApi;
  /** Trang đăng ký hàm xác nhận khi rời tab Cấu hình nguồn lúc còn thay đổi chưa lưu. */
  registerLeaveGuard?: (guard: (() => Promise<boolean>) | null) => void;
}

export function ImportSettingsTab({ access, api, registerLeaveGuard }: ImportSettingsTabProps) {
  const copy = IMPORT_COPY.settings;
  const uid = useId();
  const resolvedApi = useMemo(() => api ?? createImportWorkspaceApi(), [api]);
  const sections = useMemo(() => resolveSettingsSections(access), [access]);
  const sectionsKey = sections.join(',');
  const [section, setSection] = useState<ImportSettingsSectionId | null>(() =>
    resolveSettingsSection(window.location.search, sections),
  );
  const [dirty, setDirty] = useState(false);
  const { confirmNavigation, guardNavigation } = useUnsavedChangesGuard({ dirty, message: copy.unsavedConfirm });

  useEffect(() => {
    const resolved = resolveSettingsSection(window.location.search, sections);
    setSection(resolved);
    if (resolved && new URLSearchParams(window.location.search).get(IMPORT_SECTION_PARAM) !== resolved) {
      writeSectionToUrl(resolved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionsKey]);

  useEffect(() => {
    registerLeaveGuard?.(confirmNavigation);
    return () => registerLeaveGuard?.(null);
  }, [registerLeaveGuard, confirmNavigation]);

  const changeSection = useCallback(
    (next: string) => {
      if (!(sections as string[]).includes(next) || next === section) return;
      void guardNavigation(() => {
        setDirty(false);
        setSection(next as ImportSettingsSectionId);
        writeSectionToUrl(next as ImportSettingsSectionId);
      });
    },
    [guardNavigation, section, sections],
  );

  if (!section) return null;

  const renderForm = () => {
    switch (section) {
      case 'connection':
        return <EcusConnectionForm api={resolvedApi} onDirtyChange={setDirty} />;
      case 'filters':
        return <EcusFilterScheduleForm api={resolvedApi} onDirtyChange={setDirty} />;
      case 'coCodes':
        return <CoCodeConfigForm api={resolvedApi} onDirtyChange={setDirty} />;
      case 'coMonitor':
        return <CoDiscrepancyMonitorForm api={resolvedApi} onDirtyChange={setDirty} />;
      default:
        return <DeclarationAlertConfigForm api={resolvedApi} onDirtyChange={setDirty} />;
    }
  };

  return (
    <section aria-labelledby={`${uid}-title`} className="flex flex-col gap-4">
      <h2 id={`${uid}-title`} className="text-lg font-semibold text-ds-text-primary">{copy.title}</h2>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="flex flex-col gap-1.5 lg:hidden">
          <Label htmlFor={`${uid}-section`} className="text-sm">{copy.sectionSelect}</Label>
          <Select value={section} onValueChange={changeSection}>
            <SelectTrigger id={`${uid}-section`} className="w-full sm:w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sections.map((id) => (
                <SelectItem key={id} value={id}>{copy.sections[id]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <nav aria-label={copy.sectionSelect} className="hidden w-[220px] shrink-0 lg:sticky lg:top-4 lg:block">
          <ul className="flex flex-col gap-1">
            {sections.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => changeSection(id)}
                  aria-current={id === section ? 'page' : undefined}
                  className={
                    'w-full rounded-md border-l-2 px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent ' +
                    (id === section
                      ? 'border-ds-accent bg-ds-accent-soft font-semibold text-ds-text-primary'
                      : 'border-transparent font-medium text-ds-text-secondary hover:bg-ds-surface-muted')
                  }
                >
                  {copy.sections[id]}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div key={section} className="min-w-0 flex-1">{renderForm()}</div>
      </div>
    </section>
  );
}

export default ImportSettingsTab;
