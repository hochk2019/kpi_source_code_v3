import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportAnnouncerProvider } from '@/components/importWorkspace/ImportLiveRegion';
import { useImportAnnouncer } from '@/components/importWorkspace/importAnnouncer';

function Trigger({ message }: { message: string }) {
  const { announce } = useImportAnnouncer();
  return (
    <button type="button" onClick={() => announce(message)}>
      go
    </button>
  );
}

describe('ImportLiveRegion', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('renders exactly one polite live region', () => {
    const { container } = render(
      <ImportAnnouncerProvider>
        <Trigger message="x" />
      </ImportAnnouncerProvider>,
    );
    expect(container.querySelectorAll('[aria-live]')).toHaveLength(1);
    const region = screen.getByRole('status');
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.getAttribute('aria-atomic')).toBe('true');
    expect(region.className).toContain('sr-only');
  });

  it('clears then sets the message after 50ms, including repeated identical text', () => {
    render(
      <ImportAnnouncerProvider>
        <Trigger message="Đã lưu" />
      </ImportAnnouncerProvider>,
    );
    const region = screen.getByRole('status');
    const button = screen.getByRole('button');

    act(() => button.click());
    expect(region.textContent).toBe('');
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(region.textContent).toBe('Đã lưu');

    act(() => button.click());
    expect(region.textContent).toBe('');
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(region.textContent).toBe('Đã lưu');
  });

  it('announce is a no-op outside the provider', () => {
    render(<Trigger message="x" />);
    expect(() => act(() => screen.getByRole('button').click())).not.toThrow();
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(0);
  });
});
