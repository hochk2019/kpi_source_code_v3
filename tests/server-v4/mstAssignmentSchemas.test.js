import { describe, expect, it } from 'vitest';

import {
  mstBatchBodySchema,
  mstChangeSchema,
  mstCompanySyncBodySchema,
  mstHistoryQuerySchema,
  mstRowKeySchema,
  mstRowSchema,
} from '../../server-v4/src/modules/mst-assignments/mstAssignmentSchemas.ts';

// v4-save-paths 8.2: khung dữ liệu của lô thay đổi gán MST (design C.4).
const row = (overrides = {}) => ({
  mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1',
  effective_from: '2026-01-01', effective_to: '', status: '', ...overrides,
});
const firstMessage = (schema, value) => schema.safeParse(value).error?.issues[0]?.message;

describe('mstAssignmentSchemas', () => {
  it('MST chỉ giữ chữ số; MST không có chữ số nào bị từ chối', () => {
    expect(mstRowSchema.parse(row({ mst: '0101-234 567' })).mst).toBe('0101234567');
    expect(firstMessage(mstRowSchema, row({ mst: 'abc' }))).toBe('MST không hợp lệ.');
    expect(firstMessage(mstRowSchema, row({ mst: '1'.repeat(21) }))).toBe('MST không hợp lệ.');
  });

  it('ngày phải theo dạng yyyy-mm-dd; rỗng hoặc thiếu là không giới hạn', () => {
    expect(firstMessage(mstRowSchema, row({ effective_from: '01/01/2026' }))).toBe('Ngày phải theo dạng yyyy-mm-dd.');
    const parsed = mstRowSchema.parse({ mst: '0101234567' });
    expect(parsed).toEqual({ mst: '0101234567', company: '', person_import: '', person_export: '', team: '', effective_from: '', effective_to: '', status: '' });
    expect(mstRowSchema.parse(row({ person_import: '  Phương  ' })).person_import).toBe('Phương');
  });

  it('khóa dòng gồm MST và hai ngày hiệu lực', () => {
    expect(mstRowKeySchema.parse({ mst: '0101 234 567', effective_from: '2026-01-01' })).toEqual({ mst: '0101234567', effective_from: '2026-01-01', effective_to: '' });
  });

  it('thay đổi: create cần row; update cần key, expected, row; delete cần key, expected', () => {
    expect(mstChangeSchema.safeParse({ op: 'create', row: row() }).success).toBe(true);
    expect(mstChangeSchema.safeParse({ op: 'update', key: row(), row: row() }).success).toBe(false);
    expect(mstChangeSchema.safeParse({ op: 'update', key: row(), expected: row(), row: row({ person_import: 'Bảo' }) }).success).toBe(true);
    expect(mstChangeSchema.safeParse({ op: 'delete', key: row() }).success).toBe(false);
    expect(mstChangeSchema.safeParse({ op: 'delete', key: row(), expected: row() }).success).toBe(true);
    expect(mstChangeSchema.safeParse({ op: 'xoa', row: row() }).success).toBe(false);
  });

  it('lô thay đổi: không rỗng, nguồn mặc định là bảng', () => {
    expect(firstMessage(mstBatchBodySchema, { changes: [] })).toBe('Không có thay đổi để lưu.');
    const parsed = mstBatchBodySchema.parse({ changes: [{ op: 'create', row: row() }] });
    expect(parsed.source).toBe('table');
    expect(mstBatchBodySchema.parse({ changes: [{ op: 'create', row: row() }], source: 'import', detail: ' Nhập Excel ' })).toMatchObject({ source: 'import', detail: 'Nhập Excel' });
    expect(mstBatchBodySchema.safeParse({ changes: [{ op: 'create', row: row() }], source: 'khac' }).success).toBe(false);
  });

  it('đồng bộ tên công ty và truy vấn lịch sử', () => {
    expect(mstCompanySyncBodySchema.parse({ items: [{ mst: '0101-234567', company: ' Công ty A ' }] })).toEqual({ items: [{ mst: '0101234567', company: 'Công ty A' }] });
    expect(mstCompanySyncBodySchema.safeParse({ items: [] }).success).toBe(false);
    expect(mstCompanySyncBodySchema.safeParse({ items: [{ mst: '0101234567', company: '' }] }).success).toBe(false);
    expect(mstHistoryQuerySchema.parse({})).toEqual({ limit: 500 });
    expect(mstHistoryQuerySchema.parse({ mst: ' 0101234567 ', limit: '20' })).toEqual({ mst: '0101234567', limit: 20 });
    expect(mstHistoryQuerySchema.safeParse({ limit: 501 }).success).toBe(false);
  });
});