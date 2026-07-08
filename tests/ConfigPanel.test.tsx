import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfigPanel } from '@/components/ecus-sync/ConfigPanel';
import type { ConnectionStatus } from '@/lib/ecusTypes';
import type { EcusSyncConnectionConfig } from '@/components/ecus-sync/ConfigPanel';

afterEach(() => {
  cleanup();
});

const baseConfig: EcusSyncConnectionConfig = {
  server: '192.168.1.100',
  database: 'ECUS5VNACCS',
  user: 'sa',
  hasPassword: true,
  requestTimeout: 120,
};

describe('ConfigPanel', () => {
  describe('Requirement 1.1 — collapsible container', () => {
    it('renders a collapsible trigger button', () => {
      const status: ConnectionStatus = { state: 'unknown' };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      expect(screen.getByRole('button', { name: 'Cấu hình kết nối' })).toBeInTheDocument();
    });
  });

  describe('Requirement 1.2 — auto-collapse when connected/healthy', () => {
    it('auto-collapses and shows badge for "connected" state', () => {
      const status: ConnectionStatus = {
        state: 'connected',
        serverName: '192.168.1.100',
        databaseName: 'ECUS5VNACCS',
      };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      // Content should be hidden (auto-collapsed)
      expect(screen.queryByText('Máy chủ')).not.toBeInTheDocument();
      // Badge should show connected state
      expect(screen.getByText('Đã kết nối')).toBeInTheDocument();
    });

    it('auto-collapses for "healthy" state', () => {
      const status: ConnectionStatus = { state: 'healthy' };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      expect(screen.queryByText('Máy chủ')).not.toBeInTheDocument();
    });
  });

  describe('Requirement 1.3 — badge shows server/database in collapsed header', () => {
    it('displays server and database name in badge when connected', () => {
      const status: ConnectionStatus = {
        state: 'connected',
        serverName: 'srv01',
        databaseName: 'ECUS_DB',
      };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      expect(screen.getByText(/srv01\/ECUS_DB/)).toBeInTheDocument();
    });

    it('falls back to config values when status has no server/database', () => {
      const status: ConnectionStatus = { state: 'connected' };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      expect(screen.getByText(/192\.168\.1\.100\/ECUS5VNACCS/)).toBeInTheDocument();
    });
  });

  describe('Requirement 1.4 — expand on click', () => {
    it('expands when trigger is clicked while collapsed', async () => {
      const user = userEvent.setup();
      const status: ConnectionStatus = { state: 'connected' };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      // Initially collapsed
      expect(screen.queryByText('Máy chủ')).not.toBeInTheDocument();

      // Click to expand
      await user.click(screen.getByRole('button', { name: 'Cấu hình kết nối' }));
      expect(screen.getByText('Máy chủ')).toBeInTheDocument();
      expect(screen.getByText('192.168.1.100')).toBeInTheDocument();
    });
  });

  describe('Requirement 1.5 — auto-expand on error/disconnected', () => {
    it('auto-expands when status is "error"', () => {
      const status: ConnectionStatus = { state: 'error', errorField: 'user' };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      // Content should be visible
      expect(screen.getByText('Máy chủ')).toBeInTheDocument();
      expect(screen.getByText('Mất kết nối')).toBeInTheDocument();
    });

    it('auto-expands when status is "disconnected"', () => {
      const status: ConnectionStatus = { state: 'disconnected' };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      expect(screen.getByText('Máy chủ')).toBeInTheDocument();
    });

    it('highlights the failing field when errorField is set', () => {
      const status: ConnectionStatus = { state: 'error', errorField: 'user' };
      const { container } = render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      // The field with errorField="user" should have ring styling
      const highlightedField = container.querySelector('.ring-1.ring-red-200');
      expect(highlightedField).toBeInTheDocument();
    });
  });

  describe('content display', () => {
    it('shows masked password when hasPassword is true', () => {
      const status: ConnectionStatus = { state: 'unknown' };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      expect(screen.getByText('••••••••')).toBeInTheDocument();
    });

    it('shows "(chưa thiết lập)" when hasPassword is false', () => {
      const status: ConnectionStatus = { state: 'unknown' };
      const noPassConfig = { ...baseConfig, hasPassword: false };
      render(
        <ConfigPanel config={noPassConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      expect(screen.getByText('(chưa thiết lập)')).toBeInTheDocument();
    });

    it('shows timeout value with "s" suffix', () => {
      const status: ConnectionStatus = { state: 'unknown' };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      expect(screen.getByText('120s')).toBeInTheDocument();
    });

    it('shows "—" for missing server/database/user fields', () => {
      const status: ConnectionStatus = { state: 'unknown' };
      const emptyConfig: EcusSyncConnectionConfig = {};
      render(
        <ConfigPanel config={emptyConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      // Should have multiple "—" for missing values
      const dashes = screen.getAllByText('—');
      expect(dashes.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('badge variants', () => {
    it('shows "Chưa xác định" for unknown state', () => {
      const status: ConnectionStatus = { state: 'unknown' };
      render(
        <ConfigPanel config={baseConfig} connectionStatus={status} onConfigChange={vi.fn()} />,
      );
      expect(screen.getByText('Chưa xác định')).toBeInTheDocument();
    });
  });
});
