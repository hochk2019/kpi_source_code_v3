import { describe, expect, it } from 'vitest';

import {
  canDecideAdjustment,
  canDeleteAdjustment,
  isOwnAdjustment,
} from '@/components/kpi-adjustments/model/adjustmentPermissions.js';

// v4-save-paths 5.12: nút trên giao diện khớp luật máy chủ (QĐ-02, QĐ-03).
const APPROVER = { adjustApprove: true, adjustSubmit: true };
const STAFF = { adjustSubmit: true };

describe('adjustmentPermissions', () => {
  it('isOwnAdjustment so tên đăng nhập không phân biệt hoa thường', () => {
    expect(isOwnAdjustment({ createdBy: 'NV.Lan' }, 'nv.lan')).toBe(true);
    expect(isOwnAdjustment({ createdBy: ' nv.lan ' }, 'NV.LAN')).toBe(true);
    expect(isOwnAdjustment({ createdBy: '' }, '')).toBe(false);
    expect(isOwnAdjustment({ createdBy: '' }, 'nv.lan')).toBe(false);
    expect(isOwnAdjustment({}, 'nv.lan')).toBe(false);
    expect(isOwnAdjustment(null, 'nv.lan')).toBe(false);
  });

  it('canDecideAdjustment: có quyền duyệt và không phải phiếu của mình', () => {
    expect(canDecideAdjustment({ createdBy: 'tp.minh' }, { username: 'tp.minh', permissions: APPROVER })).toBe(false);
    expect(canDecideAdjustment({ createdBy: 'nv.lan' }, { username: 'tp.minh', permissions: APPROVER })).toBe(true);
    expect(canDecideAdjustment({ createdBy: 'nv.hoa' }, { username: 'nv.lan', permissions: STAFF })).toBe(false);
  });

  it('canDeleteAdjustment: người duyệt xóa mọi phiếu; người tạo chỉ xóa phiếu của mình khi còn chờ duyệt', () => {
    const staff = { username: 'nv.lan', permissions: STAFF };
    expect(canDeleteAdjustment({ createdBy: 'nv.lan', status: 'pending' }, staff)).toBe(true);
    expect(canDeleteAdjustment({ createdBy: 'nv.lan', status: 'approved' }, staff)).toBe(false);
    expect(canDeleteAdjustment({ createdBy: 'nv.hoa', status: 'pending' }, staff)).toBe(false);
    expect(canDeleteAdjustment({ createdBy: 'nv.lan', status: 'approved' }, { username: 'tp.minh', permissions: APPROVER })).toBe(true);
    expect(canDeleteAdjustment({ createdBy: 'nv.lan', status: 'pending' }, { username: 'nv.lan', permissions: {} })).toBe(false);
    expect(canDeleteAdjustment({ createdBy: 'nv.lan', status: 'pending' })).toBe(false);
  });
});
