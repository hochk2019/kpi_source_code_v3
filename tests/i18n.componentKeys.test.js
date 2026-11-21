import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { t } from '@/lib/i18n.js';

// t() trả về chính key khi thiếu bản dịch (chuỗi truthy), nên fallback `t(key) || "..."` không bao giờ chạy
// và UI hiện nguyên key (vd. "team.tab.members", "export.metrics.total").
const ROOT = resolve(__dirname, '../src/components');

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

function collectMissing(files) {
  const missing = [];
  for (const file of files) {
    for (const match of readFileSync(file, 'utf8').matchAll(/\bt\(\s*['"]([a-zA-Z]+\.[\w.]+)['"]/g)) {
      if (t(match[1]) === match[1]) missing.push(`${relative(ROOT, file)}: ${match[1]}`);
    }
  }
  return missing;
}

const componentFiles = listFiles(ROOT).filter((f) => /\.(tsx?|jsx?)$/.test(f) && !/[\\/]ui[\\/]/.test(f));

describe('i18n — key dùng trong component', () => {
  it('mọi key t() dạng chữ trong src/components đều có bản dịch', () => {
    expect(componentFiles.length).toBeGreaterThan(50);
    expect(collectMissing(componentFiles)).toEqual([]);
  });

  it('Quản lý Tổ đội: nhãn tab chi tiết và tiêu đề danh sách hiển thị tiếng Việt', () => {
    expect(t('team.tab.members')).toBe('Thành viên');
    expect(t('team.tab.companies')).toBe('Doanh nghiệp');
    expect(t('team.tab.history')).toBe('Lịch sử');
    expect(t('team.listTitle')).toBe('Danh sách tổ đội');
  });

  it('Lịch sử export: nhãn tổng có bản dịch', () => {
    expect(t('export.metrics.total')).toBe('Tổng');
  });
});
