import { describe, expect, it } from 'vitest';

import {
  buildMemberRows,
  buildDepartedRows,
  buildHistoryRows,
  buildCompanyRows,
} from '@/components/team-roster/model/exportWorkbook.js';

// Fixture R của design §3 (thêm lead 'minh' cho t1 như bảng 6.9).
const R = {
  version: 1,
  teams: [
    { id: 't1', name: 'Tổ 1', leadMemberId: 'minh', members: [{ id: 'minh', name: 'Trần Văn Minh' }] },
    {
      id: 't2',
      name: 'Tổ 2',
      members: [
        { id: 'huong', name: 'Nguyễn Thị Hương', aliases: ['Huong NT'], notes: 'Phụ trách xuất' },
        { id: 'lan', name: 'Lan' },
      ],
    },
  ],
  formerTeams: [{ id: 't9', name: 'Tổ cũ' }],
  departed: [{ id: 'bao', name: 'Bảo', leftOn: '2026-10-01', lastTeamId: 't1' }],
  memberships: [
    { memberId: 'huong', teamId: 't1', from: null, to: '2026-11-30' },
    { memberId: 'huong', teamId: 't2', from: '2026-12-01', to: null },
    { memberId: 'bao', teamId: 't9', from: null, to: '2026-03-31' },
    { memberId: 'bao', teamId: 't1', from: '2026-04-01', to: '2026-09-30' },
    { memberId: 'lan', teamId: 't1', from: '2026-02-01', to: '2026-03-31' },
    { memberId: 'lan', teamId: 't2', from: '2026-08-01', to: null },
  ],
};

describe('buildMemberRows (sheet Thanh_vien, design 6.7)', () => {
  it('đủ cột cho từng nhân viên, lead đánh dấu x, vào tổ từ theo giai đoạn hiện tại', () => {
    const rows = buildMemberRows(R);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({
      'Tổ đội': 'Tổ 1', 'Nhân viên': 'Trần Văn Minh', 'Tên gọi khác': '',
      'Trưởng tổ': 'x', 'Vào tổ từ': 'Từ đầu', 'Ghi chú': '',
    });
    const huong = rows.find((row) => row['Nhân viên'] === 'Nguyễn Thị Hương');
    expect(huong).toEqual({
      'Tổ đội': 'Tổ 2', 'Nhân viên': 'Nguyễn Thị Hương', 'Tên gọi khác': 'Huong NT',
      'Trưởng tổ': '', 'Vào tổ từ': '01/12/2026', 'Ghi chú': 'Phụ trách xuất',
    });
    const lan = rows.find((row) => row['Nhân viên'] === 'Lan');
    expect(lan['Vào tổ từ']).toBe('01/08/2026');
  });

  it('tổ trống vẫn có một dòng giữ chỗ như hôm nay', () => {
    const rows = buildMemberRows({ version: 1, teams: [{ id: 't9', name: 'Tổ trống', members: [] }] });
    expect(rows).toEqual([{ 'Tổ đội': 'Tổ trống', 'Nhân viên': '', 'Tên gọi khác': '', 'Trưởng tổ': '', 'Vào tổ từ': '', 'Ghi chú': '' }]);
  });
});

describe('buildDepartedRows (sheet Da_nghi)', () => {
  it('một dòng mỗi người đã nghỉ với tổ cuối và ngày nghỉ dd/mm/yyyy', () => {
    expect(buildDepartedRows(R)).toEqual([{ 'Nhân viên': 'Bảo', 'Tổ cuối': 'Tổ 1', 'Nghỉ từ ngày': '01/10/2026' }]);
  });
});

describe('buildHistoryRows (sheet Lich_su_to)', () => {
  it('một dòng mỗi giai đoạn của cả người đang làm lẫn đã nghỉ, mốc null để trống', () => {
    const rows = buildHistoryRows(R);
    const huongRows = rows.filter((row) => row['Nhân viên'] === 'Nguyễn Thị Hương');
    expect(huongRows).toEqual([
      { 'Nhân viên': 'Nguyễn Thị Hương', 'Tổ': 'Tổ 1', 'Từ ngày': '', 'Đến ngày': '30/11/2026' },
      { 'Nhân viên': 'Nguyễn Thị Hương', 'Tổ': 'Tổ 2', 'Từ ngày': '01/12/2026', 'Đến ngày': '' },
    ]);
    const baoRows = rows.filter((row) => row['Nhân viên'] === 'Bảo');
    expect(baoRows).toHaveLength(2);
    expect(baoRows[0]['Tổ']).toBe('Tổ cũ');
    expect(baoRows[1]['Tổ']).toBe('Tổ 1');
  });
});

describe('buildCompanyRows (sheet Cong_ty, logic như hôm nay)', () => {
  it('khớp tổ theo row.team hoặc qua tên/alias người phụ trách, xếp theo công ty rồi MST', () => {
    const mstRows = [
      { mst: '002', company: 'Công ty B', person_import: '', person_export: '', team: 'Tổ 2', effective_from: '' },
      { mst: '001', company: 'Công ty A', person_import: 'Huong NT', person_export: '', team: '', effective_from: '01/01/2026' },
      { mst: '003', company: 'Công ty C', person_import: 'Người lạ', person_export: '', team: '', effective_from: '' },
    ];
    const rows = buildCompanyRows({ roster: R, mstRows });
    const t2 = rows.filter((row) => row['Tổ đội'] === 'Tổ 2');
    expect(t2.map((row) => row.MST)).toEqual(['001', '002']);
    expect(t2[0]['Công ty']).toBe('Công ty A');
    expect(t2[0]['Áp dụng từ ngày']).toBe('01/01/2026');
    // Người lạ không thuộc tổ nào: không xuất hiện.
    expect(rows.some((row) => row.MST === '003')).toBe(false);
  });

  it('tổ không có MST nào vẫn có một dòng trống giữ chỗ', () => {
    const rows = buildCompanyRows({ roster: R, mstRows: [] });
    const t1 = rows.filter((row) => row['Tổ đội'] === 'Tổ 1');
    expect(t1).toHaveLength(1);
    expect(t1[0].MST).toBe('');
  });
});
