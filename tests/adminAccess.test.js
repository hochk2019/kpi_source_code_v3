import { describe, expect, it } from 'vitest';

// admin-area-upgrade D1 (design 2.1): ban client cua resolveAdminViews — cung bang ket qua
// voi ban server o task B1.
import { ADMIN_VIEW_IDS, resolveAdminView, resolveAdminViews } from '@/components/admin/adminAccess.js';

describe('D1 — resolveAdminViews (giong task B1)', () => {
  it('auditView → log', () => {
    expect(resolveAdminViews({ auditView: true })).toEqual(['log']);
  });

  it('accountManage → du 6 muc, ke ca lich gui', () => {
    expect(resolveAdminViews({ accountManage: true })).toEqual(['status', 'log', 'access', 'accounts', 'backup', 'schedule', 'email-accounts', 'assistant']);
  });

  it('reportsSchedule → chi muc lich gui', () => {
    expect(resolveAdminViews({ reportsSchedule: true })).toEqual(['schedule']);
  });

  it('reportsSchedule khong mo muc tai khoan gui email', () => {
    expect(resolveAdminViews({ reportsSchedule: true })).not.toContain('email-accounts');
  });

  it('dataHealthView → status', () => {
    expect(resolveAdminViews({ dataHealthView: true })).toEqual(['status']);
  });

  it('dataHealthManage → status, backup', () => {
    expect(resolveAdminViews({ dataHealthManage: true })).toEqual(['status', 'backup']);
  });

  it("accountManage: 'true' (chuoi) → khong co muc nao", () => {
    expect(resolveAdminViews({ accountManage: 'true' })).toEqual([]);
  });

  it('khong co quyen / null → []', () => {
    expect(resolveAdminViews(null)).toEqual([]);
    expect(ADMIN_VIEW_IDS).toEqual(['status', 'log', 'access', 'accounts', 'backup', 'schedule', 'email-accounts', 'assistant']);
  });
});

describe('D1 — resolveAdminView (design 2.4: view la/khong duoc phep → muc dau tien duoc phep)', () => {
  it('view hop le va duoc phep → giu nguyen', () => {
    expect(resolveAdminView('backup', ['status', 'backup'])).toBe('backup');
  });

  it('?view=access khi chi co auditView → log', () => {
    expect(resolveAdminView('access', ['log'])).toBe('log');
  });

  it('view la / thieu → muc dau tien', () => {
    expect(resolveAdminView('xyz', ['status', 'log'])).toBe('status');
    expect(resolveAdminView(null, ['status', 'log'])).toBe('status');
  });

  it('khong co muc nao → null', () => {
    expect(resolveAdminView('status', [])).toBeNull();
  });
});
