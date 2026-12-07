import { describe, expect, it } from 'vitest';

import { classifyReapply } from '../../server-v4/src/modules/mst-assignments/mstReapplyPlan.ts';

// mst-assignment-periods C1 (design 4.7): phân lớp tờ khai cho re-apply — luật nào khớp trước thắng
// theo thứ tự unchanged → skippedNoAssignee → skippedReviewed → skippedManual → willChange.
// Giai đoạn P2 của MST 0999000011: 2026-07-01..'' nhập "Lê Thị Mai" tổ "Tổ 2" (không có người xuất).
const P2 = {
  mst: '0999000011',
  effective_from: '2026-07-01',
  effective_to: '',
  person_import: 'Lê Thị Mai',
  person_export: '',
  team: 'Tổ 2',
};
const ROSTER = [{ full_name: 'Lê Thị Mai', team_name: 'Tổ 2' }];
const periodsByMst = new Map([['0999000011', [P2]]]);

const candidate = (overrides = {}) => ({
  id: 'd-1',
  declaration_no: '10512345678',
  branch_code: '01',
  tax_code: '0999000011',
  declared_at: '2026-07-20',
  is_export: false,
  staff: 'Nguyễn Thị Hương',
  team: 'Tổ 1',
  reviewed: false,
  staff_edited_by_hand: false,
  ...overrides,
});

describe('classifyReapply (mst-assignment-periods C1)', () => {
  it('tờ khai nhập trong giai đoạn, staff khác người của giai đoạn: willChange, after là người và tổ của giai đoạn', () => {
    const plan = classifyReapply([candidate()], periodsByMst, ROSTER);

    expect(plan.total).toBe(1);
    expect(plan.willChange).toBe(1);
    expect(plan.unchanged).toBe(0);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0]).toMatchObject({
      id: 'd-1',
      key: '10512345678_01',
      mst: '0999000011',
      beforeStaff: 'Nguyễn Thị Hương',
      afterStaff: 'Lê Thị Mai',
      beforeTeam: 'Tổ 1',
      afterTeam: 'Tổ 2',
    });
  });

  it('staff đã khớp người của giai đoạn (khác hoa thường, khớp sau normalizePersonName): unchanged', () => {
    const plan = classifyReapply([candidate({ staff: 'lê thị mai' })], periodsByMst, ROSTER);

    expect(plan.unchanged).toBe(1);
    expect(plan.willChange).toBe(0);
    expect(plan.changes).toEqual([]);
  });

  it('staff đang rỗng mà giai đoạn có người: willChange (ghđ chỉ ghi đè, không bao giờ xóa tên)', () => {
    const plan = classifyReapply([candidate({ staff: '', team: '' })], periodsByMst, ROSTER);

    expect(plan.willChange).toBe(1);
    expect(plan.changes[0].beforeStaff).toBe('');
    expect(plan.changes[0].afterStaff).toBe('Lê Thị Mai');
  });

  it('tờ khai xuất mà giai đoạn không có người xuất: skippedNoAssignee', () => {
    const plan = classifyReapply([candidate({ is_export: true, staff: 'Ai đó' })], periodsByMst, ROSTER);

    expect(plan.skippedNoAssignee).toBe(1);
    expect(plan.willChange).toBe(0);
  });

  it('ngày khai ngoài mọi giai đoạn: skippedNoAssignee', () => {
    const plan = classifyReapply([candidate({ declared_at: '2020-01-01', staff: 'Ai đó' })], periodsByMst, ROSTER);

    expect(plan.skippedNoAssignee).toBe(1);
    expect(plan.willChange).toBe(0);
  });

  it('MST không có giai đoạn nào: skippedNoAssignee', () => {
    const plan = classifyReapply([candidate({ tax_code: '0999000019', staff: 'Ai đó' })], periodsByMst, ROSTER);

    expect(plan.skippedNoAssignee).toBe(1);
  });

  it('tờ khai đã duyệt: skippedReviewed', () => {
    const plan = classifyReapply([candidate({ reviewed: true })], periodsByMst, ROSTER);

    expect(plan.skippedReviewed).toBe(1);
    expect(plan.willChange).toBe(0);
  });

  it('tờ khai đã sửa tay nhân viên: skippedManual', () => {
    const plan = classifyReapply([candidate({ staff_edited_by_hand: true })], periodsByMst, ROSTER);

    expect(plan.skippedManual).toBe(1);
    expect(plan.willChange).toBe(0);
  });

  it('vừa đã duyệt vừa sửa tay: skippedReviewed thắng (đứng trước trong thứ tự)', () => {
    const plan = classifyReapply([candidate({ reviewed: true, staff_edited_by_hand: true })], periodsByMst, ROSTER);

    expect(plan.skippedReviewed).toBe(1);
    expect(plan.skippedManual).toBe(0);
  });

  it('đã duyệt nhưng staff đã khớp giai đoạn: unchanged thắng (xét đầu tiên, không có gì để đổi)', () => {
    const plan = classifyReapply([candidate({ staff: 'Lê Thị Mai', reviewed: true })], periodsByMst, ROSTER);

    expect(plan.unchanged).toBe(1);
    expect(plan.skippedReviewed).toBe(0);
  });

  it('cả staff lẫn người giai đoạn đều rỗng: unchanged (hai bên rỗng tính bằng nhau)', () => {
    const plan = classifyReapply([candidate({ is_export: true, staff: '' })], periodsByMst, ROSTER);

    expect(plan.unchanged).toBe(1);
    expect(plan.skippedNoAssignee).toBe(0);
  });

  it('60 tờ khai willChange: samples có đúng 50 mục đầu, đủ trường của design 4.7', () => {
    const candidates = Array.from({ length: 60 }, (_, index) =>
      candidate({ id: `d-${index}`, declaration_no: `105123456${`${index}`.padStart(2, '0')}` }),
    );
    const plan = classifyReapply(candidates, periodsByMst, ROSTER);

    expect(plan.total).toBe(60);
    expect(plan.willChange).toBe(60);
    expect(plan.changes).toHaveLength(60);
    expect(plan.samples).toHaveLength(50);
    expect(plan.samples[0]).toEqual({
      so_tk: '10512345600',
      date: '2026-07-20',
      isExport: false,
      currentStaff: 'Nguyễn Thị Hương',
      nextStaff: 'Lê Thị Mai',
      currentTeam: 'Tổ 1',
      nextTeam: 'Tổ 2',
      editedByHand: false,
    });
    expect(plan.samples[49].so_tk).toBe('10512345649');
  });

  it('đếm total gồm mọi lớp cộng lại', () => {
    const plan = classifyReapply(
      [
        candidate({ id: 'd-1' }),
        candidate({ id: 'd-2', staff: 'lê thị mai' }),
        candidate({ id: 'd-3', is_export: true, staff: 'Ai đó' }),
        candidate({ id: 'd-4', reviewed: true }),
        candidate({ id: 'd-5', staff_edited_by_hand: true }),
      ],
      periodsByMst,
      ROSTER,
    );

    expect(plan).toMatchObject({ total: 5, willChange: 1, unchanged: 1, skippedNoAssignee: 1, skippedReviewed: 1, skippedManual: 1 });
  });
});

// Ca MST 2301030548 (cng: reapply bỏ qua 20 tờ "đã sửa tay" do màn hình gán cũ ghi manual_patch):
// người dùng chủ động chọn ghi đè thì tờ đã sửa tay vào willChange; tờ đã duyệt vẫn không bao giờ đổi.
describe('classifyReapply với includeManual (ghi đè tờ đã sửa tay)', () => {
  it('mặc định (không truyền tùy chọn): tờ sửa tay vẫn bị bỏ qua, manualOverridden = 0', () => {
    const plan = classifyReapply([candidate({ staff_edited_by_hand: true })], periodsByMst, ROSTER);

    expect(plan).toMatchObject({ willChange: 0, skippedManual: 1, manualOverridden: 0 });
  });

  it('includeManual: tờ sửa tay vào willChange, đếm ở manualOverridden, skippedManual = 0', () => {
    const plan = classifyReapply([candidate({ staff_edited_by_hand: true })], periodsByMst, ROSTER, {
      includeManual: true,
    });

    expect(plan).toMatchObject({ willChange: 1, skippedManual: 0, manualOverridden: 1 });
    expect(plan.changes[0]).toMatchObject({ id: 'd-1', afterStaff: 'Lê Thị Mai', editedByHand: true });
    expect(plan.samples[0].editedByHand).toBe(true);
  });

  it('includeManual: tờ thường trong willChange có editedByHand = false và không tính vào manualOverridden', () => {
    const plan = classifyReapply([candidate()], periodsByMst, ROSTER, { includeManual: true });

    expect(plan).toMatchObject({ willChange: 1, manualOverridden: 0 });
    expect(plan.samples[0].editedByHand).toBe(false);
  });

  it('includeManual: tờ vừa đã duyệt vừa sửa tay vẫn là skippedReviewed', () => {
    const plan = classifyReapply([candidate({ reviewed: true, staff_edited_by_hand: true })], periodsByMst, ROSTER, {
      includeManual: true,
    });

    expect(plan).toMatchObject({ willChange: 0, skippedReviewed: 1, manualOverridden: 0 });
  });

  it('includeManual: tờ sửa tay mà giai đoạn không có người vẫn là skippedNoAssignee (không bao giờ xóa tên)', () => {
    const plan = classifyReapply(
      [candidate({ is_export: true, staff: 'Bảo', staff_edited_by_hand: true })],
      periodsByMst,
      ROSTER,
      { includeManual: true },
    );

    expect(plan).toMatchObject({ willChange: 0, skippedNoAssignee: 1, manualOverridden: 0 });
  });
});

// ecus-operator-attribution C3 (design 5.6): to da chot nguoi lam (actual/auto) khong bao gio bi
// re-apply ghi de; lop skippedOperatorDecision xet sau skippedReviewed, truoc skippedManual.
describe('classifyReapply: to da chot nguoi lam (ecus-operator-attribution C3)', () => {
  it('operator_decided va se doi: skippedOperatorDecision 1, willChange 0', () => {
    const plan = classifyReapply([candidate({ operator_decided: true })], periodsByMst, ROSTER);
    expect(plan.skippedOperatorDecision).toBe(1);
    expect(plan.willChange).toBe(0);
    expect(plan.changes).toEqual([]);
  });

  it('includeManual: true khong anh huong — van skippedOperatorDecision', () => {
    const plan = classifyReapply([candidate({ operator_decided: true, staff_edited_by_hand: true })], periodsByMst, ROSTER, { includeManual: true });
    expect(plan.skippedOperatorDecision).toBe(1);
    expect(plan.willChange).toBe(0);
    expect(plan.skippedManual).toBe(0);
    expect(plan.manualOverridden).toBe(0);
  });

  it('da duyet va da chot: skippedReviewed', () => {
    const plan = classifyReapply([candidate({ operator_decided: true, reviewed: true })], periodsByMst, ROSTER);
    expect(plan.skippedReviewed).toBe(1);
    expect(plan.skippedOperatorDecision).toBe(0);
  });

  it('khong doi va da chot: unchanged', () => {
    const plan = classifyReapply([candidate({ operator_decided: true, staff: 'Lê Thị Mai', team: 'Tổ 2' })], periodsByMst, ROSTER);
    expect(plan.unchanged).toBe(1);
    expect(plan.skippedOperatorDecision).toBe(0);
  });

  it('chua chot: dem skippedOperatorDecision la 0', () => {
    const plan = classifyReapply([candidate()], periodsByMst, ROSTER);
    expect(plan.skippedOperatorDecision).toBe(0);
    expect(plan.willChange).toBe(1);
  });
});
