import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';

// cng-h0te: var(--ds-x) trỏ tới token không khai báo bị trình duyệt bỏ qua — nền thành trong suốt,
// chữ lấy màu kế thừa (view Theo doanh nghiệp từng lộ nền trang sau bảng vì --ds-surface/--ds-text).
// Cho phép khi có giá trị dự phòng var(--ds-x, ...) và khi tên được ghép động (template literal).

const root = resolve(__dirname, '..');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== 'node_modules') walk(full, out);
    } else if (/\.(js|jsx|ts|tsx|css)$/.test(name)) out.push(full);
  }
  return out;
}

const files = walk(resolve(root, 'src'));
const defined = new Set();
for (const file of files.filter((f) => f.endsWith('.css'))) {
  for (const m of readFileSync(file, 'utf8').matchAll(/(--ds-[a-z0-9-]+)\s*:/g)) defined.add(m[1]);
}

describe('token --ds-* được dùng phải tồn tại (cng-h0te)', () => {
  it('đọc được bộ token từ src/**/*.css', () => {
    expect(defined.has('--ds-surface-card')).toBe(true);
    expect(defined.has('--ds-text-primary')).toBe(true);
  });

  it('không có var(--ds-x) nào trỏ tới token chưa khai báo mà thiếu dự phòng', () => {
    const offenders = [];
    for (const file of files) {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, i) => {
        for (const m of line.matchAll(/var\((--ds-[a-z0-9-]*[a-z0-9])(\s*,)?/g)) {
          const next = line[m.index + m[0].length];
          if (m[2] || next === '$' || next === '-' || defined.has(m[1])) continue;
          offenders.push(`${relative(root, file)}:${i + 1} ${m[1]}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});
