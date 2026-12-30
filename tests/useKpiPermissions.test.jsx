import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useKpiPermissions } from '@/hooks/useKpiPermissions.js';

describe('useKpiPermissions', () => {
  it('returns guest defaults when auth is null', () => {
    const { result } = renderHook(() => useKpiPermissions(null));

    expect(result.current.effectiveAuth).toMatchObject({
      username: 'guest',
      role: 'viewer',
    });
    expect(result.current.canImportEdit).toBe(false);
    expect(result.current.canExportReports).toBe(true); // !== false default
  });

  it('maps permission flags from auth', () => {
    const auth = {
      username: 'alice',
      role: 'admin',
      permissions: {
        importEdit: true,
        mstEdit: true,
        rulesEdit: true,
        accountManage: true,
        reportsExport: false,
      },
    };
    const { result } = renderHook(() => useKpiPermissions(auth));

    expect(result.current.canImportEdit).toBe(true);
    expect(result.current.canMstEdit).toBe(true);
    expect(result.current.canRulesEdit).toBe(true);
    expect(result.current.canExportReports).toBe(false);
  });

  it('treats missing permissions as empty object without crashing', () => {
    const auth = { username: 'bob', role: 'viewer' }; // no permissions key
    const { result } = renderHook(() => useKpiPermissions(auth));

    expect(result.current.canImportEdit).toBe(false);
    expect(result.current.canExportReports).toBe(true);
  });

  it.each([
    [{ role: 'manager', permissions: { rulesEdit: true } }, false],
    [{ role: 'admin', permissions: { rulesEdit: false } }, false],
    [{ role: 'admin', permissions: { rulesEdit: true }, viewAs: { role: 'manager' } }, false],
  ])('reserves edit for the active administrator session', (auth, expected) => {
    expect(renderHook(() => useKpiPermissions(auth)).result.current.canRulesEdit).toBe(expected);
  });



  it('returns stable reference when auth does not change (CQ-002)', () => {
    const auth = { username: 'alice', role: 'admin', permissions: { importEdit: true } };
    const { result, rerender } = renderHook(({ a }) => useKpiPermissions(a), {
      initialProps: { a: auth },
    });

    const firstResult = result.current;
    rerender({ a: auth });
    const secondResult = result.current;

    // Same auth reference → same hook return reference
    expect(secondResult).toBe(firstResult);
  });

  it('returns stable reference when auth permissions is falsy (CQ-002 regression guard)', () => {
    const auth = { username: 'guest', role: 'viewer' }; // no permissions
    const { result, rerender } = renderHook(({ a }) => useKpiPermissions(a), {
      initialProps: { a: auth },
    });

    const firstResult = result.current;
    rerender({ a: auth });
    const secondResult = result.current;

    // CRITICAL: must be same reference even when permissions is falsy
    // (previously failed because `auth.permissions || {}` created new {} every render)
    expect(secondResult).toBe(firstResult);
  });

  it('updates result when auth reference changes', () => {
    const authA = { permissions: { importEdit: true } };
    const authB = { permissions: { importEdit: false, mstEdit: true } };
    const { result, rerender } = renderHook(({ a }) => useKpiPermissions(a), {
      initialProps: { a: authA },
    });

    expect(result.current.canImportEdit).toBe(true);
    expect(result.current.canMstEdit).toBe(false);

    rerender({ a: authB });

    expect(result.current.canImportEdit).toBe(false);
    expect(result.current.canMstEdit).toBe(true);
  });
});
