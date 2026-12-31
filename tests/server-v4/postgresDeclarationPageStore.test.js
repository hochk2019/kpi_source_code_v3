import { describe, expect, it } from 'vitest';

import { createPostgresDeclarationPageStore } from '../../server-v4/src/modules/declarations/postgresDeclarationPageStore.ts';
import { parsePageQuery } from '../../server-v4/src/modules/declarations/declarationPageQuery.ts';

const TODAY = '2026-12-06';
const CTX = { activeStamp: 'rs1@2026-11-01', activeApplyFrom: '2026-11-01' };

function fakePool(handler) {
  const calls = [];
  return {
    calls,
    async query(text, values) {
      calls.push({ text, values });
      if (handler) {
        return handler(text, values);
      }
      return { rows: [] };
    },
  };
}

function query(overrides) {
  return { ...parsePageQuery({ range: 'all' }, TODAY), ...overrides };
}

describe('postgresDeclarationPageStore: readPageIds', () => {
  it('loc theo period: dieu kien trong WHERE, gia tri di bang tham so', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    const q = query({ period: { from: '2026-11-01', to: '2026-11-30' }, periodIgnored: false, range: 'month' });
    await store.readPageIds(q, CTX);
    const idCall = pool.calls[0];
    expect(idCall.text).toContain('d.declared_at');
    expect(idCall.values).toContain('2026-11-01');
    expect(idCall.values).toContain('2026-11-30');
    expect(idCall.text).not.toContain('2026-11-01');
  });

  it('mac dinh chi lay to song; deleted=1 chi lay to da xoa mem', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({}), CTX);
    expect(pool.calls[0].text).toContain('d.deleted_at IS NULL');
    pool.calls.length = 0;
    await store.readPageIds(query({ deleted: true }), CTX);
    expect(pool.calls[0].text).toContain('d.deleted_at IS NOT NULL');
  });

  it('q chi co so: LIKE bat dau tren so to khai, so day du va MST', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ q: '30921364' }), CTX);
    const call = pool.calls[0];
    expect(call.text).toContain('d.declaration_no');
    expect(call.text).toContain('d.declaration_no_raw');
    expect(call.text).toContain('d.tax_code');
    expect(call.values).toContain('30921364');
  });

  it('q ky tu: ILIKE chua trong so, MST, cong ty, nhan vien', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ q: 'alpha' }), CTX);
    const call = pool.calls[0];
    expect(call.text).toMatch(/ILIKE/i);
    expect(call.text).toContain('d.company_name');
    expect(call.text).toContain('d.staff_name_snapshot');
    expect(call.values).toContain('alpha');
  });

  it('q la "%\' OR 1=1 --": mot tham so da escape, khong xuat hien trong SQL text', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ q: "%' OR 1=1 --" }), CTX);
    const call = pool.calls[0];
    expect(call.text).not.toContain("OR 1=1");
    expect(call.values).toContain("\\%' OR 1=1 --");
    expect(call.text).toContain("ESCAPE");
  });

  it('noStaff va noTeam: dieu kien trong SQL', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ flags: ['noStaff', 'noTeam'] }), CTX);
    const call = pool.calls[0];
    expect(call.text).toMatch(/staff_name_snapshot'?[)\s]*=\s*''/);
    expect(call.text).toMatch(/team_name_snapshot'?[)\s]*=\s*''/);
  });

  it('flags=stale voi stamp rs1@2026-11-01: dung SQL cua design 3.2, stamp la tham so', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ flags: ['stale'] }), CTX);
    const call = pool.calls[0];
    expect(call.text).toContain('EXISTS (SELECT 1 FROM declaration_license_codes c WHERE c.declaration_id = d.id');
    expect(call.text).toContain("COALESCE(d.license_rule_stamp, '') <> 'manual'");
    expect(call.text).toContain('d.reviewed');
    expect(call.values).toContain('rs1@2026-11-01');
    expect(call.values).toContain('2026-11-01');
    expect(call.text).not.toContain('rs1@2026-11-01');
  });

  it('staff __none__: chi to chua co nhan vien; staff ten: khop tuyet doi bang tham so', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ staff: 'Lê Thị Mai' }), CTX);
    const call = pool.calls[0];
    expect(call.text).toContain('d.staff_name_snapshot');
    expect(call.values).toContain('Lê Thị Mai');
    expect(call.text).not.toContain('Lê Thị Mai');
  });

  it('kind export va import: dieu kien is_export', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ kind: 'export' }), CTX);
    expect(pool.calls[0].text).toMatch(/is_export IS TRUE/);
    pool.calls.length = 0;
    await store.readPageIds(query({ kind: 'import' }), CTX);
    expect(pool.calls[0].text).toMatch(/is_export IS NOT TRUE/);
  });

  it('hq 18A3: khop khong phan biet hoa thuong tren customs_office_code, gia tri di bang tham so', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ hq: '18A3' }), CTX);
    const call = pool.calls[0];
    expect(call.text).toMatch(/UPPER\(d\.customs_office_code\)\s*=\s*\$\d+/);
    expect(call.values).toContain('18A3');
    expect(call.text).not.toContain("'18A3'");
  });

  it('hq __none__: chi to trong customs_office_code', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ hq: '__none__' }), CTX);
    const call = pool.calls[0];
    expect(call.text).toMatch(/d\.customs_office_code IS NULL OR d\.customs_office_code = ''/);
  });

  it('co va duplicate va late: dieu kien trong SQL', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ flags: ['co', 'duplicate', 'late'] }), CTX);
    const call = pool.calls[0];
    expect(call.text).toMatch(/co_line_count.*>\s*0/);
    expect(call.text).toContain('HAVING');
    expect(call.text).toContain('d.late_arrival_at IS NOT NULL');
  });

  it('sort mac dinh: ORDER BY ngay giam dan tie-break so va nhanh giam dan', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({}), CTX);
    const call = pool.calls.find((c) => c.text.includes('LIMIT'));
    expect(call.text).toMatch(/ORDER BY d\.declared_at DESC/);
    expect(call.text).toMatch(/d\.declaration_no DESC/);
    expect(call.text).toMatch(/d\.branch_code DESC/);
  });

  it('trang vuot cuoi: ve trang cuoi, total tu count', async () => {
    const pool = fakePool((text) => {
      if (text.includes('count(*)')) {
        return { rows: [{ total: '5' }] };
      }
      return { rows: [{ id: 'x' }] };
    });
    const store = createPostgresDeclarationPageStore(pool);
    const result = await store.readPageIds(query({ page: 3, pageSize: 25 }), CTX);
    expect(result.total).toBe(5);
    expect(result.page).toBe(1);
    const idCall = pool.calls.find((c) => c.text.includes('LIMIT'));
    expect(idCall.values).toContain(25);
    expect(idCall.values).toContain(0);
  });
});

describe('postgresDeclarationPageStore: readRowsByIds', () => {
  it('trả tên viết tắt riêng, giữ nguyên nhãn gốc và MST bên thuê', async () => {
    const pool = fakePool(() => ({rows:[{
      declaration_id:'a', agency_text:'Tên đầy đủ trên tờ', payer_tax_code:'0109479729',
      payer_state:'agency', agency_display_name:'PHOENIX',
    }]}));
    expect(await createPostgresDeclarationPageStore(pool).readRowsByIds(['a'])).toMatchObject([{
      agency:'Tên đầy đủ trên tờ', payerTaxCode:'0109479729', agencyDisplayName:'PHOENIX',
    }]);
    expect(pool.calls[0].text).toContain("payer_decision->>'payerTaxCode'");
    expect(pool.calls[0].text).toContain('partner_names');
  });

  it('giu dung thu tu ids yeu cau khi pool tra thu tu khac', async () => {
    const pool = fakePool(() => ({
      rows: [
        { declaration_id: 'a', declaration_no: '111', branch_code: 'HCM', declared_at: '2026-11-01' },
        { declaration_id: 'b', declaration_no: '222', branch_code: 'HAN', declared_at: '2026-11-02' },
      ],
    }));
    const store = createPostgresDeclarationPageStore(pool);
    const rows = await store.readRowsByIds(['b', 'a']);
    expect(rows.map((row) => row.declaration_id)).toEqual(['b', 'a']);
    const call = pool.calls[0];
    expect(call.text).toContain('d.id = ANY(');
    expect(call.values[0]).toEqual(['b', 'a']);
    expect(call.text).toContain('late_arrival_at');
    expect(call.text).toContain('created_at');
    expect(call.text).toContain('deleted_at');
  });
});

describe('postgresDeclarationPageStore: readStrip', () => {
  it('mot cau SELECT voi count FILTER cho tong va tung nhan', async () => {
    const pool = fakePool(() => ({
      rows: [{ total: '9', nostaff: '1', noteam: '2', stale: '3', late: '0', unreviewed: '8', mismatch: '4', pendingmachine: '2' }],
    }));
    const store = createPostgresDeclarationPageStore(pool);
    const strip = await store.readStrip({ from: '2026-11-01', to: '2026-11-30' }, CTX);
    expect(pool.calls.length).toBe(1);
    const call = pool.calls[0];
    expect(call.text).toContain('FILTER');
    expect(call.text).toContain('d.deleted_at IS NULL');
    expect(strip).toEqual({ total: 9, noStaff: 1, noTeam: 2, stale: 3, late: 0, unreviewed: 8, mismatch: 4, pendingMachine: 2 });
  });

  it('khong period: khong dieu kien ngay', async () => {
    const pool = fakePool(() => ({ rows: [{ total: '0', nostaff: '0', noteam: '0', stale: '0', late: '0', unreviewed: '0' }] }));
    const store = createPostgresDeclarationPageStore(pool);
    await store.readStrip(null, CTX);
    expect(pool.calls[0].text).not.toContain('d.declared_at >=');
  });
});

describe('postgresDeclarationPageStore: readOptions', () => {
  it('tra danh sach distinct khac rong, xep tang dan', async () => {
    const pool = fakePool((text) => {
      if (text.includes('staff_name_snapshot')) {
        return { rows: [{ v: 'Đặng Thu Hà' }, { v: 'Lê Thị Mai' }] };
      }
      if (text.includes('team_name_snapshot')) {
        return { rows: [{ v: 'Tổ 1' }] };
      }
      return { rows: [{ v: 'A11' }] };
    });
    const store = createPostgresDeclarationPageStore(pool);
    const options = await store.readOptions({ from: '2026-11-01', to: '2026-11-30' });
    expect(options.staff).toEqual(['Đặng Thu Hà', 'Lê Thị Mai']);
    expect(options.teams).toEqual(['Tổ 1']);
    expect(options.types).toEqual(['A11']);
    // Ba query staff/teams/types cung dang DISTINCT; query offices (hq_office_catalog) la
    // GROUP BY + JOIN theo thiet ke hq-office-stats nen khong nam trong nhom assert nay.
    const distinctCalls = pool.calls.filter((call) => !call.text.includes('hq_office_catalog'));
    expect(distinctCalls.length).toBe(3);
    for (const call of distinctCalls) {
      expect(call.text).toMatch(/DISTINCT/);
      expect(call.text).toMatch(/ORDER BY 1/);
      expect(call.text).toMatch(/<>\s*''/);
    }
  });

  it('offices: viet hoa ma, join hq_office_catalog lay ten hien thi, fallback ten goc roi ma (spec hq-office-stats)', async () => {
    const pool = fakePool((text) => {
      if (text.includes('hq_office_catalog')) {
        return {
          rows: [
            { code: '01PR', name: 'HQ Vĩnh Phúc' },
            { code: '18A3', name: 'HQ Bắc Ninh' },
          ],
        };
      }
      return { rows: [] };
    });
    const store = createPostgresDeclarationPageStore(pool);
    const options = await store.readOptions({ from: '2026-11-01', to: '2026-11-30' });
    expect(options.offices).toEqual([
      { code: '01PR', name: 'HQ Vĩnh Phúc' },
      { code: '18A3', name: 'HQ Bắc Ninh' },
    ]);
    const officeCall = pool.calls.find((call) => call.text.includes('hq_office_catalog'));
    expect(officeCall).toBeDefined();
    expect(officeCall.text).toMatch(/UPPER\(d\.customs_office_code\)/);
    expect(officeCall.text).toMatch(/LEFT JOIN hq_office_catalog/);
    expect(officeCall.text).toMatch(/d\.deleted_at IS NULL/);
    expect(officeCall.values).toContain('2026-11-01');
    expect(officeCall.values).toContain('2026-11-30');
  });

  it('offices khong co period (range all): van liet ke, khong dieu kien ngay', async () => {
    const pool = fakePool((text) => {
      if (text.includes('hq_office_catalog')) {
        return { rows: [{ code: '18A3', name: '18A3' }] };
      }
      return { rows: [] };
    });
    const store = createPostgresDeclarationPageStore(pool);
    const options = await store.readOptions(null);
    expect(options.offices).toEqual([{ code: '18A3', name: '18A3' }]);
    const officeCall = pool.calls.find((call) => call.text.includes('hq_office_catalog'));
    expect(officeCall.text).not.toContain('declared_at >=');
  });
});

describe('postgresDeclarationPageStore: readDuplicateNumbers', () => {
  it('chi tra so co hon mot dong song', async () => {
    const pool = fakePool(() => ({ rows: [{ declaration_no: '30921000005' }] }));
    const store = createPostgresDeclarationPageStore(pool);
    const result = await store.readDuplicateNumbers(['30921000005', '30921000001']);
    expect(result).toEqual(['30921000005']);
    const call = pool.calls[0];
    expect(call.text).toContain('HAVING');
    expect(call.text).toContain('d.deleted_at IS NULL');
    expect(call.values[0]).toEqual(['30921000005', '30921000001']);
  });

  it('mang rong: khong goi pool', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    const result = await store.readDuplicateNumbers([]);
    expect(result).toEqual([]);
    expect(pool.calls.length).toBe(0);
  });
});

describe('postgresDeclarationPageStore: readKeys', () => {
  it('tra so va nhanh, gioi han 500, theo thu tu sort', async () => {
    const pool = fakePool(() => ({ rows: [{ declaration_no: '30921000005', branch_code: 'HAN' }] }));
    const store = createPostgresDeclarationPageStore(pool);
    const keys = await store.readKeys(query({}), CTX);
    expect(keys).toEqual(['30921000005_HAN']);
    const call = pool.calls[0];
    expect(call.text).toContain('LIMIT');
    expect(call.values).toContain(500);
    expect(call.text).toContain('d.branch_code');
  });
});

describe('postgresDeclarationPageStore: co loc mismatch/pendingMachine (design 5.5)', () => {
  it('co mismatch: WHERE co v.state = mismatch, moi truy van trang deu join view', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ flags: ['mismatch'] }), CTX);
    expect(pool.calls.length).toBeGreaterThan(0);
    for (const call of pool.calls) {
      expect(call.text).toContain('declaration_operator_view');
      expect(call.text).toContain("v.state = 'mismatch'");
    }
  });

  it('co pendingMachine: WHERE co v.state = pending_machine', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ flags: ['pendingMachine'] }), CTX);
    for (const call of pool.calls) {
      expect(call.text).toContain("v.state = 'pending_machine'");
    }
  });

  it('khong hai co: truy van trang KHONG join view (tranh tinh view cho moi dong)', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readPageIds(query({ flags: ['noStaff'] }), CTX);
    for (const call of pool.calls) {
      expect(call.text).not.toContain('declaration_operator_view');
    }
  });
});

describe('postgresDeclarationPageStore: operator tren dong (design 5.5)', () => {
  const baseRow = {
    declaration_id: 'a',
    declaration_no: '111',
    branch_code: 'HCM',
    declared_at: '2026-11-01',
  };

  it('dong co facts: operator duoc map tu view + facts, SQL join ca hai', async () => {
    const pool = fakePool(() => ({
      rows: [
        {
          ...baseRow,
          op_facts_no: '111',
          op_state: 'mismatch',
          op_actual_staff: 'Nguyễn Văn A',
          op_transmit_pc: 'PC01',
          op_transmit_source: 'official',
          op_official_pc: 'PC01',
          op_official_at: '2026-11-01T10:00:00',
          op_provisional_pc: null,
          op_provisional_at: null,
          op_draft_pc: 'PC02',
          op_draft_fields: 3,
          op_is_import_xml: true,
        },
      ],
    }));
    const store = createPostgresDeclarationPageStore(pool);
    const rows = await store.readRowsByIds(['a']);
    expect(rows[0].operator).toEqual({
      state: 'mismatch',
      actualStaff: 'Nguyễn Văn A',
      transmitPc: 'PC01',
      transmitSource: 'official',
      officialPc: 'PC01',
      officialAt: '2026-11-01T10:00:00',
      provisionalPc: '',
      provisionalAt: '',
      draftPc: 'PC02',
      draftFields: 3,
      isImportXml: true,
    });
    const sql = pool.calls[0].text;
    expect(sql).toContain('LEFT JOIN declaration_operator_view v ON v.declaration_id = d.id');
    expect(sql).toContain('LEFT JOIN declaration_operators f ON f.declaration_no = d.declaration_no');
    expect(sql).toContain('v.state');
  });

  it('dong khong co facts: operator null', async () => {
    const pool = fakePool(() => ({
      rows: [
        {
          ...baseRow,
          op_facts_no: null,
          op_state: null,
          op_actual_staff: null,
          op_transmit_pc: null,
          op_transmit_source: null,
          op_official_pc: null,
          op_official_at: null,
          op_provisional_pc: null,
          op_provisional_at: null,
          op_draft_pc: null,
          op_draft_fields: null,
          op_is_import_xml: null,
        },
      ],
    }));
    const store = createPostgresDeclarationPageStore(pool);
    const rows = await store.readRowsByIds(['a']);
    expect(rows[0].operator).toBeNull();
  });

  it('strip: SQL join view va dem ca hai nhan', async () => {
    const pool = fakePool(() => ({
      rows: [{ total: '5', nostaff: '0', noteam: '0', stale: '0', late: '0', unreviewed: '5', mismatch: '2', pendingmachine: '1' }],
    }));
    const store = createPostgresDeclarationPageStore(pool);
    const strip = await store.readStrip({ from: '2026-11-01', to: '2026-11-30' }, CTX);
    expect(strip.mismatch).toBe(2);
    expect(strip.pendingMachine).toBe(1);
    const sql = pool.calls[0].text;
    expect(sql).toContain('declaration_operator_view');
    expect(sql).toContain("v.state = 'mismatch'");
    expect(sql).toContain("v.state = 'pending_machine'");
  });
});

describe('postgresDeclarationPageStore: day bo loc id vao view (perf-read-speedup A1)', () => {
  it('rows: join view co them v.declaration_id = ANY($1::text[])', async () => {
    const pool = fakePool();
    const store = createPostgresDeclarationPageStore(pool);
    await store.readRowsByIds(['a']);
    const sql = pool.calls[0].text;
    expect(sql).toContain(
      'LEFT JOIN declaration_operator_view v ON v.declaration_id = d.id AND v.declaration_id = ANY($1::text[])',
    );
    expect(sql).toContain('WHERE d.id = ANY($1::text[])');
  });

  it('strip co period: join view loc theo id trong ky, dung lai tham so ngay $1/$2', async () => {
    const pool = fakePool(() => ({ rows: [{ total: '0' }] }));
    const store = createPostgresDeclarationPageStore(pool);
    await store.readStrip({ from: '2026-11-01', to: '2026-11-30' }, CTX);
    const call = pool.calls[0];
    expect(call.text).toContain(
      'AND v.declaration_id = ANY(ARRAY(SELECT dd.id FROM declarations dd ' +
        'WHERE dd.deleted_at IS NULL AND dd.declared_at >= $1::date AND dd.declared_at <= $2::date))',
    );
    expect(call.values.slice(0, 2)).toEqual(['2026-11-01', '2026-11-30']);
    expect(call.values.length).toBe(4);
  });

  it('strip khong period: giu join view nhu cu, khong subselect id', async () => {
    const pool = fakePool(() => ({ rows: [{ total: '0' }] }));
    const store = createPostgresDeclarationPageStore(pool);
    await store.readStrip(null, CTX);
    const call = pool.calls[0];
    expect(call.text).toContain('LEFT JOIN declaration_operator_view v ON v.declaration_id = d.id WHERE');
    expect(call.text).not.toContain('ANY(ARRAY(SELECT dd.id');
  });
});
