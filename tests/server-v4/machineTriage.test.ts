import { describe, expect, it } from 'vitest';

import { classifyMachine, planOwnerGap } from '../../server-v4/src/modules/ecus-operators/machineTriage.ts';

const evidence = (over: Record<string, unknown> = {}) => ({
  pc: 'DESKTOP-88R0NGJ', declarations: 91, taxCodes: 1, xmlPct: 100, localPct: 0, lastDate: '2026-09-14',
  companies: [{ mst: '0700801485', company: 'CÔNG TY TNHH KOMOS VINA', personImport: 'Phạm Văn Tuấn', declarations: 91 }],
  staff: [{ name: 'Phạm Văn Tuấn', declarations: 91 }],
  agencies: [] as Array<{ label: string; declarations: number }>,
  ...over,
});

describe('classifyMachine (spec agency-machine-triage L2, F6)', () => {
  it('máy đại lý: ≥60% tờ ghi một đại lý, 100% file XML → máy ngoài, ghi chú tên đại lý', () => {
    const result = classifyMachine(evidence({ agencies: [{ label: 'JNB', declarations: 91 }] }), '');
    expect(result).toMatchObject({ bucket: 'agency', agency: 'JNB', agencyPct: 100, autoExternal: true, proposal: { kind: 'external', note: 'Máy của đại lý JNB' } });
  });

  it('máy doanh nghiệp: 100% XML của ≤2 doanh nghiệp, không khai tại chỗ → máy ngoài', () => {
    expect(classifyMachine(evidence(), '')).toMatchObject({ bucket: 'customer', autoExternal: true, proposal: { kind: 'external', note: 'Máy bên CÔNG TY TNHH KOMOS VINA' } });
  });

  it('tên giống nhân viên nhưng toàn file XML của khách: để người xem, đề xuất máy ngoài (không đề xuất nhân viên)', () => {
    const result = classifyMachine(evidence({ pc: 'GCCK-HUONGNT' }), 'Ngô Thúy Hương');
    expect(result).toMatchObject({ bucket: 'name', nameMatch: 'Ngô Thúy Hương', autoExternal: false, proposal: { kind: 'external' } });
  });

  it('tên giống nhân viên và khai tại chỗ: đề xuất gán nhân viên đó', () => {
    const result = classifyMachine(evidence({ pc: 'MSHUONG2', xmlPct: 0, localPct: 100 }), 'Ngô Thúy Hương');
    expect(result).toMatchObject({ bucket: 'review', proposal: { kind: 'staff', staffName: 'Ngô Thúy Hương' } });
  });

  it('khai tại chỗ / gõ trên máy: máy trong công ty, đề xuất người đứng tên nhiều nhất', () => {
    const result = classifyMachine(evidence({ pc: 'MAY01', xmlPct: 18, localPct: 82, taxCodes: 2, staff: [{ name: 'Phùng Hoàng Quốc Bảo', declarations: 14 }] }), '');
    expect(result).toMatchObject({ bucket: 'review', autoExternal: false, proposal: { kind: 'staff', staffName: 'Phùng Hoàng Quốc Bảo' } });
  });

  it('XML nhưng nhiều doanh nghiệp, không đại lý rõ: cần người xem', () => {
    expect(classifyMachine(evidence({ pc: 'ADMIN-PC', taxCodes: 9 }), '')).toMatchObject({ bucket: 'review', autoExternal: false, proposal: { kind: 'review' } });
  });

  it('chưa có tờ khai: để sau', () => {
    expect(classifyMachine(evidence({ declarations: 0, taxCodes: 0, companies: [], staff: [] }), '')).toMatchObject({ bucket: 'empty', autoExternal: false, proposal: { kind: 'later' } });
  });
});

describe('planOwnerGap (L3)', () => {
  it('người đứng tên ≥90% trùng người phụ trách: nối về từ đầu', () => {
    expect(planOwnerGap({ pc: 'MRHOC', owner: 'Nguyễn Văn Học', ownerFrom: '2026-01-01', declarations: 393, firstDate: '2025-11-01', lastDate: '2025-12-31', topName: 'Nguyễn Văn Học', topDeclarations: 388 }))
      .toEqual({ pc: 'MRHOC', owner: 'Nguyễn Văn Học', ownerFrom: '2026-01-01', declarations: 393, firstDate: '2025-11-01', lastDate: '2025-12-31', topName: 'Nguyễn Văn Học', topPct: 99, fix: 'extend', previousTo: '' });
  });

  it('người đứng tên phần lớn khác người phụ trách: thêm người đó từ đầu đến hôm trước', () => {
    expect(planOwnerGap({ pc: 'MSMY', owner: 'Nguyễn Thị Thu Hà', ownerFrom: '2026-10-01', declarations: 883, firstDate: '2025-11-01', lastDate: '2026-09-30', topName: 'Hà My', topDeclarations: 768 }))
      .toMatchObject({ fix: 'previous', topName: 'Hà My', topPct: 87, previousTo: '2026-09-30' });
  });

  it('người khác đứng tên 60–79%: chưa đủ chắc để thêm người đó, để người xem', () => {
    expect(planOwnerGap({ pc: 'MRTUAN', owner: 'Phạm Văn Tuấn', ownerFrom: '2026-01-01', declarations: 127, firstDate: '2025-11-03', lastDate: '2025-12-30', topName: 'Ngô Thúy Hương', topDeclarations: 91 }))
      .toMatchObject({ fix: 'review', topPct: 72, previousTo: '' });
  });

  it('không rõ ai (dưới 60%): để người xem', () => {
    expect(planOwnerGap({ pc: 'THUYHA', owner: 'Nguyễn Thị Thúy Hà', ownerFrom: '2026-01-09', declarations: 4, firstDate: '2025-11-07', lastDate: '2025-12-30', topName: 'Nguyễn Thế Linh', topDeclarations: 2 }))
      .toMatchObject({ fix: 'review', topPct: 50 });
  });
});
