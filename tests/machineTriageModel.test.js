import { describe, expect, it } from 'vitest';
import { gapFixable, groupTriage, ownersAfterGapFix } from '../src/components/ecus-machines/model/machineTriageModel.js';

const owner = (staffName, effectiveFrom, effectiveTo = '', id = '1') => ({ id, pcName: 'X', staffName, effectiveFrom, effectiveTo });

describe('ownersAfterGapFix (spec agency-machine-triage L3)', () => {
  it('extend: giai đoạn sớm nhất của đúng người đó được mở về từ đầu, các giai đoạn khác giữ nguyên', () => {
    const owners = [owner('Nguyễn Văn Học', '2026-01-01', '', '2')];
    expect(ownersAfterGapFix(owners, { fix: 'extend', owner: 'Nguyễn Văn Học', ownerFrom: '2026-01-01' })).toEqual([
      { staffName: 'Nguyễn Văn Học', effectiveFrom: '', effectiveTo: '' },
    ]);
  });

  it('previous: thêm người đứng tên từ đầu đến hôm trước ngày bắt đầu, xếp theo thời gian', () => {
    const owners = [owner('Nguyễn Thị Thu Hà', '2026-10-01', '', '5')];
    expect(ownersAfterGapFix(owners, { fix: 'previous', owner: 'Nguyễn Thị Thu Hà', ownerFrom: '2026-10-01', topName: 'Hà My', previousTo: '2026-09-30' })).toEqual([
      { staffName: 'Hà My', effectiveFrom: '', effectiveTo: '2026-09-30' },
      { staffName: 'Nguyễn Thị Thu Hà', effectiveFrom: '2026-10-01', effectiveTo: '' },
    ]);
  });

  it('nhiều giai đoạn: chỉ đụng giai đoạn sớm nhất', () => {
    const owners = [owner('B', '2026-06-01', '', '2'), owner('A', '2026-01-01', '2026-05-31', '1')];
    expect(ownersAfterGapFix(owners, { fix: 'extend', owner: 'A', ownerFrom: '2026-01-01' })).toEqual([
      { staffName: 'A', effectiveFrom: '', effectiveTo: '2026-05-31' },
      { staffName: 'B', effectiveFrom: '2026-06-01', effectiveTo: '' },
    ]);
  });

  it('không nối được: cần người xem, dữ liệu đã đổi (người/ngày sớm nhất khác), hoặc đã từ đầu', () => {
    const owners = [owner('A', '2026-01-01')];
    expect(ownersAfterGapFix(owners, { fix: 'review', owner: 'A', ownerFrom: '2026-01-01' })).toBeNull();
    expect(ownersAfterGapFix(owners, { fix: 'extend', owner: 'B', ownerFrom: '2026-01-01' })).toBeNull();
    expect(ownersAfterGapFix(owners, { fix: 'extend', owner: 'A', ownerFrom: '2026-02-01' })).toBeNull();
    expect(ownersAfterGapFix([owner('A', '')], { fix: 'extend', owner: 'A', ownerFrom: '' })).toBeNull();
    expect(gapFixable({ fix: 'extend', ownerFrom: '2026-01-01' })).toBe(true);
    expect(gapFixable({ fix: 'review', ownerFrom: '2026-01-01' })).toBe(false);
  });
});

describe('groupTriage', () => {
  it('chia máy theo nhóm, cộng số tờ; máy ngoài chắc chắn = đại lý + doanh nghiệp', () => {
    const m = (pc, bucket, declarations) => ({ pc, bucket, declarations });
    const groups = groupTriage([m('A', 'agency', 10), m('B', 'customer', 5), m('C', 'name', 3), m('D', 'review', 2), m('E', 'empty', 0), m('F', 'agency', 1)]);
    expect(groups.agency.map((x) => x.pc)).toEqual(['A', 'F']);
    expect(groups.totals).toEqual({ machines: 6, declarations: 21, sure: 3, sureDeclarations: 16, review: 2, empty: 1 });
  });
});
