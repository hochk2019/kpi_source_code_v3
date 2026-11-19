import { describe, expect, it } from 'vitest';
import { IMPORT_WORKSPACE_FOCUS_TARGETS } from '@/components/importWorkspace/importWorkspaceFocusTargets';

describe('IMPORT_WORKSPACE_FOCUS_TARGETS', () => {
  it('trùng 3 id data-importer-stage-1..3 theo ánh xạ import/list/history', () => {
    expect(IMPORT_WORKSPACE_FOCUS_TARGETS.import).toBe('data-importer-stage-1');
    expect(IMPORT_WORKSPACE_FOCUS_TARGETS.list).toBe('data-importer-stage-2');
    expect(IMPORT_WORKSPACE_FOCUS_TARGETS.history).toBe('data-importer-stage-3');
  });

  it('đúng 3 khóa và bị đóng băng', () => {
    expect(Object.keys(IMPORT_WORKSPACE_FOCUS_TARGETS).sort()).toEqual(['history', 'import', 'list']);
    expect(Object.isFrozen(IMPORT_WORKSPACE_FOCUS_TARGETS)).toBe(true);
  });
});
