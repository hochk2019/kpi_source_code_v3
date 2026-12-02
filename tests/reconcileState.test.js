import { describe, expect, it } from 'vitest';
import { rowReconcileState } from '../src/components/dataImporter/reconcile/reconcileState.js';

const activeRule = {
  id: 'rule-v2',
  updatedAt: '2026-01-01T00:00:00.000Z',
  applyFrom: '2026-01-01',
};
const ACTIVE_STAMP = 'rule-v2@2026-01-01T00:00:00.000Z';

describe('rowReconcileState', () => {
  it('tra thang truong licenseReconcileState cua server, khong tinh lai', () => {
    // dữ liệu phụ cố tình mâu thuẫn: nếu tính lại sẽ ra none,
    // nhưng server đã xếp current thì phải giữ nguyên current
    const row = { licenseReconcileState: 'current', licenseSourceCodes: [] };
    expect(rowReconcileState(row, activeRule)).toBe('current');
  });

  it('cache row co 2 ma goc, dau rong -> stale', () => {
    const row = {
      licenseSourceCodes: ['A1', 'A2'],
      licenseRuleStamp: '',
      date: '15/01/2026',
    };
    expect(rowReconcileState(row, activeRule)).toBe('stale');
  });

  it('dau khop bo quy tac hien tai -> current', () => {
    const row = {
      licenseSourceCodes: ['A1'],
      licenseRuleStamp: ACTIVE_STAMP,
      date: '15/01/2026',
    };
    expect(rowReconcileState(row, activeRule)).toBe('current');
  });

  it('dau manual -> manual', () => {
    const row = {
      licenseSourceCodes: ['A1'],
      licenseRuleStamp: 'manual',
      date: '15/01/2026',
    };
    expect(rowReconcileState(row, activeRule)).toBe('manual');
  });

  it('dau cu + da ra soat tay -> frozen', () => {
    const row = {
      licenseSourceCodes: ['A1'],
      licenseRuleStamp: 'rule-v1@2025-01-01T00:00:00.000Z',
      reviewed: true,
      date: '15/01/2026',
    };
    expect(rowReconcileState(row, activeRule)).toBe('frozen');
  });

  it('dau cu + to khai truoc ngay ap dung -> frozen', () => {
    const row = {
      licenseSourceCodes: ['A1'],
      licenseRuleStamp: 'rule-v1@2025-01-01T00:00:00.000Z',
      reviewed: false,
      date: '2025-12-31',
    };
    expect(rowReconcileState(row, activeRule)).toBe('frozen');
  });

  it('khong co ma giay phep nao -> none', () => {
    const row = { licenseSourceCodes: [], licenseRuleStamp: '' };
    expect(rowReconcileState(row, activeRule)).toBe('none');
  });

  it('row khong co truong dau nao (SQLite mode) -> undefined', () => {
    expect(rowReconcileState({ so_tk: '123' }, activeRule)).toBeUndefined();
  });

  it('row null -> undefined', () => {
    expect(rowReconcileState(null, activeRule)).toBeUndefined();
  });
});
