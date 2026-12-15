import { describe, expect, it } from 'vitest';

// admin-area-upgrade C2 (design 8.4 buoc 7a/7b/7e/7f): ham thuan cua ke hoach khoi phuc.
// Gia tri mong doi lay tu bang test cua tasks.md C2, khong tinh lai bang code.

import {
  chooseRestoreSet,
  computeNextvalCount,
  insertableColumns,
  sortTablesByDependency,
} from '../../server-v4/src/modules/admin/backup/restorePlan.ts';

describe('C2 — sortTablesByDependency (cha truoc con)', () => {
  it('declarations→import_jobs, declaration_license_codes→declarations → import_jobs, declarations, declaration_license_codes', () => {
    const order = sortTablesByDependency(
      ['declarations', 'import_jobs', 'declaration_license_codes'],
      [
        { child: 'declarations', parent: 'import_jobs' },
        { child: 'declaration_license_codes', parent: 'declarations' },
      ],
    );
    expect(order).toEqual(['import_jobs', 'declarations', 'declaration_license_codes']);
  });

  it('FK a→b, b→a → throw restore_unsupported', () => {
    let caught = null;
    try {
      sortTablesByDependency(['a', 'b'], [
        { child: 'a', parent: 'b' },
        { child: 'b', parent: 'a' },
      ]);
    } catch (error) {
      caught = error;
    }
    expect(caught).not.toBeNull();
    expect(caught.code).toBe('restore_unsupported');
  });

  it('bang co FK toi chinh no → khong loi', () => {
    expect(sortTablesByDependency(['teams'], [{ child: 'teams', parent: 'teams' }])).toEqual(['teams']);
  });

  it('FK toi bang ngoai danh sach bi bo qua', () => {
    expect(
      sortTablesByDependency(['declarations'], [{ child: 'declarations', parent: 'import_jobs' }]),
    ).toEqual(['declarations']);
  });
});

describe('C2 — chooseRestoreSet (T5)', () => {
  it('file declarations/system_events/auth_sessions/ghost; hien co declarations, system_events 120 dong, auth_sessions → declarations', () => {
    expect(
      chooseRestoreSet({
        fileTables: ['declarations', 'system_events', 'auth_sessions', 'ghost'],
        currentTables: ['declarations', 'system_events', 'auth_sessions'],
        emptyNow: [],
      }),
    ).toEqual(['declarations']);
  });

  it('cung vay nhung system_events dang rong → declarations, system_events', () => {
    expect(
      chooseRestoreSet({
        fileTables: ['declarations', 'system_events', 'auth_sessions', 'ghost'],
        currentTables: ['declarations', 'system_events', 'auth_sessions'],
        emptyNow: ['system_events'],
      }),
    ).toEqual(['declarations', 'system_events']);
  });

  it('_migrations va _cutover_backfill_checkpoint khong bao gio vao, ke ca khi rong', () => {
    expect(
      chooseRestoreSet({
        fileTables: ['_migrations', '_cutover_backfill_checkpoint', 'teams'],
        currentTables: ['_migrations', '_cutover_backfill_checkpoint', 'teams'],
        emptyNow: ['_migrations', '_cutover_backfill_checkpoint'],
      }),
    ).toEqual(['teams']);
  });
});

describe('C2 — insertableColumns', () => {
  it('id (never), name_fold (is_generated ALWAYS), seq (identity ALWAYS) → chi id', () => {
    expect(
      insertableColumns([
        { column_name: 'id', is_generated: 'NEVER', identity_generation: null },
        { column_name: 'name_fold', is_generated: 'ALWAYS', identity_generation: null },
        { column_name: 'seq', is_generated: 'NEVER', identity_generation: 'ALWAYS' },
      ]),
    ).toEqual(['id']);
  });

  it('identity BY DEFAULT van insert duoc', () => {
    expect(
      insertableColumns([{ column_name: 'id', is_generated: 'NEVER', identity_generation: 'BY DEFAULT' }]),
    ).toEqual(['id']);
  });
});

describe('C2 — computeNextvalCount (design 8.4 buoc 7f)', () => {
  it('last_value 10, is_called true, max 10 → 0', () => {
    expect(computeNextvalCount({ max: 10, lastValue: 10, isCalled: true })).toBe(0);
  });

  it('last_value 10, is_called true, max 25 → 16', () => {
    expect(computeNextvalCount({ max: 25, lastValue: 10, isCalled: true })).toBe(16);
  });

  it('last_value 1, is_called false, max 3 → 4', () => {
    expect(computeNextvalCount({ max: 3, lastValue: 1, isCalled: false })).toBe(4);
  });

  it('bang rong (max null) → 0', () => {
    expect(computeNextvalCount({ max: null, lastValue: 10, isCalled: true })).toBe(0);
  });

  it('last_value 1, is_called false, max 1 (nextval ke tiep tra 1 = trung) → 2 theo cong thuc max − last + 2', () => {
    expect(computeNextvalCount({ max: 1, lastValue: 1, isCalled: false })).toBe(2);
  });

  it('sequence da vuot max (last_value 50, max 20) → 0', () => {
    expect(computeNextvalCount({ max: 20, lastValue: 50, isCalled: true })).toBe(0);
  });
});
