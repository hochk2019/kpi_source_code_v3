import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// admin-area-upgrade E3 (design 11.2): state machine cua Ctrl K — debounce 250ms,
// seq guard (cau tra loi cu khong de cau moi), reset khi dong dialog.

const { setTheme } = vi.hoisted(() => ({
  setTheme: vi.fn(),
}));

const { fetchWithAuthMock } = vi.hoisted(() => ({
  fetchWithAuthMock: vi.fn(),
}));

let commandSubscriber = () => {};

vi.mock('@/lib/commandBus.js', () => ({
  emitCommand: vi.fn(),
  subscribeCommand: (handler) => {
    commandSubscriber = handler;
    return () => {
      commandSubscriber = () => {};
    };
  },
}));

vi.mock('@/auth/localAuth.js', () => ({
  fetchWithAuth: (...args) => fetchWithAuthMock(...args),
  listAccounts: vi.fn(() => []),
}));

import { useCommandCenterState } from '@/components/command-center/useCommandCenterState.js';

function searchResponse(groups) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ ok: true, groups }),
  };
}

function deferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const ADMIN_USER = {
  username: 'admin',
  role: 'admin',
  permissions: { accountManage: true },
};

function CommandCenterStateHarness({ currentUser }) {
  const state = useCommandCenterState({
    currentUser,
    setTheme,
    themePreference: 'system',
  });

  return (
    <div>
      <output data-testid="open">{String(state.open)}</output>
      <output data-testid="query">{state.query}</output>
      <output data-testid="searching">{String(state.searching)}</output>
      <output data-testid="server-groups">{JSON.stringify(state.serverGroups)}</output>
      <output data-testid="visible-count">{String(state.visibleCommands.length)}</output>
      <button type="button" onClick={state.openDialog}>
        open
      </button>
      <button type="button" onClick={state.closeDialog}>
        close
      </button>
      <button type="button" onClick={() => state.updateQuery('đại lý')}>
        search-agency
      </button>
    </div>
  );
}

describe('useCommandCenterState — E3 search state machine', () => {
  beforeEach(() => {
    fetchWithAuthMock.mockReset();
    commandSubscriber = () => {};
    window.localStorage?.clear?.();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('mo dialog khi nhan signal tu command bus', async () => {
    fetchWithAuthMock.mockImplementation(() => new Promise(() => {}));
    render(<CommandCenterStateHarness currentUser={ADMIN_USER} />);

    commandSubscriber('open:command-center');

    await waitFor(() => {
      expect(screen.getByTestId('open')).toHaveTextContent('true');
    });
  });

  it('debounce: truy van duoi 250ms gop thanh mot request duy nhat', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchWithAuthMock.mockResolvedValue(searchResponse([]));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    render(<CommandCenterStateHarness currentUser={ADMIN_USER} />);
    await user.click(screen.getByRole('button', { name: /^open$/i }));
    await user.click(screen.getByRole('button', { name: /search-agency/i }));

    expect(screen.getByTestId('query')).toHaveTextContent('đại lý');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    const searchCalls = fetchWithAuthMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/v4/admin/search'),
    );
    expect(searchCalls).toHaveLength(1);
    expect(String(searchCalls[0][0])).toContain(encodeURIComponent('đại lý').slice(0, 6));
  });

  it('searching bat trong luc cho cau tra loi va tat khi co ket qua', async () => {
    fetchWithAuthMock.mockResolvedValue(searchResponse([]));
    render(<CommandCenterStateHarness currentUser={ADMIN_USER} />);

    expect(screen.getByTestId('searching')).toHaveTextContent('false');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^open$/i }));
    await user.click(screen.getByRole('button', { name: /search-agency/i }));

    await waitFor(() => {
      expect(screen.getByTestId('searching')).toHaveTextContent('false');
    });
  });

  it('dong dialog xoa query va huy request dang cho', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const pending = deferred();
    fetchWithAuthMock.mockImplementation(() => pending.promise);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    render(<CommandCenterStateHarness currentUser={ADMIN_USER} />);
    await user.click(screen.getByRole('button', { name: /^open$/i }));
    await user.click(screen.getByRole('button', { name: /search-agency/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(fetchWithAuthMock).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /^close$/i }));
    expect(screen.getByTestId('query')).toHaveTextContent('');

    // Cau tra loi ve sau khi dong — khong duoc ap vao state.
    pending.resolve(searchResponse([{ kind: 'company', items: [{ title: 'X', subtitle: '', href: '#' }] }]));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId('server-groups')).toHaveTextContent('[]');
  });

  it('query mot ky tu khong goi server', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchWithAuthMock.mockImplementation(() => new Promise(() => {}));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    function OneCharHarness() {
      const state = useCommandCenterState({
        currentUser: ADMIN_USER,
        setTheme,
        themePreference: 'system',
      });
      return (
        <button type="button" onClick={() => state.updateQuery('a')}>
          one-char
        </button>
      );
    }

    render(<OneCharHarness />);
    await user.click(screen.getByRole('button', { name: /one-char/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(
      fetchWithAuthMock.mock.calls.filter(([url]) => String(url).includes('/api/v4/admin/search')),
    ).toHaveLength(0);
  });

  it('serverGroups cap nhat khi cau tra loi moi nhat ve', async () => {
    fetchWithAuthMock.mockResolvedValue(
      searchResponse([
        { kind: 'company', items: [{ title: 'Công ty ABC', subtitle: 'MST 01', href: '#' }] },
      ]),
    );
    const user = userEvent.setup();

    render(<CommandCenterStateHarness currentUser={ADMIN_USER} />);
    await user.click(screen.getByRole('button', { name: /^open$/i }));
    await user.click(screen.getByRole('button', { name: /search-agency/i }));

    await waitFor(() => {
      expect(screen.getByTestId('server-groups')).toHaveTextContent('Công ty ABC');
    });
  });

  it('loi mang khong lam sap palette — groups trong', async () => {
    fetchWithAuthMock.mockRejectedValue(new Error('network'));
    const user = userEvent.setup();

    render(<CommandCenterStateHarness currentUser={ADMIN_USER} />);
    await user.click(screen.getByRole('button', { name: /^open$/i }));
    await user.click(screen.getByRole('button', { name: /search-agency/i }));

    await waitFor(() => {
      expect(screen.getByTestId('server-groups')).toHaveTextContent('[]');
      expect(screen.getByTestId('searching')).toHaveTextContent('false');
    });
  });
});
