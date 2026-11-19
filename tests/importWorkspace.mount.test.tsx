import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/store.js', () => ({ refreshDeclRowsFromServer: vi.fn() }));
vi.mock('@/components/importWorkspace/ImportWorkspacePage', () => ({
  default: () => <div data-testid="workspace-v2" />,
}));
vi.mock('@/components/layout/PageLayout', () => ({
  PageLayout: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section>
      <h1>{title}</h1>
      {children}
    </section>
  ),
}));

import DataImporter from '@/components/DataImporter';

describe('DataImporter mount (chỉ còn workspace mới)', () => {
  beforeEach(() => window.history.replaceState(null, '', '/'));
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('không param → 1 h1 "Nhập liệu tờ khai" và workspace mới', () => {
    render(<DataImporter currentUser={null} />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0].textContent).toBe('Nhập liệu tờ khai');
    expect(screen.getByTestId('workspace-v2')).toBeTruthy();
  });

  it('param importUi cũ (v1/v2/giá trị lạ) bị bỏ qua → vẫn workspace mới', () => {
    for (const value of ['v1', 'v2', 'xyz']) {
      window.history.replaceState(null, '', '/?tab=import&importUi=' + value);
      const { unmount } = render(<DataImporter currentUser={null} />);
      expect(screen.getByTestId('workspace-v2')).toBeTruthy();
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Nhập liệu tờ khai');
      unmount();
    }
  });
});