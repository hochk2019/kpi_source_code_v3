import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ImportPreviewSummary } from '@/components/importWorkspace/importWizard/ImportPreviewSummary';
import type { ImportPreviewSummary as Summary } from '@/components/importWorkspace/importWorkspaceTypes';

afterEach(cleanup);

const BASE: Summary = { received: 9, toInsert: 4, toUpdate: 1, unchanged: 1, reviewLocked: 1, invalid: 2, filteredByTaxCode: 0 };

const renderPreview = (summary: Summary) => render(<ImportPreviewSummary mode="preview" summary={summary} />);

describe('ImportPreviewSummary thẻ Cảnh báo (Req 9.6)', () => {
  it('warnings = 2: thêm thẻ "Cảnh báo" cuối hàng và lưới 7 cột', () => {
    const { container } = renderPreview({ ...BASE, warnings: 2 });
    const term = screen.getByText('Cảnh báo');
    expect(term.tagName).toBe('DT');
    expect(term.nextElementSibling?.textContent).toBe('2');
    expect(Array.from(container.querySelectorAll('dt')).at(-1)).toBe(term);
    expect(container.querySelector('dl')?.className).toContain('lg:grid-cols-7');
  });

  it.each([
    ['warnings = 0', { ...BASE, warnings: 0 }],
    ['không có trường warnings', BASE],
  ])('%s: không có thẻ "Cảnh báo", giữ 6 thẻ và lưới 6 cột', (_name, summary) => {
    const { container } = renderPreview(summary);
    expect(screen.queryByText('Cảnh báo')).toBeNull();
    expect(container.querySelectorAll('dd')).toHaveLength(6);
    expect(container.querySelector('dl')?.className).toContain('lg:grid-cols-6');
  });

  it('mode result không hiện thẻ Cảnh báo dù summary có warnings', () => {
    const result = { fetched: 9, imported: 4, updated: 1, skipped: 2, reviewLocked: 1, runAt: '', actor: 'qa', reason: '' };
    render(<ImportPreviewSummary mode="result" summary={{ ...BASE, warnings: 2 }} result={result} />);
    expect(screen.queryByText('Cảnh báo')).toBeNull();
  });
});
