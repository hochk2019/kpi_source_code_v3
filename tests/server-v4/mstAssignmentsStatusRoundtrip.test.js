import { describe, expect, it, vi } from 'vitest';

import { MstAssignmentsRepository } from '../../server-v4/src/modules/mst-assignments/MstAssignmentsRepository.ts';

// cng-dezs: GET /api/v4/mst-assignments phải trả status đúng nguyên văn trong kho —
// viết thường hoặc bịa trạng thái tiếng Anh làm client dùng dữ liệu GET ghi ngược lại ăn 409 mst_row_stale.
describe('MstAssignmentsRepository — status round-trip nguyên vẹn (cng-dezs)', () => {
  const createRepository = (rows) => {
    const reader = { readMstAssignmentRows: vi.fn(async () => rows) };
    return new MstAssignmentsRepository(reader);
  };

  const baseRow = {
    mst: '0999000011',
    company: 'Công ty Test',
    person_import: 'Nguyễn Thị Hương',
    person_export: 'Trần Văn Minh',
    team: 'Tổ 1',
    effective_from: '2026-01-01',
    effective_to: '2026-06-30',
  };

  it('giữ nguyên status tiếng Việt viết hoa như trong kho, không viết thường', async () => {
    const repository = createRepository([{ ...baseRow, status: 'Đã gán nhân viên' }]);

    const items = await repository.listAssignments();

    expect(items).toHaveLength(1);
    expect(items[0].status).toBe('Đã gán nhân viên');
  });

  it('giữ nguyên status "Chưa gán nhân viên"', async () => {
    const repository = createRepository([{ ...baseRow, status: 'Chưa gán nhân viên' }]);

    const items = await repository.listAssignments();

    expect(items[0].status).toBe('Chưa gán nhân viên');
  });

  it('status rỗng trong kho thì trả rỗng — không bịa token tiếng Anh', async () => {
    const repository = createRepository([{ ...baseRow, status: '' }]);

    const items = await repository.listAssignments();

    expect(items[0].status).toBe('');
  });

  it('status rỗng khi đã có người phụ trách cũng trả rỗng — không bịa "assigned"', async () => {
    const repository = createRepository([{ ...baseRow, status: '', person_import: 'A', person_export: 'B' }]);

    const items = await repository.listAssignments();

    expect(items[0].status).toBe('');
  });

  it('vẫn trim khoảng trắng thừa hai đầu như đường ghi', async () => {
    const repository = createRepository([{ ...baseRow, status: '  Đã gán nhân viên  ' }]);

    const items = await repository.listAssignments();

    expect(items[0].status).toBe('Đã gán nhân viên');
  });
});
