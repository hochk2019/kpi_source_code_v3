import { describe, expect, it } from 'vitest';

import { classifySplit } from '../../server-v4/src/modules/ecus-operators/splitPlan.ts';

// MST chia: HABE cua Đặng Thu Hà, MSHANH cua Lê Thị Hồng Hạnh, MRONE la may chung.
const MACHINES = new Map([['HABE', 'staff'], ['MSHANH', 'staff'], ['MRONE', 'shared'], ['PG3-PC', 'external']]);
const OWNERS = [
  { pcName: 'HABE', staffName: 'Đặng Thu Hà', effective_from: '', effective_to: '' },
  { pcName: 'MSHANH', staffName: 'Lê Thị Hồng Hạnh', effective_from: '', effective_to: '' },
];
const TEAMS = { 'Đặng Thu Hà': 'Tổ 3', 'Lê Thị Hồng Hạnh': 'Tổ 4' };
const CONTEXT = { machines: MACHINES, owners: OWNERS, teamOn: (name) => TEAMS[name] ?? '' };

function facts(pc) {
  return {
    isImportXml: false,
    officialPc: pc,
    officialAt: '2026-12-01 09:00:00',
    officialLocal: true,
    provisionalPc: '',
    provisionalAt: '',
    draftPc: '',
    draftFields: 0,
    draftLastAt: '',
  };
}

function candidate(overrides = {}) {
  return {
    id: 'd1',
    key: '999000000021_HCM',
    taxCode: '0999000031',
    declaredAt: '2026-12-01',
    staff: 'Đặng Thu Hà',
    team: 'Tổ 3',
    reviewed: false,
    facts: facts('MSHANH'),
    decision: null,
    ...overrides,
  };
}

const EMPTY = { willChange: [], skippedReviewed: 0, skippedKeep: 0, skippedManual: 0, skippedUnresolved: 0, alreadyOk: 0 };

describe('classifySplit (design 5.2, T14)', () => {
  it('#1 da ra soat: skippedReviewed', () => {
    expect(classifySplit([candidate({ reviewed: true })], CONTEXT)).toEqual({ ...EMPTY, skippedReviewed: 1 });
  });

  it('#2 quyet dinh keep hoac actual cua nguoi: skippedKeep, khong bao gio ghi lai', () => {
    const keep = candidate({ decision: { decision: 'keep', staffBefore: 'Đặng Thu Hà', teamBefore: 'Tổ 3', staffAfter: 'Đặng Thu Hà', teamAfter: 'Tổ 3' } });
    const actual = candidate({ id: 'd2', decision: { decision: 'actual', staffBefore: 'X', teamBefore: 'T', staffAfter: 'Đặng Thu Hà', teamAfter: 'Tổ 3' } });
    expect(classifySplit([keep, actual], CONTEXT)).toEqual({ ...EMPTY, skippedKeep: 2 });
  });

  it('#3 khong xac dinh duoc nguoi truyen (khong facts, may ngoai, may cho quy doi, chi may chung): skippedUnresolved', () => {
    const rows = [
      candidate({ id: 'a', facts: null }),
      candidate({ id: 'b', facts: facts('PG3-PC') }),
      candidate({ id: 'c', facts: facts('NEWPC') }),
      candidate({ id: 'd', facts: facts('MRONE') }),
    ];
    expect(classifySplit(rows, CONTEXT)).toEqual({ ...EMPTY, skippedUnresolved: 4 });
  });

  it('#4 da chia tu dong roi nguoi bi sua tay sau do: skippedManual, ke ca khi may van ra nguoi khac', () => {
    const row = candidate({
      staff: 'Trần Văn Minh',
      decision: { decision: 'auto', staffBefore: 'Đặng Thu Hà', teamBefore: 'Tổ 3', staffAfter: 'Lê Thị Hồng Hạnh', teamAfter: 'Tổ 4' },
    });
    expect(classifySplit([row], CONTEXT)).toEqual({ ...EMPTY, skippedManual: 1 });
  });

  it('#5 nguoi dang ghi da la nguoi truyen: khong ghi, dem alreadyOk', () => {
    expect(classifySplit([candidate({ staff: 'Lê Thị Hồng Hạnh' })], CONTEXT)).toEqual({ ...EMPTY, alreadyOk: 1 });
  });

  it('#5 chi khac hoa thuong / dau: van la khong doi', () => {
    expect(classifySplit([candidate({ staff: 'LE THI HONG HANH' })], CONTEXT)).toEqual({ ...EMPTY, alreadyOk: 1 });
  });

  it('#6 con lai: willChange, nguoi -> nguoi truyen, to -> to cua nguoi do vao ngay to khai', () => {
    expect(classifySplit([candidate()], CONTEXT).willChange).toEqual([
      {
        id: 'd1',
        key: '999000000021_HCM',
        choice: 'split',
        decision: 'auto',
        writeStaff: true,
        beforeStaff: 'Đặng Thu Hà',
        afterStaff: 'Lê Thị Hồng Hạnh',
        beforeTeam: 'Tổ 3',
        afterTeam: 'Tổ 4',
        originStaff: 'Đặng Thu Hà',
        originTeam: 'Tổ 3',
      },
    ]);
  });

  it('#6 khong biet to cua nguoi truyen: giu to hien tai', () => {
    const context = { ...CONTEXT, teamOn: () => '' };
    expect(classifySplit([candidate()], context).willChange[0].afterTeam).toBe('Tổ 3');
  });

  it('#6 chia lai sau khi doi chu may: giu originStaff cua lan chia dau tien', () => {
    const row = candidate({
      staff: 'Lê Thị Hồng Hạnh',
      team: 'Tổ 4',
      facts: facts('HABE'),
      decision: { decision: 'auto', staffBefore: 'Trần Văn Minh', teamBefore: 'Tổ 1', staffAfter: 'Lê Thị Hồng Hạnh', teamAfter: 'Tổ 4' },
    });
    expect(classifySplit([row], CONTEXT).willChange[0]).toMatchObject({
      afterStaff: 'Đặng Thu Hà',
      originStaff: 'Trần Văn Minh',
      originTeam: 'Tổ 1',
    });
  });
});
