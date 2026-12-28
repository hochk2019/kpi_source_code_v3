import { describe, expect, it } from 'vitest';

import { runTodoRules } from '../../server-v4/src/modules/admin/todos/index.ts';
import { syncFailing } from '../../server-v4/src/modules/admin/todos/syncFailing.ts';
import { backupStale } from '../../server-v4/src/modules/admin/todos/backupStale.ts';
import { declNoStaff } from '../../server-v4/src/modules/admin/todos/declNoStaff.ts';
import { slipsPending } from '../../server-v4/src/modules/admin/todos/slipsPending.ts';
import { unknownTypeCodes } from '../../server-v4/src/modules/admin/todos/unknownTypeCodes.ts';
import { staffNoAccount } from '../../server-v4/src/modules/admin/todos/staffNoAccount.ts';
import { accountStale } from '../../server-v4/src/modules/admin/todos/accountStale.ts';
import { newMachineLogin } from '../../server-v4/src/modules/admin/todos/newMachineLogin.ts';
import { checkFindings } from '../../server-v4/src/modules/admin/todos/checkFindings.ts';

const NOW = new Date('2026-12-15T10:00:00+07:00').getTime();

describe('syncFailing (design 5.2 row 1)', () => {
  it('consecutiveFailures 3 → incident todo with the exact text', async () => {
    const todo = await syncFailing({
      readSyncStatus: async () => ({
        consecutiveFailures: 3,
        lastAttemptAt: '2026-12-14T07:00:00Z',
        lastError: 'hết thời gian chờ',
      }),
      now: () => NOW,
    });
    expect(todo).not.toBeNull();
    expect(todo.id).toBe('sync-failing');
    expect(todo.level).toBe('incident');
    expect(todo.text).toBe('Đồng bộ ECUS lỗi 3 lần liên tiếp. Lần cuối 14:00 14/12/2026: hết thời gian chờ');
    expect(todo.action).toEqual({
      label: 'Mở cài đặt đồng bộ',
      href: '?tab=import&importTab=settings',
      requires: ['syncManage'],
    });
  });

  it('consecutiveFailures 2 → none', async () => {
    const todo = await syncFailing({
      readSyncStatus: async () => ({ consecutiveFailures: 2, lastAttemptAt: '2026-12-14T07:00:00Z', lastError: 'x' }),
      now: () => NOW,
    });
    expect(todo).toBeNull();
  });
});

describe('backupStale (design 5.2 row 2)', () => {
  it('last success 49h ago with lastError → incident with days and error', async () => {
    const lastSuccessAt = new Date(NOW - 49 * 3600 * 1000).toISOString();
    const todo = await backupStale({
      readBackupStatus: async () => ({
        enabled: true,
        lastSuccessAt,
        lastError: 'Thư mục không ghi được',
      }),
      now: () => NOW,
    });
    expect(todo).not.toBeNull();
    expect(todo.id).toBe('backup-stale');
    expect(todo.level).toBe('incident');
    expect(todo.text).toBe('2 ngày chưa sao lưu được dữ liệu: Thư mục không ghi được');
    expect(todo.action.requires).toEqual(['dataHealthManage']);
  });

  it('last success 47h ago → none', async () => {
    const lastSuccessAt = new Date(NOW - 47 * 3600 * 1000).toISOString();
    const todo = await backupStale({
      readBackupStatus: async () => ({ enabled: true, lastSuccessAt, lastError: null }),
      now: () => NOW,
    });
    expect(todo).toBeNull();
  });

  it('never succeeded and settings older than 24h → incident with at least 1 day', async () => {
    const todo = await backupStale({
      readBackupStatus: async () => ({
        enabled: true,
        lastSuccessAt: null,
        settingsChangedAt: new Date(NOW - 30 * 3600 * 1000).toISOString(),
        lastError: null,
      }),
      now: () => NOW,
    });
    expect(todo).not.toBeNull();
    expect(todo.text).toBe('1 ngày chưa sao lưu được dữ liệu');
  });

  it('never succeeded but settings only 10h old → none', async () => {
    const todo = await backupStale({
      readBackupStatus: async () => ({
        enabled: true,
        lastSuccessAt: null,
        settingsChangedAt: new Date(NOW - 10 * 3600 * 1000).toISOString(),
        lastError: null,
      }),
      now: () => NOW,
    });
    expect(todo).toBeNull();
  });
});

describe('declNoStaff (design 5.2 row 3)', () => {
  it('146 declarations without staff → text, href and requires importEdit', async () => {
    const todo = await declNoStaff({ countDeclarationsWithoutStaff: async () => 146 });
    expect(todo).not.toBeNull();
    expect(todo.text).toBe('146 tờ khai chưa gán nhân viên');
    expect(todo.action).toEqual({
      label: 'Mở danh sách tờ khai',
      href: '?tab=import&importTab=list&range=all&flags=noStaff',
      requires: ['importEdit'],
    });
  });

  it('0 → none', async () => {
    expect(await declNoStaff({ countDeclarationsWithoutStaff: async () => 0 })).toBeNull();
  });
});

describe('slipsPending (design 5.2 row 5)', () => {
  it('1,234 pending slips → vi-VN grouped text', async () => {
    const todo = await slipsPending({ countPendingSlips: async () => 1234 });
    expect(todo.text).toBe('1.234 phiếu điểm chờ duyệt');
    expect(todo.action.requires).toEqual(['adjustApprove']);
  });
});

describe('unknownTypeCodes (design 5.2 row 7)', () => {
  it('codes E42, B13 → text with both codes', async () => {
    const todo = await unknownTypeCodes({ readUnknownTypeCodes: async () => ['E42', 'B13'] });
    expect(todo.text).toBe('2 loại hình chưa có trong quy tắc KPI: E42, B13');
    expect(todo.action.requires).toEqual(['rulesEdit']);
  });
});

describe('staffNoAccount (design 5.2 row 8)', () => {
  it('5 staff A-E → first 3 names then "và 2 khác"', async () => {
    const todo = await staffNoAccount({ listStaffWithoutAccount: async () => ['A', 'B', 'C', 'D', 'E'] });
    expect(todo.text).toBe('5 nhân viên trong Tổ đội chưa có tài khoản: A, B, C và 2 khác');
    expect(todo.action.requires).toEqual(['accountManage']);
  });

  it('2 staff → both names, no tail', async () => {
    const todo = await staffNoAccount({ listStaffWithoutAccount: async () => ['A', 'B'] });
    expect(todo.text).toBe('2 nhân viên trong Tổ đội chưa có tài khoản: A, B');
  });
});

describe('accountStale (design 5.2 row 10)', () => {
  it('account never logged in created 91 days ago → todo with username', async () => {
    const todo = await accountStale({ listStaleAccounts: async () => ['thang.vd'] });
    expect(todo).not.toBeNull();
    expect(todo.id).toBe('account-stale');
    expect(todo.text).toBe('1 tài khoản 90 ngày chưa đăng nhập: thang.vd');
  });
});

describe('newMachineLogin (design 5.2 row 11)', () => {
  it('first pair with earlier logins elsewhere → todo with ip and username', async () => {
    const todo = await newMachineLogin({
      listNewMachineLogins: async () => [{ ip: '192.168.1.57', username: 'lan.dt', machineName: null }],
    });
    expect(todo).not.toBeNull();
    expect(todo.id).toBe('new-machine-login');
    expect(todo.text).toBe('1 máy lạ đăng nhập lần đầu: 192.168.1.57, tài khoản lan.dt');
    expect(todo.action).toEqual({
      label: 'Xem truy cập',
      href: '?tab=admin&view=access&mode=logins',
      requires: ['accountManage'],
    });
  });

  it('no new machine pairs → none', async () => {
    expect(await newMachineLogin({ listNewMachineLogins: async () => [] })).toBeNull();
  });

  it('machine name preferred over ip when present; extra pairs append "và k lần khác"', async () => {
    const todo = await newMachineLogin({
      listNewMachineLogins: async () => [
        { ip: '192.168.1.57', username: 'lan.dt', machineName: 'KETOAN-02' },
        { ip: '192.168.1.58', username: 'a', machineName: null },
        { ip: '192.168.1.59', username: 'b', machineName: null },
      ],
    });
    expect(todo.text).toBe('3 máy lạ đăng nhập lần đầu: KETOAN-02, tài khoản lan.dt và 2 lần khác');
  });
});

describe('checkFindings (design 5.2 row 12+ / 5.4)', () => {
  it('stored check-mst-departed count 3 → exact text', async () => {
    const todos = await checkFindings({
      readStoredCheckFindings: async () => [{ id: 'check-mst-departed', count: 3, sample: [] }],
    });
    expect(todos).toHaveLength(1);
    expect(todos[0].text).toBe('3 MST đang gán cho nhân viên đã nghỉ');
    expect(todos[0].action.requires).toEqual(['mstEdit']);
  });

  it('count 0 finding is omitted', async () => {
    const todos = await checkFindings({
      readStoredCheckFindings: async () => [{ id: 'check-mst-departed', count: 0, sample: [] }],
    });
    expect(todos).toHaveLength(0);
  });
});

describe('runTodoRules (design 5.2 order + degraded)', () => {
  it('nhắc kiểm tra MST chỉ dịch vụ có tờ khai, không yêu cầu gán người', async () => {
    const deps = { now: () => NOW, countUnassignedMst: async () => 0 };
    const run = async (n) => (await runTodoRules({ ...deps, countServiceDeclarations: async () => n })).todos;
    expect(await run(2)).toContainEqual(expect.objectContaining({
      id: 'mst-service-review', text: '2 MST chỉ làm dịch vụ có tờ khai',
      action: expect.objectContaining({ href: '?section=operations&tab=mst-hq&mstTab=mst&state=review', requires: ['mstEdit'] }),
    }));
    expect((await run(0)).some(todo => todo.id.startsWith('mst-'))).toBe(false);
  });
  it('a rule that throws is skipped and its id lands in degraded', async () => {
    const result = await runTodoRules({
      now: () => NOW,
      readSyncStatus: async () => {
        throw new Error('sync store down');
      },
      countPendingSlips: async () => 2,
    });
    expect(result.degraded).toContain('sync-failing');
    expect(result.todos.some((todo) => todo.id === 'slips-pending')).toBe(true);
    expect(result.todos.some((todo) => todo.id === 'sync-failing')).toBe(false);
  });

  it('todos come out in the design order (incident rows first)', async () => {
    const result = await runTodoRules({
      now: () => NOW,
      readSyncStatus: async () => ({ consecutiveFailures: 5, lastAttemptAt: '2026-12-14T07:00:00Z', lastError: 'x' }),
      countPendingSlips: async () => 2,
      countDeclarationsWithoutStaff: async () => 3,
    });
    const ids = result.todos.map((todo) => todo.id);
    expect(ids.indexOf('sync-failing')).toBeLessThan(ids.indexOf('decl-no-staff'));
    expect(ids.indexOf('decl-no-staff')).toBeLessThan(ids.indexOf('slips-pending'));
  });
});
