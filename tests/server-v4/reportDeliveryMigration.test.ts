import { describe, expect, it } from 'vitest';

import { allMigrations } from '../../server-v4/src/migration/files/index.ts';

describe('migration report_delivery_runs', () => {
  it('thêm bảng nhật ký gửi, unique theo lịch và kỳ, chạy lại được', () => {
    const migration = allMigrations.find((entry) => entry.name === 'report_delivery_runs');
    expect(migration).toBeDefined();
    expect(migration!.version).toBe(34);
    expect(migration!.up).toContain('CREATE TABLE IF NOT EXISTS report_delivery_runs');
    expect(migration!.up).toContain('schedule_id');
    expect(migration!.up).toContain('period_key');
    expect(migration!.up).toMatch(/UNIQUE.*schedule_id.*period_key|schedule_id,\s*period_key/s);
    expect(migration!.up).not.toMatch(/CREATE (TABLE|INDEX) (?!IF NOT EXISTS)/);
    expect(migration!.down).toContain('DROP TABLE IF EXISTS report_delivery_runs');
  });
});
