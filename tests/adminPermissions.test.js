import { describe, expect, it } from 'vitest';

import { ACCOUNT_PERMISSION_KEYS } from '../packages/domain/src/accountRoles.js';
import { PERMISSION_DETAILS, PERMISSION_GROUPS } from '../src/components/admin/adminPermissions.js';

describe('adminPermissions – nhãn và mô tả quyền (admin-area-upgrade A2)', () => {
  it('PERMISSION_DETAILS.importEdit.label là "Sửa và gán tờ khai"', () => {
    expect(PERMISSION_DETAILS.importEdit.label).toBe('Sửa và gán tờ khai');
  });

  it('mọi khóa quyền đều có nhãn, mô tả và nhóm', () => {
    for (const key of ACCOUNT_PERMISSION_KEYS) {
      const details = PERMISSION_DETAILS[key];
      expect(details, `thiếu PERMISSION_DETAILS cho ${key}`).toBeTruthy();
      expect(typeof details.label, `label của ${key}`).toBe('string');
      expect(details.label.length, `label của ${key} không rỗng`).toBeGreaterThan(0);
      expect(typeof details.description, `description của ${key}`).toBe('string');
      expect(details.description.length, `description của ${key} không rỗng`).toBeGreaterThan(0);
      expect(typeof details.category, `category của ${key}`).toBe('string');
      expect(details.category.length, `category của ${key} không rỗng`).toBeGreaterThan(0);
    }
  });

  it('không nhãn nào chứa "Import Data"', () => {
    for (const key of ACCOUNT_PERMISSION_KEYS) {
      expect(PERMISSION_DETAILS[key].label).not.toContain('Import Data');
    }
  });

  it('mọi category đều thuộc một nhóm trong PERMISSION_GROUPS', () => {
    const groups = new Set(PERMISSION_GROUPS);
    for (const key of ACCOUNT_PERMISSION_KEYS) {
      expect(groups.has(PERMISSION_DETAILS[key].category)).toBe(true);
    }
  });

  it('U21: có quyền adjustManageTypes đúng nhãn, mô tả và nhóm KPI', () => {
    expect(PERMISSION_DETAILS.adjustManageTypes).toEqual({
      label: 'Quản lý danh mục phiếu điểm',
      description: 'Đổi tên, thêm, ngừng dùng hoặc xoá loại phiếu và nhóm; khôi phục phiên bản danh mục.',
      category: 'KPI',
    });
  });
});
