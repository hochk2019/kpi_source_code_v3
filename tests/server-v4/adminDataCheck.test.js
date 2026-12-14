// admin-area-upgrade B4 (design 5.4): nightly data check — runner 3 checks,
// luu/doc ket qua trong config_documents, lich 02:30.
import { describe, expect, it, vi } from 'vitest';

import {
  DATA_CHECK_CONFIG_KEY,
  DATA_CHECK_CRON,
  createNightlyDataCheck,
  readStoredDataCheck,
  runDataChecks,
  writeStoredDataCheck,
} from '../../server-v4/src/modules/admin/dataCheck.ts';

function createFakePool(handler) {
  const calls = [];
  const query = async (sql, params) => {
    calls.push([sql, params]);
    return handler ? handler(sql, params) : { rows: [], rowCount: 0 };
  };
  return { calls, query };
}

describe('runDataChecks — check-mst-departed', () => {
  it('counts MST rows currently assigned to staff who has left; sample holds tax codes', async () => {
    const pool = createFakePool((sql) => {
      if (/mst_assignments/.test(sql)) {
        return { rows: [{ count: '3', sample: ['0100100512', '2301285708', '2300873111'] }] };
      }
      return { rows: [] };
    });
    const result = await runDataChecks(pool, { vietnamToday: () => '2026-12-15' });
    const finding = result.findings.find((f) => f.id === 'check-mst-departed');
    expect(finding).toEqual({ id: 'check-mst-departed', count: 3, sample: ['0100100512', '2301285708', '2300873111'] });

    const [sql, params] = pool.calls.find(([s]) => /mst_assignments/.test(s));
    // "dang gan" = valid_during chua hom nay; "da nghi" = left_on khong sau hom nay.
    expect(sql).toMatch(/valid_during @>/);
    expect(sql).toMatch(/left_on/);
    expect(sql).toMatch(/team_members/);
    expect(params).toContain('2026-12-15');
  });
});

describe('runDataChecks — check-decl-unknown-staff', () => {
  it('counts declarations whose staff snapshot matches no staff name or alias (diacritics-insensitive)', async () => {
    const pool = createFakePool((sql) => {
      if (/FROM team_members/.test(sql)) {
        return {
          rows: [
            { full_name: 'Nguyễn Văn An', aliases: ['An NV'] },
            { full_name: 'Trần Thị Bình', aliases: [] },
          ],
        };
      }
      if (/staff_name_snapshot/.test(sql)) {
        return {
          rows: [
            { staff_name: 'Nguyen Van An', n: '5' }, // khop sau khi bo dau
            { staff_name: 'AN NV', n: '2' }, // khop alias, khong phan biet hoa thuong
            { staff_name: 'Lạc Danh', n: '4' }, // khong khop ai
            { staff_name: 'Ma Vương', n: '3' }, // khong khop ai
          ],
        };
      }
      return { rows: [] };
    });
    const result = await runDataChecks(pool, {
      vietnamToday: () => '2026-12-15',
      now: () => new Date('2026-12-15T10:00:00+07:00').getTime(),
    });
    const finding = result.findings.find((f) => f.id === 'check-decl-unknown-staff');
    // 4 + 3 = 7 to khai; sample la ten khong khop.
    expect(finding.count).toBe(7);
    expect(finding.sample.sort()).toEqual(['Lạc Danh', 'Ma Vương']);

    const [sql, params] = pool.calls.find(([s]) => /staff_name_snapshot/.test(s));
    // chi tinh to khai 90 ngay gan nhat, chua xoa mem, co ten snapshot.
    expect(sql).toMatch(/deleted_at IS NULL/);
    expect(sql).toMatch(/GROUP BY/i);
    expect(params[0]).toBe('2026-09-16'); // 90 ngay truoc 2026-12-15
  });

  it('aliases stored as a jsonb string are parsed too', async () => {
    const pool = createFakePool((sql) => {
      if (/FROM team_members/.test(sql)) {
        return { rows: [{ full_name: 'Nguyễn Văn An', aliases: '["An NV","An Nguyen"]' }] };
      }
      if (/staff_name_snapshot/.test(sql)) {
        return { rows: [{ staff_name: 'An Nguyen', n: '1' }] };
      }
      return { rows: [] };
    });
    const result = await runDataChecks(pool, { vietnamToday: () => '2026-12-15' });
    const finding = result.findings.find((f) => f.id === 'check-decl-unknown-staff');
    expect(finding.count).toBe(0);
  });
});

describe('runDataChecks — check-slips-departed', () => {
  it('counts pending slips of staff who has left; today counts as left', async () => {
    const pool = createFakePool((sql) => {
      if (/kpi_adjustments/.test(sql)) {
        return { rows: [{ count: '2', sample: ['Nguyễn Văn An', 'Trần Thị Bình'] }] };
      }
      return { rows: [] };
    });
    const result = await runDataChecks(pool, { vietnamToday: () => '2026-12-15' });
    const finding = result.findings.find((f) => f.id === 'check-slips-departed');
    expect(finding.count).toBe(2);

    const [sql, params] = pool.calls.find(([s]) => /kpi_adjustments/.test(s));
    expect(sql).toMatch(/status = 'pending'/);
    expect(sql).toMatch(/deleted_at IS NULL/);
    expect(sql).toMatch(/left_on/);
    expect(params).toContain('2026-12-15');
  });
});

describe('runDataChecks — result shape', () => {
  it('always reports all three fixed ids and a ranAt timestamp', async () => {
    const pool = createFakePool(() => ({ rows: [] }));
    const result = await runDataChecks(pool, { vietnamToday: () => '2026-12-15' });
    expect(result.findings.map((f) => f.id).sort()).toEqual([
      'check-decl-unknown-staff',
      'check-mst-departed',
      'check-slips-departed',
    ]);
    for (const finding of result.findings) {
      expect(finding.count).toBe(0);
      expect(finding.sample).toEqual([]);
    }
    expect(typeof result.ranAt).toBe('string');
    expect(Date.parse(result.ranAt)).not.toBeNaN();
  });
});

describe('stored result in config_documents', () => {
  it('writeStoredDataCheck upserts under the fixed key and readStoredDataCheck parses it back', async () => {
    const stored = [];
    const pool = createFakePool((sql, params) => {
      if (/INSERT INTO config_documents/.test(sql)) {
        stored.push(params);
        return { rows: [], rowCount: 1 };
      }
      if (/SELECT/.test(sql) && /config_documents/.test(sql)) {
        return { rows: [{ document: JSON.stringify({ ranAt: '2026-12-15T02:30:00.000Z', findings: [{ id: 'check-mst-departed', count: 3, sample: ['x'] }] }) }] };
      }
      return { rows: [] };
    });

    const result = { ranAt: '2026-12-15T02:30:00.000Z', findings: [{ id: 'check-mst-departed', count: 3, sample: ['x'] }] };
    await writeStoredDataCheck(pool, result);
    expect(stored).toHaveLength(1);
    expect(stored[0][0]).toBe(DATA_CHECK_CONFIG_KEY);
    expect(stored[0][0]).toBe('admin_data_check_v1');
    const written = JSON.parse(stored[0][1]);
    expect(written.findings[0].id).toBe('check-mst-departed');

    const readBack = await readStoredDataCheck(pool);
    expect(readBack.ranAt).toBe('2026-12-15T02:30:00.000Z');
    expect(readBack.findings).toEqual([{ id: 'check-mst-departed', count: 3, sample: ['x'] }]);
  });

  it('readStoredDataCheck returns null when nothing is stored or the document is malformed', async () => {
    const empty = createFakePool(() => ({ rows: [] }));
    expect(await readStoredDataCheck(empty)).toBeNull();

    const malformed = createFakePool(() => ({ rows: [{ document: '{"ranAt": 42}' }] }));
    expect(await readStoredDataCheck(malformed)).toBeNull();
  });

  it('readStoredDataCheck accepts a document already parsed by the driver', async () => {
    const pool = createFakePool(() => ({
      rows: [{ document: { ranAt: '2026-12-15T02:30:00.000Z', findings: [] } }],
    }));
    const readBack = await readStoredDataCheck(pool);
    expect(readBack.ranAt).toBe('2026-12-15T02:30:00.000Z');
  });
});

describe('createNightlyDataCheck (design 5.4: 02:30 moi ngay)', () => {
  it('schedules the fixed cron and dispose stops the job', async () => {
    const scheduled = [];
    const fakeCron = {
      schedule(expression, fn) {
        scheduled.push(expression);
        return { stop: vi.fn() };
      },
    };
    const pool = createFakePool(() => ({ rows: [] }));
    const handle = createNightlyDataCheck({ pool, cron: fakeCron, vietnamToday: () => '2026-12-15' });
    expect(scheduled).toEqual(['30 2 * * *']);
    expect(DATA_CHECK_CRON).toBe('30 2 * * *');
    handle.stop();
  });

  it('a run writes the result into config_documents', async () => {
    let jobFn = null;
    const fakeCron = {
      schedule(_expression, fn) {
        jobFn = fn;
        return { stop: vi.fn() };
      },
    };
    const writes = [];
    const pool = createFakePool((sql) => {
      if (/INSERT INTO config_documents/.test(sql)) {
        writes.push(sql);
        return { rows: [], rowCount: 1 };
      }
      return { rows: [] };
    });
    createNightlyDataCheck({ pool, cron: fakeCron, vietnamToday: () => '2026-12-15' });
    await jobFn();
    expect(writes.length).toBeGreaterThan(0);
  });

  it('a failing run does not crash the scheduler (error is swallowed with a log)', async () => {
    let jobFn = null;
    const fakeCron = {
      schedule(_expression, fn) {
        jobFn = fn;
        return { stop: vi.fn() };
      },
    };
    const pool = { query: async () => { throw new Error('db down'); } };
    createNightlyDataCheck({ pool, cron: fakeCron, vietnamToday: () => '2026-12-15' });
    await expect(jobFn()).resolves.toBeUndefined();
  });
});
