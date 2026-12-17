import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openSecret, resetSecretBoxForTests, sealSecret } from '../../server-v4/src/config/secretBox.ts';

const ENV_KEYS = ['KPI_CONFIG_ENCRYPTION_KEY', 'KPI_CONFIG_ENCRYPTION_KEY_FILE'] as const;
const savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};

function useEnvKey(value: string): void {
  process.env.KPI_CONFIG_ENCRYPTION_KEY = value;
  delete process.env.KPI_CONFIG_ENCRYPTION_KEY_FILE;
  resetSecretBoxForTests();
}

beforeEach(() => {
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
  }
});

afterEach(() => {
  resetSecretBoxForTests();
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
});

describe('hộp mật khẩu cấu hình ECUS (E1)', () => {
  it('E1.1 niêm phong rồi mở lại đúng chữ, chuỗi không chứa mật khẩu thường', () => {
    useEnvKey('khoa-ma-hoa-cau-hinh-ecus-1234567890');

    const sealed = sealSecret('abc');

    expect(openSecret(sealed)).toEqual({ ok: true, value: 'abc' });
    expect(sealed.startsWith('enc:v1:')).toBe(true);
    expect(sealed).not.toContain('abc');
  });

  it('E1.2 niêm phong cùng một chữ hai lần cho hai chuỗi khác nhau và cả hai mở ra abc', () => {
    useEnvKey('khoa-ma-hoa-cau-hinh-ecus-1234567890');

    const first = sealSecret('abc');
    const second = sealSecret('abc');

    expect(first).not.toBe(second);
    expect(openSecret(first)).toEqual({ ok: true, value: 'abc' });
    expect(openSecret(second)).toEqual({ ok: true, value: 'abc' });
  });

  it('E1.3 chuỗi rỗng giữ rỗng và chuỗi đã niêm phong không bị niêm phong lần hai', () => {
    useEnvKey('khoa-ma-hoa-cau-hinh-ecus-1234567890');
    const sealed = sealSecret('abc');

    expect(sealSecret('')).toBe('');
    expect(sealSecret(sealed)).toBe(sealed);
  });

  it('E1.4 mật khẩu cũ không tiền tố được giữ nguyên khi mở', () => {
    useEnvKey('khoa-ma-hoa-cau-hinh-ecus-1234567890');

    expect(openSecret('mat-khau-cu')).toEqual({ ok: true, value: 'mat-khau-cu' });
  });

  it('E1.5 niêm phong bằng khóa A rồi mở bằng khóa B thì bad_key', () => {
    useEnvKey(`${'a'.repeat(40)}`);
    const sealed = sealSecret('abc');
    useEnvKey(`${'b'.repeat(40)}`);

    expect(openSecret(sealed)).toEqual({ ok: false, reason: 'bad_key' });
  });

  it('E1.6 chuỗi enc:v1 không đúng dạng thì malformed', () => {
    useEnvKey('khoa-ma-hoa-cau-hinh-ecus-1234567890');

    expect(openSecret('enc:v1:hong')).toEqual({ ok: false, reason: 'malformed' });
  });

  it('E1.7 không có biến môi trường thì tạo file khóa 32 byte và lần sau dùng lại đúng khóa đó', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpi-config-key-'));
    const keyFile = path.join(dir, 'config-encryption.key');
    delete process.env.KPI_CONFIG_ENCRYPTION_KEY;
    process.env.KPI_CONFIG_ENCRYPTION_KEY_FILE = keyFile;
    resetSecretBoxForTests();
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});

    try {
      const sealed = sealSecret('lan-1');
      const decoded = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'base64');
      expect(decoded).toHaveLength(32);
      const logged = info.mock.calls.map((call) => call.map((part) => String(part)).join(' ')).join('\n');
      expect(logged).toContain(`[config-secret] Đã tạo khóa mã hóa cấu hình mới tại ${keyFile}. Hãy sao lưu file này cùng cơ sở dữ liệu.`);
      expect(logged).not.toContain(fs.readFileSync(keyFile, 'utf8').trim());

      resetSecretBoxForTests();
      expect(openSecret(sealed)).toEqual({ ok: true, value: 'lan-1' });
    } finally {
      info.mockRestore();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('E1.8 biến môi trường ngắn hơn 32 ký tự thì ném lỗi khi khởi tạo khóa', () => {
    process.env.KPI_CONFIG_ENCRYPTION_KEY = 'khoa-ngan';
    delete process.env.KPI_CONFIG_ENCRYPTION_KEY_FILE;
    resetSecretBoxForTests();

    expect(() => sealSecret('abc')).toThrow(/32/);
    try {
      sealSecret('abc');
    } catch (error) {
      expect(error instanceof Error ? error.message : '').not.toContain('khoa-ngan');
    }
  });
});
