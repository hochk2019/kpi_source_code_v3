import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Mọi file trong public/ được phục vụ công khai nguyên trạng (Vite và nginx bản chính thức):
// không được chứa tài khoản/mật khẩu mẫu như public/users.json cũ của v3.
const PUBLIC_DIR = path.resolve(__dirname, '../../public');

function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

describe('public/ không chứa bí mật', () => {
  it('không có file văn bản nào mang trường mật khẩu', () => {
    const offenders = listFiles(PUBLIC_DIR)
      .filter((file) => /\.(json|txt|js|html|csv)$/i.test(file))
      .filter((file) => /"password"\s*:/i.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(PUBLIC_DIR, file));
    expect(offenders).toEqual([]);
  });
});
