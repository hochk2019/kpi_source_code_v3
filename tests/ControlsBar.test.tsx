import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ControlsBar } from '@/components/ecus-sync/ControlsBar';

afterEach(() => {
  cleanup();
});

const baseProps = {
  period: { from: '2024-01-01', to: '2024-01-31' },
  onPeriodChange: vi.fn(),
  includeTaxCodes: [] as string[],
  timeout: 120,
  onTimeoutChange: vi.fn(),
};

describe('ControlsBar', () => {
  describe('Requirement 2.1 — single horizontal row', () => {
    it('renders period inputs, MST badge, and timeout control in a toolbar', () => {
      render(<ControlsBar {...baseProps} />);
      expect(screen.getByRole('toolbar')).toBeInTheDocument();
      expect(screen.getByLabelText('Ngày bắt đầu')).toBeInTheDocument();
      expect(screen.getByLabelText('Ngày kết thúc')).toBeInTheDocument();
      expect(screen.getByLabelText('Timeout (giây)')).toBeInTheDocument();
    });
  });

  describe('Requirement 2.2 — MST badge with popover for non-empty', () => {
    it('shows count badge with popover trigger when tax codes are present', async () => {
      const user = userEvent.setup();
      const props = {
        ...baseProps,
        includeTaxCodes: ['0312345678', '0398765432', '0367891234'],
      };
      render(<ControlsBar {...props} />);

      const trigger = screen.getByRole('button', { name: /Lọc MST: 3 MST/ });
      expect(trigger).toBeInTheDocument();
      expect(trigger).toHaveTextContent('3 MST');

      // Open popover
      await user.click(trigger);
      expect(screen.getByText('0312345678')).toBeInTheDocument();
      expect(screen.getByText('0398765432')).toBeInTheDocument();
      expect(screen.getByText('0367891234')).toBeInTheDocument();
    });
  });

  describe('Requirement 2.3 — "Tất cả MST" when no filter', () => {
    it('shows "Tất cả MST" as static text (no popover) for empty array', () => {
      render(<ControlsBar {...baseProps} includeTaxCodes={[]} />);
      expect(screen.getByText('Tất cả MST')).toBeInTheDocument();
      // Should not be a button
      expect(screen.queryByRole('button', { name: /Lọc MST/ })).not.toBeInTheDocument();
    });
  });

  describe('Requirement 7.3 — sticky positioning', () => {
    it('has sticky class for scroll visibility', () => {
      render(<ControlsBar {...baseProps} />);
      const toolbar = screen.getByRole('toolbar');
      expect(toolbar.className).toContain('sticky');
      expect(toolbar.className).toContain('top-0');
    });
  });

  describe('period selector', () => {
    it('calls onPeriodChange when "from" date changes', async () => {
      const user = userEvent.setup();
      const onPeriodChange = vi.fn();
      render(<ControlsBar {...baseProps} onPeriodChange={onPeriodChange} />);

      const fromInput = screen.getByLabelText('Ngày bắt đầu');
      await user.clear(fromInput);
      await user.type(fromInput, '2024-03-01');
      expect(onPeriodChange).toHaveBeenCalled();
    });

    it('calls onPeriodChange when "to" date changes', async () => {
      const user = userEvent.setup();
      const onPeriodChange = vi.fn();
      render(<ControlsBar {...baseProps} onPeriodChange={onPeriodChange} />);

      const toInput = screen.getByLabelText('Ngày kết thúc');
      await user.clear(toInput);
      await user.type(toInput, '2024-03-31');
      expect(onPeriodChange).toHaveBeenCalled();
    });
  });

  describe('disabled state', () => {
    it('disables all controls when disabled is true', () => {
      render(
        <ControlsBar
          {...baseProps}
          includeTaxCodes={['0312345678']}
          disabled={true}
        />,
      );
      expect(screen.getByLabelText('Ngày bắt đầu')).toBeDisabled();
      expect(screen.getByLabelText('Ngày kết thúc')).toBeDisabled();
      expect(screen.getByLabelText('Timeout (giây)')).toBeDisabled();
      expect(screen.getByRole('button', { name: /Lọc MST/ })).toBeDisabled();
    });
  });
});
