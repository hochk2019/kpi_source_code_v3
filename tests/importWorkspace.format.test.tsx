import { describe, expect, it } from 'vitest';
import {
  buildIssuesCsv,
  formatBytes,
  formatCopy,
  formatCount,
  formatDateTime,
  formatDuration,
} from '@/components/importWorkspace/importWorkspaceFormat';

describe('formatCopy / formatCount', () => {
  it('thay biến chuỗi và số theo vi-VN', () => {
    expect(formatCopy('Dòng {row}: {message}', { row: 1234, message: 'lỗi' })).toBe(
      `Dòng ${(1234).toLocaleString('vi-VN')}: lỗi`
    );
    expect(formatCount(1234567)).toBe((1234567).toLocaleString('vi-VN'));
  });

  it('giữ nguyên placeholder khi thiếu biến', () => {
    expect(formatCopy('Xin chào {name}', {})).toBe('Xin chào {name}');
  });
});

describe('formatBytes', () => {
  it('ra "1,2 MB" và "850 KB"', () => {
    expect(formatBytes(1.2 * 1024 * 1024)).toBe('1,2 MB');
    expect(formatBytes(850 * 1024)).toBe('850 KB');
    expect(formatBytes(512)).toBe('512 B');
  });
});

describe('formatDateTime', () => {
  it('null ra "—"', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('không phải ngày')).toBe('—');
  });

  it('định dạng HH:mm dd/MM/yyyy theo giờ địa phương', () => {
    expect(formatDateTime(new Date(2026, 0, 5, 9, 7).toISOString())).toBe('09:07 05/01/2026');
  });
});

describe('formatDuration', () => {
  it('dạng mm:ss và h:mm:ss', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65_000)).toBe('01:05');
    expect(formatDuration(3_725_000)).toBe('1:02:05');
  });
});

describe('buildIssuesCsv', () => {
  it('bắt đầu bằng BOM và có header đúng', () => {
    const csv = buildIssuesCsv([]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.slice(1).split('\r\n')[0]).toBe('Dòng,Mã lỗi,Mô tả');
  });

  it('escape dấu phẩy và ngoặc kép, dòng null để trống', () => {
    const csv = buildIssuesCsv([
      { rowNumber: 3, code: 'invalid_row', message: 'Sai, thiếu "ngày"' },
      { rowNumber: null, code: 'missing_so_tk', message: 'Thiếu số tờ khai' },
    ]);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[1]).toBe('3,invalid_row,"Sai, thiếu ""ngày"""');
    expect(lines[2]).toBe(',missing_so_tk,Thiếu số tờ khai');
  });
});
