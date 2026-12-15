import { describe, expect, it, vi } from 'vitest';

import {
  APP_SHELL_WORKFLOW_TARGETS,
  buildAppShellWorkflowState,
  getAppTabRootId,
  resolveAppShellFocusTarget,
} from '@/components/appShell/appShellWorkflowState.js';

describe('appShellWorkflowState', () => {
  it('maps legacy focus payloads to concrete workflow targets', () => {
    expect(resolveAppShellFocusTarget('import', 'favorites')).toBe(APP_SHELL_WORKFLOW_TARGETS.import.review);
    expect(resolveAppShellFocusTarget('reports', 'export')).toBe(APP_SHELL_WORKFLOW_TARGETS.reports.export);
    expect(resolveAppShellFocusTarget('teams', null)).toBe(getAppTabRootId('teams'));
  });

  it('admin-area-upgrade D6: tab cu health/accounts alias ve admin khi resolve focus', () => {
    expect(APP_SHELL_WORKFLOW_TARGETS.health).toBeUndefined();
    expect(resolveAppShellFocusTarget('health', 'sync')).toBe(getAppTabRootId('admin'));
    expect(resolveAppShellFocusTarget('accounts', null)).toBe(getAppTabRootId('admin'));
    expect(resolveAppShellFocusTarget('export-audit', null)).toBe(getAppTabRootId('admin'));
  });

  it('builds report center workflow actions and export stage', () => {
    const onNavigate = vi.fn();
    const onOpenCommandCenter = vi.fn();

    const state = buildAppShellWorkflowState({
      currentTab: { id: 'reports', label: 'Báo cáo KPI' },
      canViewAudit: true,
      onNavigate,
      onOpenCommandCenter,
    });

    expect(state.eyebrow).toMatch(/Report center/i);
    expect(state.preferenceId).toBe('reports');
    expect(state.defaultCollapsed).toBe(false);
    expect(state.steps.at(-1).targetId).toBe(APP_SHELL_WORKFLOW_TARGETS.reports.export);

    state.actions[0].onClick();
    expect(onNavigate).toHaveBeenCalledWith('reports', 'dashboard');
  });

  it('falls back to a generic workflow for non-specialized tabs', () => {
    const onNavigate = vi.fn();

    const state = buildAppShellWorkflowState({
      currentTab: { id: 'teams', label: 'Tổ đội' },
      onNavigate,
      onOpenCommandCenter: vi.fn(),
    });

    expect(state.headline).toMatch(/Tổ đội/);
    expect(state.preferenceId).toBe('teams');
    expect(state.steps[0].targetId).toBe(getAppTabRootId('teams'));
  });
});
