import { describe, expect, it } from 'vitest';

import { classifySettlement } from '../../server-v4/src/modules/ecus-operators/settlePlan.ts';

// MRHOC thuoc Nguyễn Văn Học; to khai cua MST do Lê Thị Thanh dang phu trach => lech nguoi.
const MACHINES = new Map([['MRHOC', 'staff'], ['MRONE', 'shared']]);
const OWNERS = [{ pcName: 'MRHOC', staffName: 'Nguyễn Văn Học', effective_from: '', effective_to: '' }];
const ROSTER_TEAMS = new Map([['NGUYEN VAN HOC', 'Tổ 2'], ['LE THI THANH', 'Tổ 1']]);

function facts(overrides = {}) {
  return {
    isImportXml: false,
    officialPc: 'MRHOC',
    officialAt: '2026-12-01 17:13:12',
    officialLocal: true,
    provisionalPc: '',
    provisionalAt: '',
    draftPc: '',
    draftFields: 0,
    draftLastAt: '',
    ...overrides,
  };
}

function candidate(overrides = {}) {
  return {
    id: 'd1',
    key: '10887527550_HCM',
    taxCode: '0999000031',
    declaredAt: '2026-12-01',
    staff: 'Lê Thị Thanh',
    team: 'Tổ 1',
    reviewed: false,
    facts: facts(),
    decision: null,
    ...overrides,
  };
}

function plan(choice, candidates, rosterTeams = ROSTER_TEAMS) {
  return classifySettlement(candidates, { choice, machines: MACHINES, owners: OWNERS, rosterTeams });
}

describe('classifySettlement (design 5.2)', () => {
  it('#1 da ra soat: skippedReviewed, voi moi lua chon', () => {
    for (const choice of ['actual', 'keep', 'clear']) {
      const result = plan(choice, [candidate({ reviewed: true, decision: { decision: 'actual', staffBefore: 'A', teamBefore: 'T', staffAfter: 'B', teamAfter: 'T' } })]);
      expect(result).toEqual({ willChange: [], skippedReviewed: 1, skippedNotMismatch: 0, skippedNotSettled: 0 });
    }
  });

  it('#2 clear khong co quyet dinh: skippedNotSettled', () => {
    expect(plan('clear', [candidate()]).skippedNotSettled).toBe(1);
  });

  it('#2 clear tren actual, nguoi hien tai van la staff_after: tra lai staff_before/team_before, xoa quyet dinh', () => {
    const result = plan('clear', [
      candidate({
        staff: 'Nguyễn Văn Học',
        team: 'Tổ 2',
        decision: { decision: 'actual', staffBefore: 'Lê Thị Thanh', teamBefore: 'Tổ 1', staffAfter: 'Nguyễn Văn Học', teamAfter: 'Tổ 2' },
      }),
    ]);
    expect(result.willChange).toEqual([
      {
        id: 'd1',
        key: '10887527550_HCM',
        choice: 'clear',
        decision: null,
        writeStaff: true,
        beforeStaff: 'Nguyễn Văn Học',
        afterStaff: 'Lê Thị Thanh',
        beforeTeam: 'Tổ 2',
        afterTeam: 'Tổ 1',
      },
    ]);
  });

  it('#2 clear tren actual ma nguoi da bi sua tay sau do: chi xoa quyet dinh, khong doi nguoi', () => {
    const result = plan('clear', [
      candidate({
        staff: 'Đặng Thu Hà',
        team: 'Tổ 3',
        decision: { decision: 'actual', staffBefore: 'Lê Thị Thanh', teamBefore: 'Tổ 1', staffAfter: 'Nguyễn Văn Học', teamAfter: 'Tổ 2' },
      }),
    ]);
    expect(result.willChange).toHaveLength(1);
    expect(result.willChange[0]).toMatchObject({ decision: null, writeStaff: false, afterStaff: 'Đặng Thu Hà', afterTeam: 'Tổ 3' });
  });

  it('#2 clear tren keep: chi xoa quyet dinh', () => {
    const result = plan('clear', [
      candidate({ decision: { decision: 'keep', staffBefore: 'Lê Thị Thanh', teamBefore: 'Tổ 1', staffAfter: 'Lê Thị Thanh', teamAfter: 'Tổ 1' } }),
    ]);
    expect(result.willChange[0]).toMatchObject({ decision: null, writeStaff: false, afterStaff: 'Lê Thị Thanh' });
  });

  it('#2 clear tren auto, nguoi van la staff_after: tra lai staff_before (amendment)', () => {
    const result = plan('clear', [
      candidate({
        staff: 'Nguyễn Văn Học',
        team: 'Tổ 2',
        decision: { decision: 'auto', staffBefore: 'Lê Thị Thanh', teamBefore: 'Tổ 1', staffAfter: 'Nguyễn Văn Học', teamAfter: 'Tổ 2' },
      }),
    ]);
    expect(result.willChange[0]).toMatchObject({ writeStaff: true, afterStaff: 'Lê Thị Thanh', afterTeam: 'Tổ 1', decision: null });
  });

  it('#3 actual/keep ma trang thai khong phai mismatch (khop nguoi, may chung, khong du lieu): skippedNotMismatch', () => {
    const match = candidate({ staff: 'Nguyễn Văn Học' });
    const shared = candidate({ id: 'd2', facts: facts({ officialPc: 'MRONE' }) });
    const noData = candidate({ id: 'd3', facts: null });
    for (const choice of ['actual', 'keep']) {
      const result = plan(choice, [match, shared, noData]);
      expect(result).toEqual({ willChange: [], skippedReviewed: 0, skippedNotMismatch: 3, skippedNotSettled: 0 });
    }
  });

  it('#4 keep tren to lech: willChange chi ghi quyet dinh keep, nguoi giu nguyen', () => {
    const result = plan('keep', [candidate()]);
    expect(result.willChange).toEqual([
      {
        id: 'd1',
        key: '10887527550_HCM',
        choice: 'keep',
        decision: 'keep',
        writeStaff: false,
        beforeStaff: 'Lê Thị Thanh',
        afterStaff: 'Lê Thị Thanh',
        beforeTeam: 'Tổ 1',
        afterTeam: 'Tổ 1',
      },
    ]);
  });

  it('#5 actual tren to lech: nguoi -> nguoi lam thuc te, to -> to cua nguoi do trong Tổ đội', () => {
    const result = plan('actual', [candidate()]);
    expect(result.willChange).toEqual([
      {
        id: 'd1',
        key: '10887527550_HCM',
        choice: 'actual',
        decision: 'actual',
        writeStaff: true,
        beforeStaff: 'Lê Thị Thanh',
        afterStaff: 'Nguyễn Văn Học',
        beforeTeam: 'Tổ 1',
        afterTeam: 'Tổ 2',
      },
    ]);
  });

  it('#5 actual khi nguoi lam thuc te khong co to trong Tổ đội: giu to hien tai (T9)', () => {
    const result = plan('actual', [candidate()], new Map());
    expect(result.willChange[0]).toMatchObject({ afterStaff: 'Nguyễn Văn Học', afterTeam: 'Tổ 1' });
  });

  it('da chot actual roi chon actual lan nua: skippedNotMismatch', () => {
    const result = plan('actual', [
      candidate({
        staff: 'Nguyễn Văn Học',
        team: 'Tổ 2',
        decision: { decision: 'actual', staffBefore: 'Lê Thị Thanh', teamBefore: 'Tổ 1', staffAfter: 'Nguyễn Văn Học', teamAfter: 'Tổ 2' },
      }),
    ]);
    expect(result.skippedNotMismatch).toBe(1);
    expect(result.willChange).toEqual([]);
  });

  it('quyet dinh auto + actual: coi nhu chua quyet dinh, van la mismatch -> willChange actual', () => {
    const result = plan('actual', [
      candidate({ decision: { decision: 'auto', staffBefore: 'X', teamBefore: 'T', staffAfter: 'Lê Thị Thanh', teamAfter: 'Tổ 1' } }),
    ]);
    expect(result.willChange[0]).toMatchObject({ decision: 'actual', afterStaff: 'Nguyễn Văn Học' });
  });

  it('dem tron: 1 duyet, 1 khop, 1 lech', () => {
    const result = plan('actual', [candidate({ id: 'a', reviewed: true }), candidate({ id: 'b', staff: 'Nguyễn Văn Học' }), candidate({ id: 'c' })]);
    expect(result.skippedReviewed).toBe(1);
    expect(result.skippedNotMismatch).toBe(1);
    expect(result.willChange.map((change) => change.id)).toEqual(['c']);
  });
});
