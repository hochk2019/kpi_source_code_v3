import { describe, expect, it, vi } from 'vitest';

import { PostgresAgencyCatalogStore } from '../../server-v4/src/modules/hq-agencies/postgresAgencyCatalogStore.ts';

const catalogRow = (overrides = {}) => ({
  id: 'a1',
  tax_code: '',
  full_name: '',
  short_name: 'FCL',
  label: 'FCL',
  label_normalized: 'fcl',
  usage_count: 2,
  updated_at: new Date('2026-11-30T01:02:03.000Z'),
  ...overrides,
});

function createPool({ rows = [], insertId = 'a1', rowCount = 1 } = {}) {
  const log = [];
  const query = vi.fn(async (sql, params) => {
    log.push([sql, params]);
    if (/^INSERT INTO customs_agencies/.test(sql)) return { rows: [{ id: insertId }], rowCount: 1 };
    if (/^SELECT[\s\S]+FROM customs_agencies/.test(sql)) return { rows, rowCount: rows.length };
    return { rows: [], rowCount };
  });
  return { log, query };
}

describe('PostgresAgencyCatalogStore', () => {
  it('đọc danh mục bằng một truy vấn có subquery gom usageCount, sắp xếp theo label', async () => {
    const pool = createPool({ rows: [catalogRow()] });
    const items = await new PostgresAgencyCatalogStore(pool).listItems();

    expect(items).toEqual([{ id: 'a1', taxCode: '', fullName: '', shortName: 'FCL', label: 'FCL', labelNormalized: 'fcl', usageCount: 2, needsReview: true, updatedAt: '2026-11-30T01:02:03.000Z' }]);
    expect(pool.log).toHaveLength(1);
    expect(pool.log[0][0]).toContain('GROUP BY agent_name_normalized');
    expect(pool.log[0][0]).toContain('COUNT(DISTINCT binding_id)::int AS usage_count');
    expect(pool.log[0][0]).toContain('ORDER BY c.label ASC, c.id ASC');
  });

  it('tạo đại lý: lưu label_normalized bằng normalizeAgentName và actor cập nhật', async () => {
    const pool = createPool({ rows: [catalogRow({ label: 'Đại Lý Á Châu', label_normalized: 'dai ly a chau' })] });
    await new PostgresAgencyCatalogStore(pool).createItem({
      taxCode: '0999000021',
      fullName: 'Công ty Đại Lý Á Châu',
      shortName: 'Đại Lý Á Châu',
      label: 'Đại Lý Á Châu',
      labelNormalized: 'ignored',
    }, 'admin');

    const insert = pool.log.find(([sql]) => /^INSERT INTO customs_agencies/.test(sql));
    expect(insert[1]).toEqual(['0999000021', 'Công ty Đại Lý Á Châu', 'Đại Lý Á Châu', 'Đại Lý Á Châu', 'dai ly a chau', 'admin']);
    expect(pool.log.at(-1)[0]).toContain('WHERE c.id = $1::uuid');
    expect(pool.log.at(-1)[1]).toEqual(['a1']);
  });

  it('cập nhật: không có hàng nào bị ảnh hưởng thì trả null', async () => {
    const pool = createPool({ rowCount: 0 });
    const result = await new PostgresAgencyCatalogStore(pool).updateItem('missing', {
      taxCode: '', fullName: '', shortName: 'FCL', label: 'FCL', labelNormalized: 'fcl',
    }, 'admin');
    expect(result).toBeNull();
    expect(pool.log).toHaveLength(1);
  });

  it('xóa: trả đúng rowCount và tìm nhãn bằng ANY một mảng chuẩn hoá', async () => {
    const pool = createPool({ rowCount: 1 });
    const store = new PostgresAgencyCatalogStore(pool);
    expect(await store.deleteItem('a1')).toBe(true);
    expect(pool.log[0][0]).toContain('DELETE FROM customs_agencies c');
    expect(pool.log[0][0]).toContain('NOT EXISTS (SELECT 1 FROM tax_code_agency_binding_agents a');
    expect(pool.log[0][0]).toContain('a.agent_name_normalized = c.label_normalized');
    expect(pool.log[0][1]).toEqual(['a1']);

    pool.query.mockImplementationOnce(async (sql, params) => {
      pool.log.push([sql, params]);
      return { rows: [{ id: 'a1', label: 'FCL', label_normalized: 'fcl' }], rowCount: 1 };
    });
    expect(await store.findByNormalizedLabels(['fcl'])).toEqual([{ id: 'a1', label: 'FCL', labelNormalized: 'fcl' }]);
    expect(pool.log.at(-1)[0]).toContain('label_normalized = ANY($1::text[])');
    expect(pool.log.at(-1)[1]).toEqual([['fcl']]);
    expect(await store.findByNormalizedLabels([])).toEqual([]);
  });

  it('M06: tổng quan đại lý lấy tên nhân viên hiện hành, kể cả khi đã nghỉ', async () => {
    const pool = createPool();
    pool.query.mockImplementation(async (sql, params) => {
      pool.log.push([sql, params]);
      if (/FROM mst_assignments/.test(sql)) {
        return {
          rows: [{
            tax_code: '0100000001',
            person_import_name: 'Tên mới',
            person_export_name: '',
            company_name: 'Công ty A',
          }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    });

    const facts = await new PostgresAgencyCatalogStore(pool).readOverviewFacts('2026-12-25');
    const staffSql = pool.log.map(([sql]) => sql).find((sql) => /FROM mst_assignments/.test(sql));
    expect(staffSql).toContain('LEFT JOIN team_members');
    expect(staffSql).toContain('full_name');
    expect(facts.staff[0]).toMatchObject({ taxCode: '0100000001', personImport: 'Tên mới' });
  });
});
