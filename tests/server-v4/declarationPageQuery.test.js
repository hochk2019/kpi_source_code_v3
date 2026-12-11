import { describe, expect, it } from 'vitest';

import {
  escapeLike,
  parsePageQuery,
  selectPageInMemory,
} from '../../server-v4/src/modules/declarations/declarationPageQuery.ts';

const TODAY = '2026-12-06';

function parseError(raw) {
  try {
    parsePageQuery(raw, TODAY);
    return null;
  } catch (error) {
    return error;
  }
}

describe('parsePageQuery (design 3.1)', () => {
  it('{} mac dinh: range month, period thang hien tai, page 1, pageSize 50, sort date_desc', () => {
    const q = parsePageQuery({}, TODAY);
    expect(q.range).toBe('month');
    expect(q.period).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(q.page).toBe(1);
    expect(q.pageSize).toBe(50);
    expect(q.sort).toBe('date_desc');
    expect(q.periodIgnored).toBe(false);
  });

  it('month 2026-02: period 2026-02-01..2026-02-28', () => {
    const q = parsePageQuery({ month: '2026-02' }, TODAY);
    expect(q.period).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });

  it('month 2026-13: nem "Tháng không hợp lệ."', () => {
    const error = parseError({ month: '2026-13' });
    expect(error).not.toBeNull();
    expect(error.statusCode).toBe(400);
    expect(error.message).toBe('Tháng không hợp lệ.');
  });

  it('custom to < from: nem "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu."', () => {
    const error = parseError({ range: 'custom', from: '2026-11-10', to: '2026-11-01' });
    expect(error.message).toBe('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
  });

  it('custom qua 366 ngay: nem "Khoảng ngày tối đa 366 ngày."', () => {
    const error = parseError({ range: 'custom', from: '2025-01-01', to: '2026-12-01' });
    expect(error.message).toBe('Khoảng ngày tối đa 366 ngày.');
  });

  it('q " 3092 1364 ": q la 30921364 va periodIgnored true', () => {
    const q = parsePageQuery({ q: ' 3092 1364 ' }, TODAY);
    expect(q.q).toBe('30921364');
    expect(q.periodIgnored).toBe(true);
  });

  it('q 12345: periodIgnored false', () => {
    const q = parsePageQuery({ q: '12345' }, TODAY);
    expect(q.periodIgnored).toBe(false);
  });

  it('flags "noStaff,xyz,late": giu noStaff va late, bo ten la', () => {
    const q = parsePageQuery({ flags: 'noStaff,xyz,late' }, TODAY);
    expect(q.flags).toEqual(['noStaff', 'late']);
  });

  it('flags "reviewed,unreviewed": triet tieu nhau, con rong', () => {
    const q = parsePageQuery({ flags: 'reviewed,unreviewed' }, TODAY);
    expect(q.flags).toEqual([]);
  });

  it('pageSize 30 va page 0: ve mac dinh 50 va 1', () => {
    const q = parsePageQuery({ pageSize: '30', page: '0' }, TODAY);
    expect(q.pageSize).toBe(50);
    expect(q.page).toBe(1);
  });

  it('range all: khong period', () => {
    const q = parsePageQuery({ range: 'all', month: '2026-01' }, TODAY);
    expect(q.period).toBeNull();
  });

  it('hq mac dinh rong; hq " 18a3 " chuan hoa thanh "18A3" (spec hq-office-stats design 6)', () => {
    expect(parsePageQuery({}, TODAY).hq).toBe('');
    const q = parsePageQuery({ hq: ' 18a3 ' }, TODAY);
    expect(q.hq).toBe('18A3');
  });

  it('hq "__none__" va "__NONE__" deu chuan hoa ve "__none__"', () => {
    expect(parsePageQuery({ hq: '__none__' }, TODAY).hq).toBe('__none__');
    expect(parsePageQuery({ hq: '__NONE__' }, TODAY).hq).toBe('__none__');
  });
});

function record(overrides) {
  return {
    so_tk: '30921000001',
    so_tk_full: '30921000001',
    branch: 'HCM',
    declared_at: '2026-11-05',
    mst: '0300000001',
    company_name: 'Công ty Gamma',
    customs_type_code: 'A11',
    item_count: 3,
    staff_name_snapshot: 'Đặng Thu Hà',
    team_name_snapshot: 'Tổ 1',
    is_export: false,
    co_line_count: 0,
    reviewed: false,
    licenseSourceCodes: [],
    licenseRuleStamp: '',
    ...overrides,
  };
}

const CTX = { activeStamp: 'rs1@2026-11-01', activeApplyFrom: '2026-11-01' };

function fixture() {
  return [
    record({ so_tk: '30921000001', declared_at: '2026-11-05', company_name: 'Công ty Alpha' }),
    record({
      so_tk: '30921000002',
      declared_at: '2026-11-10',
      mst: '0300000002',
      company_name: 'Công ty Beta',
      customs_type_code: 'A12',
      item_count: 1,
      staff_name_snapshot: '',
      team_name_snapshot: '',
      is_export: true,
    }),
    record({
      so_tk: '30921000003',
      declared_at: '2026-11-15',
      company_name: 'công ty alpha chi nhánh',
      staff_name_snapshot: 'Lê Thị Mai',
      team_name_snapshot: 'Tổ 2',
      co_line_count: 2,
    }),
    record({ so_tk: '30921000004', declared_at: '' }),
    record({ so_tk: '30921000005', declared_at: '2026-11-20', branch: 'HCM' }),
    record({ so_tk: '30921000005', declared_at: '2026-11-21', branch: 'HAN' }),
    record({
      so_tk: '30921000007',
      declared_at: '2026-11-20',
      licenseSourceCodes: ['L7'],
      licenseRuleStamp: 'old@x',
    }),
    record({
      so_tk: '30921000008',
      declared_at: '2026-11-20',
      licenseSourceCodes: ['L8'],
      licenseRuleStamp: 'manual',
    }),
    record({
      so_tk: '30921000009',
      declared_at: '2026-11-20',
      licenseSourceCodes: ['L9'],
      licenseRuleStamp: 'rs1@2026-11-01',
    }),
    record({
      so_tk: '30921000010',
      declared_at: '2026-11-20',
      licenseSourceCodes: ['L10'],
      licenseRuleStamp: 'old@x',
      reviewed: true,
    }),
    record({ so_tk: '30921000011', declared_at: '2026-11-25', deleted_at: '2026-11-26 01:00:00+07' }),
    record({ so_tk: '30921000012', declared_at: '2026-10-01' }),
  ];
}

function queryFor(overrides) {
  return { ...parsePageQuery({ range: 'all' }, TODAY), ...overrides };
}

function idsOf(result) {
  return result.rows.map((row) => row.so_tk);
}

describe('selectPageInMemory: tung bo loc cua design 3.2', () => {
  it('period: chi to trong khoang; to khong ngay khong khop', () => {
    const q = queryFor({ period: { from: '2026-11-01', to: '2026-11-30' }, periodIgnored: false, range: 'month' });
    const result = selectPageInMemory(fixture(), q, CTX);
    expect(idsOf(result)).not.toContain('30921000004');
    expect(idsOf(result)).not.toContain('30921000012');
    expect(result.total).toBe(9);
  });

  it('to khong ngay khop khi range all hoac period bi bo qua', () => {
    const q = queryFor({ period: { from: '2026-11-01', to: '2026-11-30' }, periodIgnored: true });
    const result = selectPageInMemory(fixture(), q, CTX);
    expect(idsOf(result)).toContain('30921000004');
  });

  it('q chi co so: so_tk, so_tk_full hoac mst bat dau bang q', () => {
    const result = selectPageInMemory(fixture(), queryFor({ q: '3092100000' }), CTX);
    expect(result.total).toBe(11);
    const byMst = selectPageInMemory(fixture(), queryFor({ q: '0300000002' }), CTX);
    expect(idsOf(byMst)).toEqual(['30921000002']);
  });

  it('q khac: chua trong so_tk, mst, cong ty hoac nhan vien, khong phan biet hoa thuong', () => {
    const result = selectPageInMemory(fixture(), queryFor({ q: 'ALPHA' }), CTX);
    expect(idsOf(result).sort()).toEqual(['30921000001', '30921000003']);
  });

  it('noStaff va noTeam: staff/team trong', () => {
    const result = selectPageInMemory(fixture(), queryFor({ flags: ['noStaff', 'noTeam'] }), CTX);
    expect(idsOf(result)).toEqual(['30921000002']);
  });

  it('stale: licenseReconcileState la stale voi dau dang ap dung', () => {
    const result = selectPageInMemory(fixture(), queryFor({ flags: ['stale'] }), CTX);
    expect(idsOf(result)).toEqual(['30921000007']);
  });

  it('late: khong khop gi trong ban song sinh bo nho', () => {
    const result = selectPageInMemory(fixture(), queryFor({ flags: ['late'] }), CTX);
    expect(result.total).toBe(0);
  });

  it('reviewed va unreviewed', () => {
    const reviewed = selectPageInMemory(fixture(), queryFor({ flags: ['reviewed'] }), CTX);
    expect(idsOf(reviewed)).toEqual(['30921000010']);
    const unreviewed = selectPageInMemory(fixture(), queryFor({ flags: ['unreviewed'] }), CTX);
    expect(unreviewed.total).toBe(10);
  });

  it('co: co_line_count > 0', () => {
    const result = selectPageInMemory(fixture(), queryFor({ flags: ['co'] }), CTX);
    expect(idsOf(result)).toEqual(['30921000003']);
  });

  it('duplicate: to khac con song cung so 11 chu so', () => {
    const result = selectPageInMemory(fixture(), queryFor({ flags: ['duplicate'] }), CTX);
    expect(idsOf(result).sort()).toEqual(['30921000005', '30921000005']);
  });
});

describe('selectPageInMemory: cac truong hop them duoi design 3.3', () => {
  it('sort mac dinh: ngay giam dan, ngay bang nhau thi so giam dan roi nhanh giam dan', () => {
    const result = selectPageInMemory(fixture(), queryFor({}), CTX);
    const rows = result.rows;
    expect(rows[0].so_tk).toBe('30921000005');
    expect(rows[0].branch).toBe('HAN');
    expect(rows[1].so_tk).toBe('30921000010');
    const sameDay = rows.slice(1, 5).map((row) => row.so_tk);
    expect(sameDay).toEqual(['30921000010', '30921000009', '30921000008', '30921000007']);
  });

  it('staff __none__: chi to chua co nhan vien', () => {
    const result = selectPageInMemory(fixture(), queryFor({ staff: '__none__' }), CTX);
    expect(idsOf(result)).toEqual(['30921000002']);
  });

  it('staff ten chinh xac: khop tuyet doi', () => {
    const result = selectPageInMemory(fixture(), queryFor({ staff: 'Lê Thị Mai' }), CTX);
    expect(idsOf(result)).toEqual(['30921000003']);
  });

  it('kind export: chi to xuat', () => {
    const result = selectPageInMemory(fixture(), queryFor({ kind: 'export' }), CTX);
    expect(idsOf(result)).toEqual(['30921000002']);
  });

  it('deleted=1: chi to da xoa mem', () => {
    const result = selectPageInMemory(fixture(), queryFor({ deleted: true }), CTX);
    expect(idsOf(result)).toEqual(['30921000011']);
  });

  it('mac dinh chi to song: to xoa mem khong xuat hien', () => {
    const result = selectPageInMemory(fixture(), queryFor({}), CTX);
    expect(idsOf(result)).not.toContain('30921000011');
    expect(result.total).toBe(11);
  });

  it('trang vuot cuoi: ve trang cuoi', () => {
    const q = queryFor({ page: 3, pageSize: 25 });
    const few = fixture().slice(0, 5);
    const result = selectPageInMemory(few, q, CTX);
    expect(result.page).toBe(1);
    expect(result.rows.length).toBe(5);
  });

  it('keysOnly: tra khoa dang so_tk_nhanh, toi da 500, khong tra rows', () => {
    const result = selectPageInMemory(fixture(), queryFor({ keysOnly: true }), CTX);
    expect(result.keys.length).toBe(11);
    expect(result.keys[0]).toMatch(/^30921000005_HAN$/);
    expect(result.rows).toEqual([]);
    expect(result.total).toBe(11);
  });

  it('keysOnly nap 500: 600 to khop tra 500 khoa, total van 600', () => {
    const many = [];
    for (let i = 0; i < 600; i += 1) {
      many.push(record({ so_tk: `40921${String(i).padStart(6, '0')}`, declared_at: '2026-11-05' }));
    }
    const result = selectPageInMemory(many, queryFor({ keysOnly: true }), CTX);
    expect(result.total).toBe(600);
    expect(result.keys.length).toBe(500);
    expect(result.rows).toEqual([]);
  });

  it('strip dem tren period, bo qua q va cac bo loc khac', () => {
    const q = queryFor({
      period: { from: '2026-11-01', to: '2026-11-30' },
      periodIgnored: false,
      q: 'khong-co-gi-khop',
      flags: ['noStaff'],
    });
    const result = selectPageInMemory(fixture(), q, CTX);
    expect(result.total).toBe(0);
    expect(result.strip.total).toBe(9);
    expect(result.strip.noStaff).toBe(1);
    expect(result.strip.noTeam).toBe(1);
    expect(result.strip.stale).toBe(1);
    expect(result.strip.late).toBe(0);
    expect(result.strip.unreviewed).toBe(8);
  });

  it('options: ten nhan vien, to, loai hinh khac rong cua period, xep tang dan', () => {
    const result = selectPageInMemory(fixture(), queryFor({}), CTX);
    expect(result.options.staff).toEqual(['Lê Thị Mai', 'Đặng Thu Hà'].sort());
    expect(result.options.teams).toEqual(['Tổ 1', 'Tổ 2']);
    expect(result.options.types).toEqual(['A11', 'A12']);
  });
});

// spec hq-office-stats design 6 + bang test 7: bo loc chi cuc tren trang danh sach.
function hqFixture() {
  return [
    record({ so_tk: '30921000101', declared_at: '2026-11-05', ma_hq: '18A3', ten_hq: 'Chi cục HQ Bắc Ninh' }),
    record({ so_tk: '30921000102', declared_at: '2026-11-06', ma_hq: '18A3', ten_hq: 'Chi cục HQ Bắc Ninh' }),
    record({ so_tk: '30921000103', declared_at: '2026-11-07', ma_hq: '01PR', ten_hq: '' }),
    record({ so_tk: '30921000104', declared_at: '2026-11-08', ma_hq: '', ten_hq: '' }),
    record({ so_tk: '30921000105', declared_at: '2026-11-09' }),
    record({ so_tk: '30921000106', declared_at: '2026-11-10', ma_hq: '18a3', ten_hq: '' }),
  ];
}

describe('selectPageInMemory: bo loc chi cuc hq (spec hq-office-stats)', () => {
  it('hq 18A3: chi to co ma_hq 18A3, ke ca dong luu viet thuong (khong phan biet hoa thuong)', () => {
    const result = selectPageInMemory(hqFixture(), queryFor({ hq: '18A3' }), CTX);
    expect(idsOf(result).sort()).toEqual(['30921000101', '30921000102', '30921000106']);
  });

  it('hq __none__: chi to trong ma_hq', () => {
    const result = selectPageInMemory(hqFixture(), queryFor({ hq: '__none__' }), CTX);
    expect(idsOf(result).sort()).toEqual(['30921000104', '30921000105']);
  });

  it('hq khong khop dong nao: total 0 nhung options van liet ke chi cuc cua period', () => {
    const result = selectPageInMemory(hqFixture(), queryFor({ hq: '99ZZ' }), CTX);
    expect(result.total).toBe(0);
    expect(result.options.offices.length).toBeGreaterThan(0);
  });

  it('options.offices: ma khac rong cua period, viet hoa, xep theo ma; ten lay ten_hq dau tien, khong co thi la ma', () => {
    const result = selectPageInMemory(hqFixture(), queryFor({}), CTX);
    expect(result.options.offices).toEqual([
      { code: '01PR', name: '01PR' },
      { code: '18A3', name: 'Chi cục HQ Bắc Ninh' },
    ]);
  });

  it('options.offices chi lay trong period: to ngoai ky khong gop chi cuc', () => {
    const rows = [
      record({ so_tk: '30921000101', declared_at: '2026-11-05', ma_hq: '18A3', ten_hq: '' }),
      record({ so_tk: '30921000102', declared_at: '2026-10-01', ma_hq: '03DA', ten_hq: '' }),
    ];
    const q = queryFor({ period: { from: '2026-11-01', to: '2026-11-30' }, periodIgnored: false, range: 'month' });
    const result = selectPageInMemory(rows, q, CTX);
    expect(result.options.offices).toEqual([{ code: '18A3', name: '18A3' }]);
  });
});

describe('escapeLike', () => {
  it('them mot gach cheo truoc %, _ va gach cheo, khong doi gi khac', () => {
    expect(escapeLike('50%_a\\')).toBe('50\\%\\_a\\\\');
  });
});

describe('co mismatch/pendingMachine — ban song sinh trong bo nho (design 5.5)', () => {
  it('parse giu ca hai co moi', () => {
    const q = parsePageQuery({ flags: 'mismatch,pendingMachine' }, TODAY);
    expect(q.flags).toEqual(['mismatch', 'pendingMachine']);
  });

  it('trong bo nho khong co du lieu may: hai co khong khop dong nao', () => {
    const q = { ...parsePageQuery({ range: 'all' }, TODAY), flags: ['mismatch'] };
    const result = selectPageInMemory(fixture(), q, CTX);
    expect(result.total).toBe(0);
    const q2 = { ...parsePageQuery({ range: 'all' }, TODAY), flags: ['pendingMachine'] };
    const result2 = selectPageInMemory(fixture(), q2, CTX);
    expect(result2.total).toBe(0);
  });

  it('strip trong bo nho co hai nhan moi deu bang 0', () => {
    const q = parsePageQuery({ range: 'all' }, TODAY);
    const result = selectPageInMemory(fixture(), q, CTX);
    expect(result.strip.mismatch).toBe(0);
    expect(result.strip.pendingMachine).toBe(0);
  });
});
