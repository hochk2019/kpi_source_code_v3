/* @vitest-environment node */
// Contract test: payload mà màn hình mst-periods soạn phải qua được schema zod THẬT của máy chủ
// (server-v4/src/modules/mst-assignments/mstAssignmentSchemas.ts). Sinh ra sau sự cố D4: client gửi
// `source: "mst-periods"` không nằm trong enum máy chủ ('table' | 'row' | 'import') nên mọi thao tác
// Thêm MST / Chuyển giao bị máy chủ từ chối 400 "Dữ liệu gán MST không hợp lệ." trong khi 85 test
// đơn vị (mock ranh giới API) vẫn xanh. Test này không mock: nó parse payload thật bằng schema thật.
import { describe, expect, it } from 'vitest';
import { mstBatchBodySchema } from '../server-v4/src/modules/mst-assignments/mstAssignmentSchemas.ts';
import {
  buildDeleteChange,
  buildEditChange,
  buildEndChange,
  buildHandoverChanges,
} from '@/components/mst-periods/model/periodChanges.js';
import { MST_PERIODS_WRITE_SOURCE } from '@/components/mst-periods/model/writeSource.js';

const MST = '0100100512';

// Dòng đang lưu đúng dạng máy chủ trả về (đủ 8 trường dây).
const storedRow = (overrides = {}) => ({
  mst: MST,
  company: 'CÔNG TY CỔ PHẦN TẬP ĐOÀN GELFX',
  person_import: 'Thanh',
  person_export: 'Thanh',
  team: 'Team 3',
  effective_from: '2026-10-01',
  effective_to: '',
  status: '',
  ...overrides,
});

const bodyOf = (changes) => ({
  changes,
  source: MST_PERIODS_WRITE_SOURCE,
  detail: 'Chuyển giao MST 0100100512',
});

const expectAccepted = (label, changes) => {
  const result = mstBatchBodySchema.safeParse(bodyOf(changes));
  expect(result.success, `${label}: schema máy chủ phải chấp nhận — ${result.success ? '' : JSON.stringify(result.error.issues)}`).toBe(true);
};

describe('mst-periods write contract — payload client vs schema máy chủ thật', () => {
  it('source client gửi nằm trong enum máy chủ chấp nhận', () => {
    const result = mstBatchBodySchema.shape.source.safeParse(MST_PERIODS_WRITE_SOURCE);
    expect(
      result.success,
      `source "${MST_PERIODS_WRITE_SOURCE}" bị schema máy chủ từ chối — đây chính là sự cố D4 (400 "Dữ liệu gán MST không hợp lệ.")`,
    ).toBe(true);
  });

  it('Thêm MST mới (create) được chấp nhận', () => {
    const built = buildHandoverChanges([], {
      mst: MST,
      company: 'CÔNG TY TNHH MỘT THÀNH VIÊN CÔNG NGHỆ CAO WITFECH VIỆT NAM',
      from: '2026-11-01',
      person_import: 'Trần Văn Minh',
      person_export: 'Trần Văn Minh',
      team: 'Team 3',
    });
    expect(built.ok).toBe(true);
    expectAccepted('them-mst', built.changes);
  });

  it('Gán cho MST chờ (update giai đoạn pending, không ngày) được chấp nhận', () => {
    const pending = storedRow({ effective_from: '', person_import: '', person_export: '', team: '' });
    const built = buildHandoverChanges([pending], {
      mst: MST,
      company: pending.company,
      from: '',
      person_import: 'Trần Văn Minh',
      person_export: '',
      team: 'Team 3',
    });
    expect(built.ok).toBe(true);
    expectAccepted('gan-pending', built.changes);
  });

  it('Chuyển giao (update chốt giai đoạn cũ + create giai đoạn mới) được chấp nhận', () => {
    const container = storedRow();
    const built = buildHandoverChanges([container], {
      mst: MST,
      company: container.company,
      from: '2026-11-01',
      person_import: 'Trần Văn Minh',
      person_export: 'Trần Văn Minh',
      team: 'Team 3',
    });
    expect(built.ok).toBe(true);
    expect(built.changes.map((change) => change.op)).toEqual(['update', 'create']);
    expectAccepted('chuyen-giao', built.changes);
  });

  it('Sửa giai đoạn (update) được chấp nhận', () => {
    const period = storedRow();
    const built = buildEditChange(period, { ...period, person_import: 'Lê Thị Mai' });
    expect(built.ok).toBe(true);
    expectAccepted('sua-giai-doan', built.changes);
  });

  it('Kết thúc giai đoạn (update effective_to) được chấp nhận', () => {
    const period = storedRow();
    const built = buildEndChange(period, '2026-11-30');
    expect(built.ok).toBe(true);
    expectAccepted('ket-thuc', built.changes);
  });

  it('Xóa giai đoạn (delete kèm key/expected) được chấp nhận', () => {
    const period = storedRow();
    const built = buildDeleteChange(period);
    expect(built.ok).toBe(true);
    expectAccepted('xoa', built.changes);
  });
});
