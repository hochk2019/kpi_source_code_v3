import { describe, expect, it } from 'vitest';

import * as clientConfig from '@/lib/importColumnConfig.js';
import * as shared from '../packages/domain/src/importColumnIds.js';

// Giá trị chép từ `git show HEAD:src/lib/importColumnConfig.js` (trước khi chuyển sang packages/domain),
// cộng thêm 'reconcile' sau 'licenses' — cột trạng thái đối chiếu thêm ở task C1 của spec
// kpi-reconcile-and-rules (cập nhật snapshot có chủ đích, vì thứ tự id là hợp đồng với cấu hình đã lưu).
const HEAD_IMPORT_COLUMN_IDS = [
  'date', 'declaration', 'mst', 'company', 'type', 'co', 'items', 'staff', 'team', 'agency', 'status', 'licenses', 'reconcile', 'kpi',
];
const HEAD_IMPORT_AUX_COLUMN_IDS = ['history', 'update'];
const HEAD_IMPORT_SENSITIVE_COLUMNS = ['status', 'history', 'update'];

describe('packages/domain importColumnIds', () => {
  it('giữ nguyên giá trị và thứ tự mã cột như bản HEAD', () => {
    expect(shared.IMPORT_COLUMN_IDS).toEqual(HEAD_IMPORT_COLUMN_IDS);
    expect(shared.IMPORT_AUX_COLUMN_IDS).toEqual(HEAD_IMPORT_AUX_COLUMN_IDS);
    expect(shared.IMPORT_SENSITIVE_COLUMNS).toEqual(HEAD_IMPORT_SENSITIVE_COLUMNS);
    expect(shared.IMPORT_CONFIG_COLUMN_IDS).toEqual([...HEAD_IMPORT_COLUMN_IDS, ...HEAD_IMPORT_AUX_COLUMN_IDS]);
  });

  it('client re-export đúng cùng tham chiếu với packages/domain', () => {
    expect(clientConfig.IMPORT_COLUMN_IDS).toBe(shared.IMPORT_COLUMN_IDS);
    expect(clientConfig.IMPORT_AUX_COLUMN_IDS).toBe(shared.IMPORT_AUX_COLUMN_IDS);
    expect(clientConfig.IMPORT_SENSITIVE_COLUMNS).toBe(shared.IMPORT_SENSITIVE_COLUMNS);
  });

  it('độ rộng tối thiểu 80, phiên bản 2, mặc định ẩn Lịch sử, Cập nhật, Trạng thái', () => {
    expect(shared.MIN_IMPORT_COLUMN_WIDTH).toBe(80);
    expect(shared.DEFAULT_IMPORT_COLUMN_VERSION).toBe(2);
    expect(shared.DEFAULT_HIDDEN_IMPORT_COLUMN_IDS).toEqual(expect.arrayContaining(['history', 'update', 'status']));
    expect(Object.isFrozen(shared.IMPORT_COLUMN_IDS)).toBe(true);
    expect(Object.isFrozen(shared.DEFAULT_HIDDEN_IMPORT_COLUMN_IDS)).toBe(true);
  });
});
