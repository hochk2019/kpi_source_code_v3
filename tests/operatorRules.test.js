import { describe, expect, it } from 'vitest';
import {
  normalizePcName,
  ownerOn,
  operatorState,
  resolveOperator,
  samePerson,
  splitSuggestion,
  suggestOwner,
  transmitOf,
} from '../packages/domain/src/operatorRules.js';

function factsOf({ official = '', draft = '', provisional = '', xml = false, local = true, provisionalAt = '2026-11-20 09:00:00' } = {}) {
  return {
    isImportXml: xml,
    officialPc: official,
    officialAt: official ? '2026-11-20 17:00:00' : '',
    officialLocal: local,
    provisionalPc: provisional,
    provisionalAt: provisional ? provisionalAt : '',
    draftPc: draft,
    draftFields: draft ? 5 : 0,
    draftLastAt: draft ? '2026-11-20 08:00:00' : '',
  };
}

const E20_OWNERS = [
  { pcName: 'MSHUYEN', staffName: 'Nguyễn Vũ Phương Huyền', effective_from: '', effective_to: '' },
  { pcName: 'MRLINH', staffName: 'Nguyễn Thế Linh', effective_from: '', effective_to: '' },
  { pcName: 'MSHANH', staffName: 'Lê Thị Hồng Hạnh', effective_from: '', effective_to: '' },
  { pcName: 'HABE', staffName: 'Đặng Thu Hà', effective_from: '', effective_to: '' },
];
const E20_MACHINES = new Map([
  ['MSHUYEN', 'staff'],
  ['MRLINH', 'staff'],
  ['MSHANH', 'staff'],
  ['HABE', 'staff'],
  ['MRONE', 'shared'],
  ['SERVER', 'shared'],
  ['VNPC060', 'external'],
  ['NEWPC', 'pending'],
]);

function stateOf({ machines = E20_MACHINES, owners = E20_OWNERS, declaredAt = '2026-11-20', decision = '', assignee = '', facts = null }) {
  return operatorState({ facts, decision, machines, owners, assignee, declaredAt });
}

describe('operatorRules: bang 3.2 amendment (may chung, may nhap nhap)', () => {
  const rows = [
    // official, draft, provisional, decision, assignee, source, state, actualStaff
    ['MSHANH', 'MSHANH', 'MSHANH', '', 'Lê Thị Hồng Hạnh', 'official', 'match', 'Lê Thị Hồng Hạnh'],
    ['HABE', 'HABE', 'MRONE', '', 'Lê Thị Hồng Hạnh', 'official', 'mismatch', 'Đặng Thu Hà'],
    ['', 'HABE', '', '', 'Lê Thị Hồng Hạnh', 'draft', 'mismatch', 'Đặng Thu Hà'],
    ['SERVER', 'MRLINH', 'SERVER', '', 'Nguyễn Vũ Phương Huyền', 'draft', 'mismatch', 'Nguyễn Thế Linh'],
    ['MRONE', 'MSHUYEN', 'MRONE', '', 'Nguyễn Vũ Phương Huyền', 'draft', 'match', 'Nguyễn Vũ Phương Huyền'],
    ['MSHUYEN', 'MRLINH', 'MRONE', '', 'Nguyễn Vũ Phương Huyền', 'official', 'match', 'Nguyễn Vũ Phương Huyền'],
    ['MRONE', '', 'MSHUYEN', '', 'Nguyễn Thế Linh', 'provisional', 'mismatch', 'Nguyễn Vũ Phương Huyền'],
    ['SERVER', '', 'SERVER', '', 'Nguyễn Thế Linh', 'none', 'shared_only', ''],
    ['MRONE', 'MRONE', 'MRONE', '', '', 'none', 'shared_only', ''],
    ['NEWPC', 'MRLINH', '', '', 'Nguyễn Thế Linh', 'official', 'pending_machine', ''],
    ['VNPC060', '', 'VNPC060', '', 'Nguyễn Thế Linh', 'official', 'external', ''],
    ['HABE', 'HABE', 'HABE', 'auto', 'Đặng Thu Hà', 'official', 'auto_split', 'Đặng Thu Hà'],
    ['HABE', 'HABE', 'HABE', 'keep', 'Lê Thị Hồng Hạnh', 'official', 'settled_keep', 'Đặng Thu Hà'],
    ['HABE', '', '', '', '', 'official', 'unassigned', 'Đặng Thu Hà'],
    ['', '', '', '', 'Lê Thị Hồng Hạnh', 'none', 'no_data', ''],
  ];
  it.each(rows)(
    'official %s draft %s provisional %s decision %s -> %s/%s',
    (official, draft, provisional, decision, assignee, source, state, actualStaff) => {
      const got = stateOf({ facts: factsOf({ official, draft, provisional }), decision, assignee });
      expect(got.state).toBe(state);
      expect(got.actualStaff).toBe(actualStaff);
      expect(got.transmitSource).toBe(source);
    },
  );

  it('NEWPC xml, entry khong local -> external', () => {
    const got = stateOf({
      facts: factsOf({ official: 'NEWPC', provisional: 'NEWPC', xml: true, local: false }),
      assignee: 'Nguyễn Thế Linh',
    });
    expect(got.state).toBe('external');
  });

  it('bien: decision auto voi may khong quy doi duoc -> actualStaff = assignee', () => {
    const got = stateOf({
      facts: factsOf({ official: 'NEWPC' }),
      decision: 'auto',
      assignee: 'Nguyễn Thế Linh',
    });
    expect(got.state).toBe('auto_split');
    expect(got.actualStaff).toBe('Nguyễn Thế Linh');
  });

  it('bien: facts rong voi decision actual -> no_data (dong 1 thang)', () => {
    const got = stateOf({ facts: factsOf({}), decision: 'actual', assignee: 'Nguyễn Thế Linh' });
    expect(got.state).toBe('no_data');
  });

  it('bien: chu may het han dung ngay khai van la chu (bao ham hai dau)', () => {
    const owners = [{ pcName: 'MAY001', staffName: 'Trần Thị B', effective_from: '2026-07-01', effective_to: '2026-07-31' }];
    const machines = new Map([['MAY001', 'staff']]);
    const facts = factsOf({ official: 'MAY001' });
    const onEnd = operatorState({ facts, decision: '', machines, owners, assignee: 'X', declaredAt: '2026-07-31' });
    expect(onEnd.state).toBe('mismatch');
    expect(onEnd.actualStaff).toBe('Trần Thị B');
    const after = operatorState({ facts, decision: '', machines, owners, assignee: 'X', declaredAt: '2026-08-01' });
    expect(after.state).toBe('pending_machine');
  });
});

describe('operatorRules: bang 16 dong goc (draftPc rong, khong may chung)', () => {
  const machines = new Map([
    ['MRHOC', 'staff'],
    ['MAY001', 'staff'],
    ['PG3-PC', 'external'],
    ['NEWPC', 'pending'],
  ]);
  const owners = [
    { pcName: 'MRHOC', staffName: 'Nguyễn Văn Học', effective_from: '', effective_to: '' },
    { pcName: 'MAY001', staffName: 'Trần Thị B', effective_from: '2026-07-01', effective_to: '2026-07-31' },
  ];
  const at = '2026-07-23';
  function row(facts, decision, assignee, declaredAt = at) {
    return operatorState({ facts, decision, machines, owners, assignee, declaredAt });
  }

  it('facts null -> no_data', () => {
    expect(row(null, '', 'Nguyễn Văn Học').state).toBe('no_data');
  });
  it('moi truong may rong -> no_data', () => {
    expect(row(factsOf({}), '', 'Nguyễn Văn Học').state).toBe('no_data');
  });
  it('official MRHOC local, cung ten -> match', () => {
    const got = row(factsOf({ official: 'MRHOC' }), '', 'Nguyễn Văn Học');
    expect(got.state).toBe('match');
    expect(got.actualStaff).toBe('Nguyễn Văn Học');
  });
  it('official MRHOC, ten viet thuong thua dau cach -> match', () => {
    expect(row(factsOf({ official: 'MRHOC' }), '', 'nguyễn văn học ').state).toBe('match');
  });
  it('official MAY001 -> mismatch Tran Thi B', () => {
    const got = row(factsOf({ official: 'MAY001' }), '', 'Nguyễn Văn Học');
    expect(got.state).toBe('mismatch');
    expect(got.actualStaff).toBe('Trần Thị B');
  });
  it('official MAY001 sau han chu may -> pending_machine', () => {
    expect(row(factsOf({ official: 'MAY001' }), '', 'Nguyễn Văn Học', '2026-08-01').state).toBe('pending_machine');
  });
  it('decision actual -> settled_actual', () => {
    const got = row(factsOf({ official: 'MAY001' }), 'actual', 'Trần Thị B');
    expect(got.state).toBe('settled_actual');
    expect(got.actualStaff).toBe('Trần Thị B');
  });
  it('decision keep -> settled_keep, actualStaff la chu may', () => {
    const got = row(factsOf({ official: 'MAY001' }), 'keep', 'Nguyễn Văn Học');
    expect(got.state).toBe('settled_keep');
    expect(got.actualStaff).toBe('Trần Thị B');
  });
  it('khong co assignee -> unassigned', () => {
    const got = row(factsOf({ official: 'MRHOC' }), '', '');
    expect(got.state).toBe('unassigned');
    expect(got.actualStaff).toBe('Nguyễn Văn Học');
  });
  it('PG3-PC xml khong local -> external', () => {
    expect(row(factsOf({ official: 'PG3-PC', xml: true, local: false }), '', 'Nguyễn Văn Học').state).toBe('external');
  });
  it('NEWPC xml khong local -> external', () => {
    expect(row(factsOf({ official: 'NEWPC', xml: true, local: false }), '', 'Nguyễn Văn Học').state).toBe('external');
  });
  it('NEWPC khong xml, local -> pending_machine', () => {
    expect(row(factsOf({ official: 'NEWPC' }), '', 'Nguyễn Văn Học').state).toBe('pending_machine');
  });
  it('may khong co trong bang -> pending_machine', () => {
    expect(row(factsOf({ official: 'UNKNOWN9' }), '', 'Nguyễn Văn Học').state).toBe('pending_machine');
  });
  it('MRHOC xml nhung truyen tai cho (local) -> match', () => {
    expect(row(factsOf({ official: 'MRHOC', xml: true }), '', 'Nguyễn Văn Học').state).toBe('match');
  });
  it('chi co provisional MAY001 -> mismatch, nguon provisional', () => {
    const got = row(factsOf({ official: '', provisional: 'MAY001' }), '', 'Nguyễn Văn Học');
    expect(got.state).toBe('mismatch');
    expect(got.actualStaff).toBe('Trần Thị B');
    expect(got.transmitSource).toBe('provisional');
  });
  it('official thang provisional', () => {
    expect(row(factsOf({ official: 'MRHOC', provisional: 'MAY001' }), '', 'Nguyễn Văn Học').state).toBe('match');
  });
});

describe('operatorRules: bang 3.3 transmitOf', () => {
  it('official MRHOC local -> kind official, local true', () => {
    const got = transmitOf({ ...factsOf({ official: 'MRHOC', provisional: 'MRHOC' }), officialAt: '2026-12-01 17:13:12' });
    expect(got).toEqual({ pc: 'MRHOC', at: '2026-12-01 17:13:12', kind: 'official', local: true });
  });
  it('official PG3-PC khong local -> local false', () => {
    const got = transmitOf({ ...factsOf({ official: 'PG3-PC', local: false }), officialAt: '2026-11-27 00:00:00' });
    expect(got.kind).toBe('official');
    expect(got.local).toBe(false);
  });
  it('chi provisional MSPHUONG giu gio -> provisional local true', () => {
    const got = transmitOf(factsOf({ official: '', provisional: 'MSPHUONG', provisionalAt: '2026-12-01 16:04:03' }));
    expect(got).toEqual({ pc: 'MSPHUONG', at: '2026-12-01 16:04:03', kind: 'provisional', local: true });
  });
  it('provisional gio 00:00:00 -> local false', () => {
    const got = transmitOf(factsOf({ official: '', provisional: 'X', provisionalAt: '2026-11-27 00:00:00' }));
    expect(got.kind).toBe('provisional');
    expect(got.local).toBe(false);
  });
  it('moi thu rong -> kind none', () => {
    expect(transmitOf(factsOf({}))).toEqual({ pc: '', at: '', kind: 'none', local: false });
  });
});

describe('operatorRules: bang 3.4 suggestOwner', () => {
  const rows = [
    ['MRHOC', [{ name: 'Nguyễn Văn Học', aliases: [] }], 'Nguyễn Văn Học'],
    [
      'HABE',
      [
        { name: 'Đặng Thu Hà', aliases: ['Hà bé'] },
        { name: 'Trần Thu Hà', aliases: [] },
      ],
      'Đặng Thu Hà',
    ],
    ['MSHANH', [{ name: 'Lê Thị Hồng Hạnh', aliases: ['Hồng Hạnh', 'Hạnh'] }], 'Lê Thị Hồng Hạnh'],
    [
      'MRLINH',
      [
        { name: 'Nguyễn Thế Linh', aliases: [] },
        { name: 'Lê Thị Mai', aliases: [] },
      ],
      'Nguyễn Thế Linh',
    ],
    [
      'MSHUYEN',
      [
        { name: 'Nguyễn Vũ Phương Huyền', aliases: [] },
        { name: 'Nguyễn Thị Huyền', aliases: [] },
      ],
      '',
    ],
    ['QUOCBAO', [{ name: 'Trần Quốc Bảo', aliases: [] }], 'Trần Quốc Bảo'],
    ['HUYDH', [{ name: 'Đỗ Hữu Huy', aliases: [] }], ''],
    ['MSMY', [{ name: 'Phạm Trà My', aliases: [] }], ''],
  ];
  it.each(rows)('pcName %s -> %s', (pcName, roster, expected) => {
    expect(suggestOwner(pcName, roster)).toBe(expected);
  });

  it.each(['DESKTOP-QT39OKH', 'MAY001', 'ADMIN-PC', 'PG3-PC', 'SERVER', 'MRONE'])('may he thong %s khong bao gio doan', (pcName) => {
    expect(suggestOwner(pcName, [{ name: 'Nguyễn Văn Học', aliases: [] }])).toBe('');
  });

  it('MSHUONG hai nguoi cung khop -> rong', () => {
    const roster = [
      { name: 'Nguyễn Thị Thanh Hương', aliases: [] },
      { name: 'Trần Hương', aliases: [] },
    ];
    expect(suggestOwner('MSHUONG', roster)).toBe('');
  });
});

describe('operatorRules: splitSuggestion', () => {
  it('Hanh 84 Ha 99 -> suggest', () => {
    const got = splitSuggestion([
      { staffName: 'Lê Thị Hồng Hạnh', declarations: 84 },
      { staffName: 'Đặng Thu Hà', declarations: 99 },
    ]);
    expect(got).toEqual({ suggest: true, people: ['Đặng Thu Hà', 'Lê Thị Hồng Hạnh'] });
  });
  it('Huyen 150 Linh 19 (11%) -> null', () => {
    expect(
      splitSuggestion([
        { staffName: 'Nguyễn Vũ Phương Huyền', declarations: 150 },
        { staffName: 'Nguyễn Thế Linh', declarations: 19 },
      ]),
    ).toBeNull();
  });
  it('tong 9 duoi nguong -> null', () => {
    expect(
      splitSuggestion([
        { staffName: 'Đặng Thu Hà', declarations: 6 },
        { staffName: 'Lê Thị Hồng Hạnh', declarations: 3 },
      ]),
    ).toBeNull();
  });
  it('chi mot nguoi -> null', () => {
    expect(splitSuggestion([{ staffName: 'Đặng Thu Hà', declarations: 50 }])).toBeNull();
  });
});

describe('operatorRules: ham nho', () => {
  it("normalizePcName('  MrHoc ') -> 'MRHOC', null -> ''", () => {
    expect(normalizePcName('  MrHoc ')).toBe('MRHOC');
    expect(normalizePcName(null)).toBe('');
  });
  it('samePerson khac dau va hoa thuong -> true; rong rong -> false', () => {
    expect(samePerson('Nguyễn Văn Học', 'nguyen van hoc')).toBe(true);
    expect(samePerson('', '')).toBe(false);
  });
  it('ownerOn hai ky noi nhau: dung ngay cuoi van la chu cu, ngay sau la chu moi', () => {
    const owners = [
      { pcName: 'MRHOC', staffName: 'Người cũ', effective_from: '', effective_to: '2026-06-30' },
      { pcName: 'MRHOC', staffName: 'Người mới', effective_from: '2026-07-01', effective_to: '' },
    ];
    expect(ownerOn(owners, 'MRHOC', '2026-06-30')).toBe('Người cũ');
    expect(ownerOn(owners, 'MRHOC', '2026-07-01')).toBe('Người mới');
  });
  it('ownerOn ngay rong -> rong', () => {
    expect(ownerOn([{ pcName: 'MRHOC', staffName: 'A', effective_from: '', effective_to: '' }], 'MRHOC', '')).toBe('');
  });
});
