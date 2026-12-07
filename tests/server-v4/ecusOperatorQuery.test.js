import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ECUS_OPERATOR_QUERY, MAX_OPERATOR_RANGE_DAYS } = require('@kpi/backend-shared/ecus');

describe('ECUS_OPERATOR_QUERY text (design 4)', () => {
  it('contains no mutation keywords as whole words', () => {
    const banned = /\b(INSERT|UPDATE|DELETE|MERGE|DROP|ALTER|CREATE|TRUNCATE|EXEC|EXECUTE|INTO)\b/giu;
    expect(ECUS_OPERATOR_QUERY.match(banned)).toBeNull();
  });

  it('has @from and @to parameters', () => {
    expect(ECUS_OPERATOR_QUERY).toContain('@from');
    expect(ECUS_OPERATOR_QUERY).toContain('@to');
  });

  it('every dbo. reference carries WITH (NOLOCK)', () => {
    const dboCount = (ECUS_OPERATOR_QUERY.match(/dbo\./giu) ?? []).length;
    const nolockCount = (ECUS_OPERATOR_QUERY.match(/WITH\s*\(NOLOCK\)/giu) ?? []).length;
    expect(dboCount).toBeGreaterThan(0);
    expect(dboCount).toBe(nolockCount);
  });

  it('has no semicolon', () => {
    expect(ECUS_OPERATOR_QUERY).not.toContain(';');
  });

  it('does not use the reserved alias off', () => {
    expect(ECUS_OPERATOR_QUERY).not.toMatch(/ AS off\b/iu);
  });

  it('reads only the expected ECUS tables', () => {
    const tables = new Set(ECUS_OPERATOR_QUERY.match(/dbo\.[A-Za-z0-9_]+/giu).map((t) => t.toUpperCase()));
    expect([...tables].sort()).toEqual(['DBO.DLOGINFO', 'DBO.DTBLP', 'DBO.DTOKHAIMD', 'DBO.SYSUSER_EDITLOG']);
  });

  it('MAX_OPERATOR_RANGE_DAYS is 7', () => {
    expect(MAX_OPERATOR_RANGE_DAYS).toBe(7);
  });
});
