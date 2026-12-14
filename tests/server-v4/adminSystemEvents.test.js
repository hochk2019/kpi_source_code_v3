/* @vitest-environment node */
import { describe, expect, it, vi } from 'vitest';

import { createSystemEventWriter } from '../../server-v4/src/modules/admin/systemEvents.ts';

describe('systemEvents writer', () => {
  it('ghi mot INSERT voi dung cac gia tri cua su kien', async () => {
    const queries = [];
    const pool = {
      query: async (text, values) => {
        queries.push({ text, values });
        return { rows: [] };
      },
    };
    const writer = createSystemEventWriter(pool);

    await writer.record({
      area: 'auth',
      action: 'login.ok',
      actor: 'lan.dt',
      summary: 'Đăng nhập',
      ip: '192.168.1.15',
      userAgent: 'Mozilla/5.0',
    });

    expect(queries.length).toBe(1);
    const { text, values } = queries[0];
    expect(text).toMatch(/INSERT INTO system_events/i);
    expect(text).not.toMatch(/password/i);
    expect(text).not.toMatch(/token/i);
    expect(values).toContain('auth');
    expect(values).toContain('login.ok');
    expect(values).toContain('lan.dt');
    expect(values).toContain('Đăng nhập');
    expect(values).toContain('192.168.1.15');
    expect(values).toContain('Mozilla/5.0');
  });

  it('co the kem subject, payload va machine_name', async () => {
    const queries = [];
    const pool = {
      query: async (text, values) => {
        queries.push({ text, values });
        return { rows: [] };
      },
    };
    const writer = createSystemEventWriter(pool);

    await writer.record({
      area: 'account',
      action: 'locked',
      actor: 'admin',
      subject: 'staff01',
      summary: 'Khóa tài khoản staff01',
      payload: { reason: 'test' },
      machineName: 'MAY-01',
    });

    expect(queries.length).toBe(1);
    const { values } = queries[0];
    expect(values).toContain('staff01');
    expect(values).toContain('MAY-01');
    const payloadValue = values.find((v) => typeof v === 'string' && v.includes('"reason"'));
    expect(payloadValue).toBeDefined();
  });

  it('pool loi thi record van resolve, khong nem loi, log mot console.error', async () => {
    const pool = {
      query: async () => {
        throw new Error('connection refused');
      },
    };
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const writer = createSystemEventWriter(pool);

    await expect(
      writer.record({ area: 'auth', action: 'login.ok', actor: 'lan.dt', summary: 'Đăng nhập' }),
    ).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });
});
