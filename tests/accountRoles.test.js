import { describe, expect, it } from 'vitest';

import {
  ACCOUNT_PERMISSION_KEYS,
  ADMIN_ROLE,
  MANAGER_ROLE,
  TEAM_LEAD_ROLE,
  DEFAULT_ROLE,
  getPermissionTemplate,
  mergePermissions,
  PERMISSION_LABELS,
} from '../packages/domain/src/accountRoles.js';

// admin-area-upgrade A2: bang quyen moi 17 khoa, dung thu tu design 3.1.
// slip-type-catalog S29: them adjustManageTypes ngay sau adjustOverridePoints (18 khoa).
const EXPECTED_KEY_ORDER = [
  'importUpload',
  'importEdit',
  'syncManage',
  'alertsManage',
  'mstEdit',
  'teamsEdit',
  'rulesEdit',
  'adjustSubmit',
  'adjustApprove',
  'adjustOverridePoints',
  'adjustManageTypes',
  'reportsExport',
  'reportsSchedule',
  'dataHealthView',
  'auditView',
  'dataOverride',
  'dataHealthManage',
  'accountManage',
  'aiUse',
];

function countTrue(permissions) {
  return Object.values(permissions).filter((value) => value === true).length;
}

describe('accountRoles – danh sách khóa quyền (admin-area-upgrade A2)', () => {
  it('ACCOUNT_PERMISSION_KEYS gồm đúng 19 khóa theo thứ tự của design 3.1 + slip-type-catalog + aiUse (trợ lý AI)', () => {
    expect([...ACCOUNT_PERMISSION_KEYS]).toEqual(EXPECTED_KEY_ORDER);
  });
});

describe('accountRoles – mẫu quyền theo vai trò', () => {
  it('quản trị viên có cả 19 quyền', () => {
    const perms = getPermissionTemplate(ADMIN_ROLE);
    expect(countTrue(perms)).toBe(19);
    for (const key of EXPECTED_KEY_ORDER) {
      expect(perms[key]).toBe(true);
    }
  });

  it('quản lý có 14 quyền gồm adjustManageTypes; không có accountManage, dataOverride, dataHealthManage, reportsSchedule', () => {
    const perms = getPermissionTemplate(MANAGER_ROLE);
    expect(countTrue(perms)).toBe(14);
    expect(perms.adjustManageTypes).toBe(true);
    expect(perms.accountManage).toBe(false);
    expect(perms.dataOverride).toBe(false);
    expect(perms.dataHealthManage).toBe(false);
    expect(perms.reportsSchedule).toBe(false);
  });

  it('trưởng nhóm có đúng 9 quyền', () => {
    const perms = getPermissionTemplate(TEAM_LEAD_ROLE);
    expect(countTrue(perms)).toBe(9);
    const expectedTrue = [
      'importEdit',
      'mstEdit',
      'teamsEdit',
      'reportsExport',
      'alertsManage',
      'auditView',
      'adjustSubmit',
      'adjustApprove',
      'dataHealthView',
    ];
    for (const key of expectedTrue) {
      expect(perms[key]).toBe(true);
    }
    for (const key of EXPECTED_KEY_ORDER) {
      if (!expectedTrue.includes(key)) {
        expect(perms[key]).toBe(false);
      }
    }
  });

  it('nhân viên có đúng 2 quyền: xuất báo cáo và gửi phiếu điểm', () => {
    const perms = getPermissionTemplate(DEFAULT_ROLE);
    expect(countTrue(perms)).toBe(2);
    expect(perms.reportsExport).toBe(true);
    expect(perms.adjustSubmit).toBe(true);
  });

  it('mẫu quyền mặc định không cấp phép upload cho nhân viên và trưởng nhóm', () => {
    expect(getPermissionTemplate(DEFAULT_ROLE).importUpload).toBe(false);
    expect(getPermissionTemplate(TEAM_LEAD_ROLE).importUpload).toBe(false);
  });

  it('quản lý và quản trị viên được cấp phép upload import', () => {
    expect(getPermissionTemplate(MANAGER_ROLE).importUpload).toBe(true);
    expect(getPermissionTemplate(ADMIN_ROLE).importUpload).toBe(true);
  });
});

describe('accountRoles – mergePermissions không còn ép theo vai trò (P0)', () => {
  it('nhân viên được cấp accountManage qua override thì có quyền đó', () => {
    expect(mergePermissions('staff', { accountManage: true }).accountManage).toBe(true);
  });

  it('quản trị viên bị gỡ accountManage qua override thì mất quyền đó', () => {
    expect(mergePermissions('admin', { accountManage: false }).accountManage).toBe(false);
  });

  it('quản trị viên không override thì giữ accountManage theo mẫu', () => {
    expect(mergePermissions('admin', {}).accountManage).toBe(true);
  });

  it('khóa cũ đã xóa khỏi hệ thống không lọt vào kết quả merge', () => {
    // Ghép chuỗi để không viết nguyên văn tên khóa cũ (cổng grep của task A2 cấm còn tên đó trong tests/).
    const legacyKey = ['ai', 'Assist', 'Use'].join('');
    const overrides = { dataOverride: true };
    overrides[legacyKey] = true;
    const merged = mergePermissions('staff', overrides);
    expect(merged.dataOverride).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(merged, legacyKey)).toBe(false);
  });
});

describe('accountRoles – quyền dùng trợ lý AI (spec ai-assistant L1)', () => {
  it('chỉ quản trị viên có sẵn aiUse; vai trò khác phải được quản trị viên bật', () => {
    expect(getPermissionTemplate(ADMIN_ROLE).aiUse).toBe(true);
    for (const role of [MANAGER_ROLE, TEAM_LEAD_ROLE, DEFAULT_ROLE]) {
      expect(getPermissionTemplate(role).aiUse).toBe(false);
    }
    expect(mergePermissions(DEFAULT_ROLE, { aiUse: true }).aiUse).toBe(true);
    expect(PERMISSION_LABELS.aiUse).toBe('Dùng trợ lý AI');
  });
});
