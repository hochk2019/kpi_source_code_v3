import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { resolveImportWorkspaceAccess } from '@/components/importWorkspace/importWorkspaceAccess';

describe('resolveImportWorkspaceAccess', () => {
  it('chỉ quản trị viên có quyền chỉnh quy tắc mới được mở form ngoại lệ từ tờ khai', () => {
    const permissions = { rulesEdit: true, importEdit: true };
    expect(resolveImportWorkspaceAccess({ role: 'admin', permissions }).canEditKpiRules).toBe(true);
    expect(resolveImportWorkspaceAccess({ role: 'admin', permissions: { importEdit: true } }).canEditKpiRules).toBe(false);
    expect(resolveImportWorkspaceAccess({ role: 'staff', permissions }).canEditKpiRules).toBe(false);
  });

  it('staff chỉ importUpload → list, import, history; không ECUS', () => {
    const a = resolveImportWorkspaceAccess({ role: 'staff', permissions: { importUpload: true } });
    expect(a.visibleTabs).toEqual(['list', 'import', 'history']);
    expect(a.canUploadFile).toBe(true);
    expect(a.canSyncEcus).toBe(false);
  });

  it('manager + syncManage → đủ 4 tab và canSyncEcus', () => {
    const a = resolveImportWorkspaceAccess({ role: 'manager', permissions: { syncManage: true } });
    expect(a.visibleTabs).toEqual(['list', 'import', 'history', 'settings']);
    expect(a.canSyncEcus).toBe(true);
    expect(a.canManageSources).toBe(true);
    expect(a.canViewAllHistory).toBe(true);
  });

  it('staff + syncManage → đồng bộ ECUS được, đủ 4 tab (QĐ-02: quyền quyết định, không cần vai trò quản lý)', () => {
    const a = resolveImportWorkspaceAccess({ role: 'staff', permissions: { syncManage: true } });
    expect(a.visibleTabs).toEqual(['list', 'import', 'history', 'settings']);
    expect(a.canSyncEcus).toBe(true);
    expect(a.canManageSources).toBe(true);
  });

  it('admin bị gỡ syncManage → không đồng bộ ECUS', () => {
    const a = resolveImportWorkspaceAccess({ role: 'admin', permissions: { syncManage: false, importUpload: true } });
    expect(a.canSyncEcus).toBe(false);
  });

  it('chỉ alertsManage → list, settings', () => {
    const a = resolveImportWorkspaceAccess({ role: 'staff', permissions: { alertsManage: true } });
    expect(a.visibleTabs).toEqual(['list', 'settings']);
    expect(a.canManageAlerts).toBe(true);
    expect(a.canReviewRows).toBe(true);
  });

  it('quyền dạng chuỗi hoặc truthy không phải true bị coi là false', () => {
    const a = resolveImportWorkspaceAccess({
      role: 'admin',
      permissions: { importUpload: 'true', syncManage: 1, accountManage: 'yes' },
    });
    expect(a.canUploadFile).toBe(false);
    expect(a.canSyncEcus).toBe(false);
    expect(a.canEditRows).toBe(false);
    expect(a.visibleTabs).toEqual(['list']);
  });

  it('accountManage cho phép sửa và xóa cứng', () => {
    const a = resolveImportWorkspaceAccess({ role: 'staff', permissions: { accountManage: true } });
    expect(a.canEditRows && a.canHardDelete).toBe(true);
  });

  it('importEdit cho phép sửa tay (kể cả tờ đã rà soát) nhưng không xóa cứng', () => {
    const a = resolveImportWorkspaceAccess({ role: 'staff', permissions: { importEdit: true } });
    expect(a.canEditRows).toBe(true);
    expect(a.canHardDelete).toBe(false);
  });

  it('P8: chỉ dataOverride cũng xóa cứng được (không cần accountManage)', () => {
    const a = resolveImportWorkspaceAccess({ role: 'staff', permissions: { dataOverride: true } });
    expect(a.canHardDelete).toBe(true);
    expect(a.canEditRows).toBe(false);
  });

  it('user null/undefined → mọi cờ false, visibleTabs rỗng', () => {
    for (const u of [null, undefined]) {
      const { visibleTabs, ...flags } = resolveImportWorkspaceAccess(u);
      expect(visibleTabs).toEqual([]);
      expect(Object.values(flags).every((v) => v === false)).toBe(true);
    }
  });

  it('user không có permissions → chỉ xem danh sách', () => {
    const a = resolveImportWorkspaceAccess({ role: 'staff' });
    expect(a.canViewList).toBe(true);
    expect(a.visibleTabs).toEqual(['list']);
  });
});

describe('Property 4: quyền giao diện không rộng hơn quyền server', () => {
  const PERMISSION_KEYS = ['importUpload', 'syncManage', 'importEdit', 'accountManage', 'alertsManage'];
  const roleArb = fc.oneof(
    fc.constantFrom('staff', 'lead', 'manager', 'admin'),
    fc.string(),
  );
  const valueArb = fc.oneof(
    fc.boolean(),
    fc.constantFrom('true', 'false', 1, 0, null, undefined, {}, []),
  );
  const permissionsArb = fc.record(
    Object.fromEntries(PERMISSION_KEYS.map((k) => [k, valueArb])),
    { requiredKeys: [] },
  );

  /**
   * **Validates: Requirements 3.4, 5.4**
   */
  it('4 mệnh đề của Property 4 đúng với mọi vai trò và permissions', () => {
    fc.assert(
      fc.property(roleArb, permissionsArb, (role, permissions) => {
        const a = resolveImportWorkspaceAccess({ role, permissions });
        const importUpload = permissions.importUpload === true;
        const syncManage = permissions.syncManage === true;

        expect(a.visibleTabs.includes('import')).toBe(importUpload || syncManage || a.canSyncEcus);
        if (a.canSyncEcus) {
          expect(syncManage).toBe(true);
          expect(importUpload || syncManage).toBe(true);
        }
        expect(a.visibleTabs.includes('history')).toBe(syncManage || importUpload);
      }),
      { numRuns: 300 },
    );
  });

  /**
   * **Validates: Requirements 3.4, 5.4**
   */
  it('user null → không cờ nào true', () => {
    fc.assert(
      fc.property(fc.constantFrom(null, undefined), (user) => {
        const { visibleTabs, ...flags } = resolveImportWorkspaceAccess(user);
        expect(visibleTabs).toEqual([]);
        expect(Object.values(flags).some((v) => v === true)).toBe(false);
      }),
      { numRuns: 200 },
    );
  });
});
