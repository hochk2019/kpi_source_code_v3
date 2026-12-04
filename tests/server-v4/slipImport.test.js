import { describe, expect, it } from 'vitest';

import { planGradeEntries } from '../../server-v4/src/modules/kpi-adjustments/slipImport.ts';
import { buildTeamTimeline } from '../../packages/domain/src/teamTimeline.js';
import { createDefaultAdjustmentSettings } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsStore.ts';
import { LEAD, ROSTER, TODAY } from './helpers/slipFixtures.js';

// kpi-adjustments-upgrade A6 (design 4.5): chấm điểm cả tổ — planGradeEntries thuần.
const TIMELINE = buildTeamTimeline(ROSTER);
const SETTINGS = createDefaultAdjustmentSettings();

const ENTRY = { staffName: 'Đặng Thu Hà', category: 'teamwork', grade: 5 };

const plan = (over = {}) => planGradeEntries({
  month: '2026-11',
  entries: [{ ...ENTRY }],
  rows: [],
  settings: SETTINGS,
  timeline: TIMELINE,
  today: TODAY,
  actor: LEAD,
  ...over,
});

// Phiếu chấm điểm sống của một người trong tháng.
const gradeRow = (over = {}) => ({
  id: 'g1',
  category: 'teamwork',
  month: '2026-11',
  staffName: 'Đặng Thu Hà',
  status: 'approved',
  quantity: 1,
  unitPoints: 5,
  totalPoints: 5,
  ...over,
});

describe('planGradeEntries — validation (design 4.5 muc 1)', () => {
  it('thang sai dinh dang: thong bao invalid_month cua 3.2', () => {
    expect(plan({ month: '11/2026' })).toEqual({ ok: false, message: 'Tháng tính điểm phải có dạng yyyy-mm.' });
    expect(plan({ month: '2026-13' })).toEqual({ ok: false, message: 'Tháng tính điểm phải có dạng yyyy-mm.' });
  });

  it('thang tuong lai: thong bao future_month cua 3.2', () => {
    expect(plan({ month: '2027-01' })).toEqual({ ok: false, message: 'Tháng tính điểm không được sau tháng hiện tại.' });
  });

  it('tieu chi khong thuoc GRADE_CATEGORIES: loi dong n', () => {
    expect(plan({ entries: [{ ...ENTRY, category: 'support_misc' }] }))
      .toEqual({ ok: false, message: 'Dòng 1: tiêu chí không hợp lệ.' });
  });

  it('so dong dem tu 1: loi o dong thu hai mang so 2', () => {
    const entries = [{ ...ENTRY }, { ...ENTRY, category: 'xyz' }];
    expect(plan({ entries })).toEqual({ ok: false, message: 'Dòng 2: tiêu chí không hợp lệ.' });
  });

  it('nhan vien khong co o trang To doi: loi kem ten da nhap', () => {
    expect(plan({ entries: [{ ...ENTRY, staffName: 'Người Lạ' }] }))
      .toEqual({ ok: false, message: 'Dòng 1: không tìm thấy nhân viên "Người Lạ" ở trang Tổ đội.' });
  });

  it('muc danh gia khong hop le: 3 hoac chu deu bi tu choi', () => {
    expect(plan({ entries: [{ ...ENTRY, grade: 3 }] }))
      .toEqual({ ok: false, message: 'Dòng 1: mức đánh giá không hợp lệ.' });
    expect(plan({ entries: [{ ...ENTRY, grade: 'x' }] }))
      .toEqual({ ok: false, message: 'Dòng 1: mức đánh giá không hợp lệ.' });
  });

  it('trung mot nguoi mot tieu chi trong cung body: Dong n trung voi dong m', () => {
    const entries = [
      { ...ENTRY },
      { ...ENTRY, staffName: 'Hà bé', grade: 10 },
    ];
    expect(plan({ entries })).toEqual({ ok: false, message: 'Dòng 2: trùng với dòng 1.' });
  });

  it('trung nhau nhung khac tieu chi thi hop le', () => {
    const entries = [
      { ...ENTRY },
      { ...ENTRY, category: 'coworker_attitude' },
    ];
    expect(plan({ entries }).ok).toBe(true);
  });
});

describe('planGradeEntries — bang hanh dong (design 4.5 muc 2)', () => {
  it('khong co phieu song + grade null: skip', () => {
    const result = plan({ entries: [{ ...ENTRY, grade: null }] });
    expect(result.ok).toBe(true);
    expect(result.actions).toEqual([{ type: 'skip' }]);
  });

  it('khong co phieu song + co muc: create voi ten chuan va to tai thang do', () => {
    const result = plan({ entries: [{ ...ENTRY, staffName: 'Hà bé', grade: 5 }] });
    expect(result.ok).toBe(true);
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0]).toMatchObject({
      type: 'create',
      staffName: 'Đặng Thu Hà',
      teamName: 'Team 1',
      category: 'teamwork',
      month: '2026-11',
      grade: 5,
    });
  });

  it('grade 0 la muc hop le: van create chu khong nham voi null', () => {
    const result = plan({ entries: [{ ...ENTRY, grade: 0 }] });
    expect(result.actions[0]).toMatchObject({ type: 'create', grade: 0 });
  });

  it('phieu song da duyet cung muc: skip', () => {
    const result = plan({ rows: [gradeRow()] });
    expect(result.actions).toEqual([{ type: 'skip' }]);
  });

  it('phieu song da duyet khac muc: update', () => {
    const result = plan({ rows: [gradeRow({ totalPoints: 10, unitPoints: 10 })] });
    expect(result.actions[0]).toMatchObject({ type: 'update', id: 'g1', grade: 5, wasPending: false });
  });

  it('phieu song cho duyet du cung muc: van update (wasPending true)', () => {
    const result = plan({ rows: [gradeRow({ status: 'pending' })] });
    expect(result.actions[0]).toMatchObject({ type: 'update', id: 'g1', grade: 5, wasPending: true });
  });

  it('phieu song + grade null: delete', () => {
    const result = plan({ entries: [{ ...ENTRY, grade: null }], rows: [gradeRow()] });
    expect(result.actions[0]).toEqual({ type: 'delete', id: 'g1' });
  });

  it('phieu bi tu choi khong tinh la song: grade moi tao create', () => {
    const result = plan({ rows: [gradeRow({ status: 'rejected' })] });
    expect(result.actions[0]).toMatchObject({ type: 'create', grade: 5 });
  });

  it('phieu thang khac khong lien quan: van create', () => {
    const result = plan({ rows: [gradeRow({ month: '2026-10' })] });
    expect(result.actions[0]).toMatchObject({ type: 'create' });
  });

  it('nhieu dong: moi dong mot hanh dong dung thu tu', () => {
    const entries = [
      { ...ENTRY, grade: null },
      { ...ENTRY, staffName: 'Nguyễn Xuân Hòa', grade: -5 },
    ];
    const result = plan({ entries });
    expect(result.ok).toBe(true);
    expect(result.actions).toHaveLength(2);
    expect(result.actions[0]).toEqual({ type: 'skip' });
    expect(result.actions[1]).toMatchObject({ type: 'create', staffName: 'Nguyễn Xuân Hòa', teamName: 'Team 1', grade: -5 });
  });
});
