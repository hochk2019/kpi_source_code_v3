import { describe, expect, it, vi } from 'vitest';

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

// kpi-adjustments-upgrade A7 (design 4.6): nhap tu Excel — planImportRows thuan.
import { planImportRows } from '../../server-v4/src/modules/kpi-adjustments/slipImport.ts';

const STAFF_HA_FIXTURE = { username: 'nv.ha', role: 'staff', name: 'nv.ha', permissions: { adjustSubmit: true }, memberId: null, memberName: 'Đặng Thu Hà', teamId: null, teamName: null };

const importPlan = (rows, over = {}) => planImportRows({
  rows,
  existing: [],
  settings: SETTINGS,
  timeline: TIMELINE,
  today: TODAY,
  actor: LEAD,
  ...over,
});

const CANCEL_ROW = { row: 1, staff: 'Đặng Thu Hà', type: 'Huỷ tờ khai (do lỗi nhân viên)', month: '11/2026', declarations: '12345678901', quantity: '1', note: 'Khai sai mã hàng' };
const GRADE_ROW = { row: 1, staff: 'Đặng Thu Hà', type: 'Tinh thần hoạt động nhóm', month: '11/2026', grade: '5' };

describe('planImportRows — luat 1: nhan dien loai phieu', () => {
  it('fullLabel day du co dau khop chinh xac', () => {
    const result = importPlan([CANCEL_ROW]);
    expect(result.rows[0]).toMatchObject({ ok: true, fullLabel: 'Huỷ tờ khai (do lỗi nhân viên)' });
  });

  it('khop khong dau, viet thuong, khoang trang don', () => {
    const result = importPlan([{ ...CANCEL_ROW, type: '  huy   to khai  (do loi nhan vien) ' }]);
    expect(result.rows[0].ok).toBe(true);
    expect(result.rows[0].fullLabel).toBe('Huỷ tờ khai (do lỗi nhân viên)');
  });

  it('khop qua optionKey', () => {
    const result = importPlan([{ ...GRADE_ROW, type: 'teamwork' }]);
    expect(result.rows[0].ok).toBe(true);
  });

  it('khong nhan ra: thong bao kem gia tri da go', () => {
    const result = importPlan([{ ...CANCEL_ROW, type: 'loại lạ' }]);
    expect(result.rows[0]).toMatchObject({ ok: false, message: 'Không nhận ra loại phiếu "loại lạ".', fields: null });
  });
});

describe('planImportRows — luat 2: ba dang thang', () => {
  it.each([
    ['11/2026', '2026-11'],
    ['1/2026', '2026-01'],
    ['2026-11', '2026-11'],
  ])('thang %s chuan hoa thanh %s', (typed, expected) => {
    const result = importPlan([{ ...GRADE_ROW, month: typed }]);
    expect(result.rows[0].ok).toBe(true);
    expect(result.rows[0].fields.month).toBe(expected);
  });

  it('thang sai dang: thong bao rieng cua import', () => {
    const result = importPlan([{ ...GRADE_ROW, month: '2026/11' }]);
    expect(result.rows[0]).toMatchObject({ ok: false, message: 'Tháng phải có dạng mm/yyyy.' });
  });
});

describe('planImportRows — luat 3 va 4: tach to khai va phan tich so', () => {
  it('to khai tach tren dau phay, cham phay, khoang trang va xuong dong', () => {
    const result = importPlan([{ ...CANCEL_ROW, declarations: '11111111111, 22222222222;33333333333\n44444444444' }]);
    expect(result.rows[0].ok).toBe(true);
    expect(result.rows[0].fields.references).toEqual(['11111111111', '22222222222', '33333333333', '44444444444']);
  });

  // Luu y nghiep vu: phieu gan to khai thi so luong = so to khai (resolveSlipFields),
  // nen luat phan tich so duoc thu tren loai khong gan to khai (support_misc).
  const MISC_ROW = { row: 1, staff: 'Đặng Thu Hà', type: 'Hỗ trợ (hỗ trợ khác)', month: '11/2026', quantity: '2', note: 'Chạy giấy tờ' };

  it('so luong co dau phay thap phan duoc doi thanh cham', () => {
    const result = importPlan([{ ...MISC_ROW, quantity: '2,0' }]);
    expect(result.rows[0].ok).toBe(true);
    expect(result.rows[0].fields.quantity).toBe(2);
  });

  it('phieu gan to khai: so luong bang so to khai du o quantity trong', () => {
    const result = importPlan([{ ...CANCEL_ROW, quantity: '' }]);
    expect(result.rows[0].ok).toBe(true);
    expect(result.rows[0].fields.quantity).toBe(1);
  });

  it('o trong nghia la khong dua vao: loai khong to khai thieu so luong thi loi', () => {
    const result = importPlan([{ ...MISC_ROW, quantity: '' }]);
    expect(result.rows[0].ok).toBe(false);
  });
});

describe('planImportRows — luat 5: nguoi de xuat de trong ten', () => {
  it('o staff trong cua submitter nghia la chinh ho', () => {
    const result = importPlan([{ ...GRADE_ROW, staff: '' }], { actor: STAFF_HA_FIXTURE });
    expect(result.rows[0]).toMatchObject({ ok: true, staffName: 'Đặng Thu Hà' });
  });
});

describe('planImportRows — luat 6: loi cua resolveSlipFields thanh message', () => {
  it('loai can to khai ma khong co: loi nghiep vu hien nguyen', () => {
    const result = importPlan([{ ...CANCEL_ROW, declarations: '' }]);
    expect(result.rows[0].ok).toBe(false);
    expect(result.rows[0].message).not.toBe('Hợp lệ');
    expect(result.rows[0].fields).toBeNull();
  });
});

describe('planImportRows — luat 7: trung lap', () => {
  const existingGrade = { id: 'x1', category: 'teamwork', month: '2026-11', staffName: 'Đặng Thu Hà', status: 'approved', references: [] };
  const existingCancel = { id: 'x2', category: 'cancel_staff', month: '2026-11', staffName: 'Nguyễn Xuân Hòa', status: 'pending', references: ['12345678901'] };

  it('cham diem trung phieu song cung nguoi thang tieu chi', () => {
    const result = importPlan([GRADE_ROW], { existing: [existingGrade] });
    expect(result.rows[0]).toMatchObject({ ok: false, message: 'Đặng Thu Hà đã có phiếu "Tinh thần hoạt động nhóm" của tháng 11/2026.' });
  });

  it('cham diem trung trong chinh file: dong sau bao trung dong truoc', () => {
    const result = importPlan([GRADE_ROW, { ...GRADE_ROW, row: 2 }]);
    expect(result.rows[0].ok).toBe(true);
    expect(result.rows[1]).toMatchObject({ ok: false, message: 'Trùng với dòng 1 trong file.' });
  });

  it('so luong trung to khai cung loai: kem trang thai cho duyet', () => {
    const result = importPlan([CANCEL_ROW], { existing: [existingCancel] });
    expect(result.rows[0]).toMatchObject({ ok: false, message: 'Tờ khai 12345678901 đã có phiếu cùng loại (chờ duyệt).' });
  });

  it('so luong trung to khai voi phieu da duyet: kem trang thai da duyet', () => {
    const result = importPlan([CANCEL_ROW], { existing: [{ ...existingCancel, status: 'approved' }] });
    expect(result.rows[0].message).toBe('Tờ khai 12345678901 đã có phiếu cùng loại (đã duyệt).');
  });

  it('so luong trung trong chinh file: dong sau bao trung dong truoc', () => {
    const result = importPlan([CANCEL_ROW, { ...CANCEL_ROW, row: 2, staff: 'Nguyễn Xuân Hòa' }]);
    expect(result.rows[1]).toMatchObject({ ok: false, message: 'Trùng với dòng 1 trong file.' });
  });

  it('phieu bi tu choi khong chan: van hop le', () => {
    const result = importPlan([GRADE_ROW], { existing: [{ ...existingGrade, status: 'rejected' }] });
    expect(result.rows[0].ok).toBe(true);
  });

  it('cung to khai nhung khac loai phieu: khong trung', () => {
    const result = importPlan([{ ...CANCEL_ROW, type: 'Huỷ tờ khai (do lỗi khách hàng)' }], { existing: [existingCancel] });
    expect(result.rows[0].ok).toBe(true);
  });
});

describe('planImportRows — K01: canh bao to trung trong o Excel', () => {
  it('lap cung so trong o: diem -2,3 va thong bao so to trung', () => {
    const spikes = vi.fn(() => 0.8);
    const result = importPlan(
      [{ ...CANCEL_ROW, row: 5, declarations: '106712345670, 106712345670', staff: 'Hà bé' }],
      { declarationPointsFor: spikes },
    );
    expect(result.rows[0]).toMatchObject({ ok: true, row: 5, totalPoints: -2.3 });
    expect(result.rows[0].fields).toMatchObject({ quantity: 1, declarationPoints: 0.8 });
    expect(result.rows[0].message).toMatch(/lặp trong ô/i);
    expect(result.rows[0].message).toContain('106712345670');
  });
});

describe('planImportRows — luat 8: thong bao dong hop le', () => {
  it('ten go dung ten chinh: Hop le', () => {
    const result = importPlan([GRADE_ROW]);
    expect(result.rows[0]).toMatchObject({ ok: true, message: 'Hợp lệ', staffName: 'Đặng Thu Hà' });
  });

  it('go bi danh: thong bao nhan dien kem ten chinh', () => {
    const result = importPlan([{ ...GRADE_ROW, staff: 'Hà bé' }]);
    expect(result.rows[0]).toMatchObject({ ok: true, message: 'Tên "Hà bé" được nhận là Đặng Thu Hà.', staffName: 'Đặng Thu Hà' });
  });

  it('file hon hop: dem valid invalid dung', () => {
    const result = importPlan([
      GRADE_ROW,
      { ...CANCEL_ROW, row: 2 },
      { ...GRADE_ROW, row: 3, type: 'lạ' },
    ]);
    expect(result.valid).toBe(2);
    expect(result.invalid).toBe(1);
    expect(result.rows).toHaveLength(3);
  });
});
