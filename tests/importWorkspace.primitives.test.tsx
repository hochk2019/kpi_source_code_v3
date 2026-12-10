import { cleanup, render, screen } from '@testing-library/react';
import { Minus } from 'lucide-react';
import { afterEach, describe, expect, it } from 'vitest';
import { ImportStatusBadge, type ImportBadgeTone } from '@/components/importWorkspace/ImportStatusBadge';
import { IMPORT_BADGE_TONE_CLASSES } from '@/components/importWorkspace/importBadgeTones';
import { ImportErrorSummary } from '@/components/importWorkspace/ImportErrorSummary';

afterEach(cleanup);

describe('ImportStatusBadge', () => {
  const cases: Array<[ImportBadgeTone, string[]]> = [
    ['success', ['bg-ds-success-soft', 'text-ds-success-text']],
    ['warning', ['bg-ds-warning-soft', 'text-ds-warning-text']],
    ['destructive', ['bg-ds-destructive-soft', 'text-ds-destructive']],
    ['info', ['bg-ds-info-soft', 'text-ds-info']],
    ['neutral', ['bg-ds-surface-muted', 'text-ds-text-secondary']],
  ];

  it.each(cases)('tone %s có chữ, icon ẩn và đúng lớp màu', (tone, classes) => {
    const { container } = render(<ImportStatusBadge tone={tone} icon={Minus} label="Nhãn" />);
    const badge = screen.getByText('Nhãn').parentElement as HTMLElement;
    classes.forEach((c) => expect(badge.className).toContain(c));
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('không dùng token chữ cũ text-ds-success / text-ds-warning', () => {
    Object.values(IMPORT_BADGE_TONE_CLASSES).forEach((cls) => {
      expect(cls).not.toMatch(/(^|\s)text-ds-success(\s|$)/);
      expect(cls).not.toMatch(/(^|\s)text-ds-warning(\s|$)/);
    });
  });
});

describe('ImportErrorSummary', () => {
  it('render role=alert, tabIndex -1, tiêu đề và mục', () => {
    render(<ImportErrorSummary tone="destructive" title="Có lỗi" items={[{ message: 'Lỗi A' }]} />);
    const alert = screen.getByRole('alert');
    expect(alert.getAttribute('tabindex')).toBe('-1');
    expect(screen.getByText('Có lỗi')).toBeTruthy();
    expect(screen.getByText('Lỗi A').closest('a')).toBeNull();
  });

  it('autoFocus → nhận focus khi mount; không autoFocus thì không', () => {
    const { unmount } = render(<ImportErrorSummary tone="warning" title="T" items={[]} autoFocus />);
    expect(document.activeElement).toBe(screen.getByRole('alert'));
    unmount();
    render(<ImportErrorSummary tone="warning" title="T" items={[]} />);
    expect(document.activeElement).not.toBe(screen.getByRole('alert'));
  });

  it('mục có href render link #field-id; actions được hiển thị', () => {
    render(
      <ImportErrorSummary
        tone="destructive"
        title="T"
        items={[{ message: 'Thiếu host', href: '#field-host' }]}
        actions={<button type="button">Thử lại</button>}
      />,
    );
    expect(screen.getByRole('link', { name: 'Thiếu host' }).getAttribute('href')).toBe('#field-host');
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });
});
