import { describe, expect, it } from 'vitest';

import { buildTeamTimeline, resolveTeamMember } from '../../packages/domain/src/teamTimeline.js';
import { createDefaultAdjustmentSettings } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsStore.ts';
import {
  decideSlipStatus,
  declarationFacts,
  resolveSlipFields,
  sameDeclaration,
  slipCapabilities,
  viewerKindOf,
} from '../../server-v4/src/modules/kpi-adjustments/slipRules.ts';
import { LEAD, MANAGER, READER, ROSTER, STAFF_HA, STAFF_NOLINK, TODAY } from './helpers/slipFixtures.js';

const timeline = buildTeamTimeline(ROSTER);
const settings = createDefaultAdjustmentSettings();

const ctxOf = (actor) => ({ actor, settings, timeline, today: TODAY });

// Bat loi va tra { statusCode, code, message } de assert gon.
const catchErr = (fn) => {
  try {
    fn();
  } catch (err) {
    return { statusCode: err.statusCode, code: err.code, message: err.message };
  }
  return null;
};

describe('fixture roster (design 3.6)', () => {
  it('Hà bé la Đặng Thu Hà, Team 1 ngay 2026-11-30 va Team 2 ngay 2026-10-31', () => {
    expect(resolveTeamMember(timeline, 'Hà bé', '2026-11-30')).toMatchObject({ known: true, name: 'Đặng Thu Hà', team: 'Team 1' });
    expect(resolveTeamMember(timeline, 'Hà bé', '2026-10-31')).toMatchObject({ known: true, name: 'Đặng Thu Hà', team: 'Team 2' });
  });
});

describe('viewerKindOf', () => {
  it('null la guest', () => {
    expect(viewerKindOf(null)).toBe('guest');
  });
  it('co adjustApprove la approver', () => {
    expect(viewerKindOf(LEAD)).toBe('approver');
  });
  it('chi co adjustSubmit la submitter', () => {
    expect(viewerKindOf(STAFF_HA)).toBe('submitter');
  });
  it('khong quyen nao la reader', () => {
    expect(viewerKindOf(READER)).toBe('reader');
  });
});

describe('resolveSlipFields - 31 dong cua design 3.6', () => {
  it('dong 1: cancel_staff cho Hà bé thang 2026-11', () => {
    const f = resolveSlipFields({ optionKey: 'cancel_staff', month: '2026-11', staffName: 'Hà bé', references: ['106712345670'], note: 'x' }, ctxOf(LEAD));
    expect(f).toMatchObject({ staffName: 'Đặng Thu Hà', teamName: 'Team 1', quantity: 1, totalPoints: -1.5 });
  });
  it('dong 2: cung vay nhung thang 2026-10 thi Team 2', () => {
    const f = resolveSlipFields({ optionKey: 'cancel_staff', month: '2026-10', staffName: 'Hà bé', references: ['106712345670'], note: 'x' }, ctxOf(LEAD));
    expect(f.teamName).toBe('Team 2');
  });
  it('dong 3: hai to khai khac goc thi quantity 2 bat chap quantity 9 gui len', () => {
    const f = resolveSlipFields(
      { optionKey: 'cancel_staff', month: '2026-11', staffName: 'Hà bé', references: ['106712345670', '206712345671'], quantity: 9, note: 'x' },
      ctxOf(LEAD),
    );
    expect(f).toMatchObject({ quantity: 2, totalPoints: -3 });
  });
  it('dong 4: support_fixed khong ref, khong note van duoc', () => {
    const f = resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Nguyễn Xuân Hòa', quantity: 10 }, ctxOf(LEAD));
    expect(f).toMatchObject({ totalPoints: 0.5, references: [] });
  });
  it('dong 5: category license_support + licenseCode ZB02', () => {
    const f = resolveSlipFields({ category: 'license_support', licenseCode: 'ZB02', month: '2026-11', staffName: 'Nguyễn Xuân Hòa', quantity: 1 }, ctxOf(LEAD));
    expect(f).toMatchObject({ optionKey: 'license_zb02', licenseCode: 'ZB02', totalPoints: 2 });
  });
  it('dong 6: teamwork luon references rong', () => {
    const f = resolveSlipFields({ optionKey: 'teamwork', month: '2026-11', staffName: 'Hà bé', grade: 5, references: ['106712345670'], note: 'x' }, ctxOf(LEAD));
    expect(f).toMatchObject({ references: [], totalPoints: 5 });
  });
  it('dong 7: support_misc co mode dynamic', () => {
    const f = resolveSlipFields({ optionKey: 'support_misc', month: '2026-11', staffName: 'Hà bé', quantity: 3, note: 'Đào tạo' }, ctxOf(LEAD));
    expect(f).toMatchObject({ mode: 'dynamic', totalPoints: 0.3 });
  });
  it('dong 8: READER bi 403 forbidden', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Hà bé', quantity: 1 }, ctxOf(READER)));
    expect(e).toMatchObject({ statusCode: 403, code: 'forbidden', message: 'Bạn không có quyền thêm hoặc sửa phiếu điểm.' });
  });
  it('dong 9: loai khong co invalid_type', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'nope', month: '2026-11', staffName: 'Hà bé', quantity: 1 }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'invalid_type', message: 'Loại phiếu không hợp lệ.' });
  });
  it('dong 10: thang 2026-13 invalid_month', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-13', staffName: 'Hà bé', quantity: 1 }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'invalid_month', message: 'Tháng tính điểm phải có dạng yyyy-mm.' });
  });
  it('dong 11: thang tuong lai future_month', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2027-01', staffName: 'Hà bé', quantity: 1 }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'future_month', message: 'Tháng tính điểm không được sau tháng hiện tại.' });
  });
  it('dong 12: thang hien tai 2026-12 duoc', () => {
    const f = resolveSlipFields({ optionKey: 'support_fixed', month: '2026-12', staffName: 'Hà bé', quantity: 1 }, ctxOf(LEAD));
    expect(f.month).toBe('2026-12');
  });
  it('dong 13: STAFF_NOLINK bi 403 no_linked_member', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', quantity: 1 }, ctxOf(STAFF_NOLINK)));
    expect(e).toMatchObject({ statusCode: 403, code: 'no_linked_member', message: 'Tài khoản của bạn chưa gắn với nhân viên nào ở trang Tổ đội. Nhờ quản trị viên gắn tài khoản rồi thử lại.' });
  });
  it('dong 14: STAFF_HA khong can staffName, tu dien chinh minh', () => {
    const f = resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', quantity: 1 }, ctxOf(STAFF_HA));
    expect(f.staffName).toBe('Đặng Thu Hà');
  });
  it('dong 15: STAFF_HA viet ten goi khac Hà bé van duoc', () => {
    const f = resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Hà bé', quantity: 1 }, ctxOf(STAFF_HA));
    expect(f.staffName).toBe('Đặng Thu Hà');
  });
  it('dong 16: STAFF_HA de xuat cho nguoi khac bi 403 staff_forbidden', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Nguyễn Xuân Hòa', quantity: 1 }, ctxOf(STAFF_HA)));
    expect(e).toMatchObject({ statusCode: 403, code: 'staff_forbidden', message: 'Bạn chỉ được đề xuất phiếu cho chính mình.' });
  });
  it('dong 17: LEAD thieu staffName bi 400 staff_required', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', quantity: 1 }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'staff_required', message: 'Chọn nhân viên được cộng hoặc trừ điểm.' });
  });
  it('dong 18: nguoi la bi 400 unknown_staff kem ten', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Người Lạ', quantity: 1 }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'unknown_staff' });
    expect(e.message).toBe('Không tìm thấy nhân viên "Người Lạ" ở trang Tổ đội.');
  });
  it('dong 19: ref 5 so bi invalid_reference', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Hà bé', quantity: 1, references: ['12345'] }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'invalid_reference', message: 'Số tờ khai "12345" không hợp lệ: cần 11 hoặc 12 chữ số.' });
  });
  it('dong 20: ref co dau cach va gach duoc chuan hoa, trung nhau gom lai', () => {
    const f = resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Hà bé', quantity: 1, references: [' 1067-1234-5670 ', '106712345670'] }, ctxOf(LEAD));
    expect(f.references).toEqual(['106712345670']);
  });
  it('dong 21: 51 ref bi too_many_references', () => {
    const refs = Array.from({ length: 51 }, (_, i) => `106700000${String(i).padStart(2, '0')}`);
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Hà bé', references: refs }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'too_many_references', message: 'Mỗi phiếu gắn tối đa 50 tờ khai.' });
  });
  it('dong 22: correction_staff khong ref bi reference_required', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'correction_staff', month: '2026-11', staffName: 'Hà bé', note: 'x' }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'reference_required', message: 'Chọn ít nhất một tờ khai liên quan.' });
  });
  it('dong 23: quantity 0 bi invalid_quantity', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Hà bé', quantity: 0 }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'invalid_quantity', message: 'Số lượng phải là số nguyên từ 1 đến 1000.' });
  });
  it('dong 24: grade 3 bi invalid_grade', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'teamwork', month: '2026-11', staffName: 'Hà bé', grade: 3 }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'invalid_grade', message: 'Mức đánh giá không hợp lệ.' });
  });
  it('dong 25: tax_refund_customer quantity 1 extra 2 total 3', () => {
    const f = resolveSlipFields({ optionKey: 'tax_refund_customer', month: '2026-11', staffName: 'Hà bé', quantity: 1, extraQuantity: 2 }, ctxOf(LEAD));
    expect(f.totalPoints).toBe(3);
  });
  it('dong 26: LEAD gui totalPoints 99 bi bo qua', () => {
    const f = resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Hà bé', quantity: 1, totalPoints: 99 }, ctxOf(LEAD));
    expect(f.totalPoints).toBe(0.05);
  });
  it('dong 27: MANAGER gui totalPoints 4 duoc dung', () => {
    const f = resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Hà bé', quantity: 1, totalPoints: 4 }, ctxOf(MANAGER));
    expect(f.totalPoints).toBe(4);
  });
  it('dong 28: MANAGER gui totalPoints 20000 bi invalid_total', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Hà bé', quantity: 1, totalPoints: 20000 }, ctxOf(MANAGER)));
    expect(e).toMatchObject({ statusCode: 400, code: 'invalid_total', message: 'Tổng điểm phải trong khoảng -10000 đến 10000.' });
  });
  it('dong 29: cancel_staff khong note bi note_required', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'cancel_staff', month: '2026-11', staffName: 'Hà bé', references: ['106712345670'] }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'note_required', message: 'Nhập ghi chú: phiếu trừ điểm và Hỗ trợ khác cần ghi rõ lý do.' });
  });
  it('dong 30: support_misc khong note bi note_required', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_misc', month: '2026-11', staffName: 'Hà bé', quantity: 1 }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'note_required' });
  });
  it('dong 31: note 1001 ky tu bi note_too_long', () => {
    const e = catchErr(() => resolveSlipFields({ optionKey: 'support_fixed', month: '2026-11', staffName: 'Hà bé', quantity: 1, note: 'a'.repeat(1001) }, ctxOf(LEAD)));
    expect(e).toMatchObject({ statusCode: 400, code: 'note_too_long', message: 'Ghi chú tối đa 1000 ký tự.' });
  });
});

describe('K01 — gộp trùng tờ khai trước khi đếm và tính điểm', () => {
  const cancelCtx = { ...ctxOf(LEAD), declarationPoints: 0.8 };

  it('lặp cùng số trong danh sách: 1 tờ, total −2,3', () => {
    const f = resolveSlipFields(
      { optionKey: 'cancel_staff', month: '2026-11', staffName: 'Hà bé', references: ['106712345670', '106712345670'], note: 'x' },
      cancelCtx,
    );
    expect(f).toMatchObject({ quantity: 1, declarationPoints: 0.8, totalPoints: -2.3, references: ['106712345670'] });
  });

  it('cùng tờ dạng 11 và 12 chữ số: 1 tờ, total −2,3', () => {
    const f = resolveSlipFields(
      { optionKey: 'cancel_staff', month: '2026-11', staffName: 'Hà bé', references: ['10671234567', '106712345670'], note: 'x' },
      cancelCtx,
    );
    expect(f).toMatchObject({ quantity: 1, totalPoints: -2.3 });
    expect(f.references).toHaveLength(1);
  });

  it('hai tờ khác gốc vẫn đếm hai', () => {
    const f = resolveSlipFields(
      {
        optionKey: 'cancel_staff',
        month: '2026-11',
        staffName: 'Hà bé',
        references: ['106712345670', '206712345671'],
        note: 'x',
      },
      { ...cancelCtx, declarationPoints: 2 },
    );
    expect(f).toMatchObject({ quantity: 2, declarationPoints: 2, totalPoints: -5 });
  });
});

describe('decideSlipStatus - 9 dong cua design 3.3', () => {
  const base = { actorUsername: 'tp.minh' };
  it('dong 1: approver tao moi co hieu luc ngay', () => {
    const d = decideSlipStatus({ ...base, kind: 'approver', isCreate: true, currentStatus: null, autoApprove: { enabled: false, updatedBy: null, note: null } });
    expect(d).toMatchObject({ status: 'approved', changed: true, statusActor: 'tp.minh', statusDetail: 'Người duyệt nhập, có hiệu lực ngay' });
  });
  it('dong 2: submitter tao moi auto off thi pending', () => {
    const d = decideSlipStatus({ kind: 'submitter', isCreate: true, currentStatus: null, actorUsername: 'ha.dt', autoApprove: { enabled: false, updatedBy: null, note: null } });
    expect(d).toMatchObject({ status: 'pending', changed: true, statusActor: 'ha.dt', statusDetail: '' });
  });
  it('dong 3: submitter tao moi auto on thi approved boi nguoi bat auto', () => {
    const d = decideSlipStatus({ kind: 'submitter', isCreate: true, currentStatus: null, actorUsername: 'ha.dt', autoApprove: { enabled: true, updatedBy: 'ql.an', note: null } });
    expect(d).toMatchObject({ status: 'approved', statusActor: 'ql.an', statusDetail: 'Duyệt tự động' });
  });
  it('dong 3b: auto on co note thi detail kem note', () => {
    const d = decideSlipStatus({ kind: 'submitter', isCreate: true, currentStatus: null, actorUsername: 'ha.dt', autoApprove: { enabled: true, updatedBy: 'ql.an', note: 'dot thi diem' } });
    expect(d.statusDetail).toBe('Duyệt tự động: dot thi diem');
  });
  it('dong 3c: auto on khong updatedBy thi actor la auto-approve', () => {
    const d = decideSlipStatus({ kind: 'submitter', isCreate: true, currentStatus: null, actorUsername: 'ha.dt', autoApprove: { enabled: true, updatedBy: null, note: null } });
    expect(d.statusActor).toBe('auto-approve');
  });
  it('dong 4: approver sua phieu approved giu nguyen, khong doi', () => {
    const d = decideSlipStatus({ ...base, kind: 'approver', isCreate: false, currentStatus: 'approved', autoApprove: { enabled: false, updatedBy: null, note: null } });
    expect(d).toMatchObject({ status: 'approved', changed: false });
  });
  it('dong 5: approver sua phieu pending giu nguyen, khong doi', () => {
    const d = decideSlipStatus({ ...base, kind: 'approver', isCreate: false, currentStatus: 'pending', autoApprove: { enabled: false, updatedBy: null, note: null } });
    expect(d).toMatchObject({ status: 'pending', changed: false });
  });
  it('dong 6: approver sua phieu rejected thanh approved', () => {
    const d = decideSlipStatus({ ...base, kind: 'approver', isCreate: false, currentStatus: 'rejected', autoApprove: { enabled: false, updatedBy: null, note: null } });
    expect(d).toMatchObject({ status: 'approved', changed: true, statusActor: 'tp.minh', statusDetail: 'Người duyệt sửa, có hiệu lực ngay' });
  });
  it('dong 7: submitter sua phieu pending giu nguyen', () => {
    const d = decideSlipStatus({ kind: 'submitter', isCreate: false, currentStatus: 'pending', actorUsername: 'ha.dt', autoApprove: { enabled: false, updatedBy: null, note: null } });
    expect(d).toMatchObject({ status: 'pending', changed: false });
  });
  it('dong 8: submitter sua phieu rejected auto off thi pending gui lai', () => {
    const d = decideSlipStatus({ kind: 'submitter', isCreate: false, currentStatus: 'rejected', actorUsername: 'ha.dt', autoApprove: { enabled: false, updatedBy: null, note: null } });
    expect(d).toMatchObject({ status: 'pending', changed: true, statusActor: 'ha.dt', statusDetail: 'Gửi lại sau khi bị từ chối' });
  });
  it('dong 9: submitter sua phieu rejected auto on thi approved tu dong', () => {
    const d = decideSlipStatus({ kind: 'submitter', isCreate: false, currentStatus: 'rejected', actorUsername: 'ha.dt', autoApprove: { enabled: true, updatedBy: 'ql.an', note: null } });
    expect(d).toMatchObject({ status: 'approved', changed: true, statusActor: 'ql.an', statusDetail: 'Duyệt tự động' });
  });
});

describe('slipCapabilities - tung o cua design 3.4', () => {
  const slipOf = (status, createdBy) => ({ status, createdBy });
  it('approver tren phieu approved cua minh: edit, delete, khong decide', () => {
    expect(slipCapabilities(slipOf('approved', 'tp.minh'), LEAD)).toEqual({ edit: true, delete: true, decide: false });
  });
  it('approver tren phieu approved cua nguoi khac: edit, delete, khong decide', () => {
    expect(slipCapabilities(slipOf('approved', 'ha.dt'), LEAD)).toEqual({ edit: true, delete: true, decide: false });
  });
  it('approver tren phieu pending cua minh: khong edit, delete, khong decide', () => {
    expect(slipCapabilities(slipOf('pending', 'tp.minh'), LEAD)).toEqual({ edit: false, delete: true, decide: false });
  });
  it('approver tren phieu pending cua nguoi khac: khong edit, delete, decide', () => {
    expect(slipCapabilities(slipOf('pending', 'ha.dt'), LEAD)).toEqual({ edit: false, delete: true, decide: true });
  });
  it('approver tren phieu rejected cua minh: edit, delete, khong decide', () => {
    expect(slipCapabilities(slipOf('rejected', 'tp.minh'), LEAD)).toEqual({ edit: true, delete: true, decide: false });
  });
  it('approver tren phieu rejected cua nguoi khac: edit, delete, khong decide', () => {
    expect(slipCapabilities(slipOf('rejected', 'ha.dt'), LEAD)).toEqual({ edit: true, delete: true, decide: false });
  });
  it('submitter tren phieu pending cua minh: edit, delete, khong decide', () => {
    expect(slipCapabilities(slipOf('pending', 'ha.dt'), STAFF_HA)).toEqual({ edit: true, delete: true, decide: false });
  });
  it('submitter tren phieu rejected cua minh: edit, delete, khong decide', () => {
    expect(slipCapabilities(slipOf('rejected', 'ha.dt'), STAFF_HA)).toEqual({ edit: true, delete: true, decide: false });
  });
  it('submitter tren phieu approved cua minh: khong gi ca', () => {
    expect(slipCapabilities(slipOf('approved', 'ha.dt'), STAFF_HA)).toEqual({ edit: false, delete: false, decide: false });
  });
  it('submitter tren phieu pending cua nguoi khac: khong gi ca', () => {
    expect(slipCapabilities(slipOf('pending', 'hoa.nx'), STAFF_HA)).toEqual({ edit: false, delete: false, decide: false });
  });
  it('submitter tren phieu rejected cua nguoi khac: khong gi ca', () => {
    expect(slipCapabilities(slipOf('rejected', 'hoa.nx'), STAFF_HA)).toEqual({ edit: false, delete: false, decide: false });
  });
  it('submitter tren phieu approved cua nguoi khac: khong gi ca', () => {
    expect(slipCapabilities(slipOf('approved', 'hoa.nx'), STAFF_HA)).toEqual({ edit: false, delete: false, decide: false });
  });
  it('reader khong quyen gi', () => {
    expect(slipCapabilities(slipOf('pending', 'ha.dt'), READER)).toEqual({ edit: false, delete: false, decide: false });
  });
  it('guest null khong quyen gi', () => {
    expect(slipCapabilities(slipOf('pending', 'ha.dt'), null)).toEqual({ edit: false, delete: false, decide: false });
  });
});

describe('sameDeclaration va declarationFacts (design 4.3)', () => {
  it('cac cap so cung 11 so dau la cung mot to khai', () => {
    expect(sameDeclaration('106712345670', '10671234567')).toBe(true);
    expect(sameDeclaration('106712345670', '106712345671')).toBe(true);
    expect(sameDeclaration('10671234567', '10671234568')).toBe(false);
    expect(sameDeclaration('12345', '12345')).toBe(false);
    expect(sameDeclaration('1067-1234-5670', ' 106712345670 ')).toBe(true);
  });
  it('declarationFacts lay dung truong tu nhieu ten cot', () => {
    const row = { so_tk: '10671234567', so_tk_full: '106712345670', cong_ty: 'Công ty A', mst: '0106031470', nhan_vien: 'Hà bé', date: '2026-11-05', deleted_at: null };
    expect(declarationFacts(row)).toEqual({ soTk: '106712345670', company: 'Công ty A', mst: '0106031470', staffRaw: 'Hà bé', date: '2026-11-05', deleted: false });
  });
  it('declarationFacts fallback ten cot khac va danh dau da xoa', () => {
    const row = { so_tk: '10671234567', company: 'Công ty B', ma_so_thue: '0106031471', staff: 'Hòa', date: '05/11/2026', deleted_at: '2026-11-06T00:00:00Z' };
    const facts = declarationFacts(row);
    expect(facts).toMatchObject({ soTk: '10671234567', company: 'Công ty B', mst: '0106031471', staffRaw: 'Hòa', date: '', deleted: true });
  });
});
