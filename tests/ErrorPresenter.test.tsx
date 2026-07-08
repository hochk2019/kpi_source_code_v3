import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ErrorPresenter } from '@/components/ecus-sync/ErrorPresenter';
import type { ClassifiedError } from '@/lib/ecusTypes';

afterEach(() => {
  cleanup();
});

describe('ErrorPresenter', () => {
  const baseError: ClassifiedError = {
    category: 'connection_timeout',
    severity: 'warning',
    message: 'Hết thời gian kết nối (30s). Thử tăng thời gian chờ hoặc kiểm tra kết nối mạng đến SQL Server.',
  };

  it('renders with role="alert" for accessibility', () => {
    render(<ErrorPresenter error={baseError} />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('displays the Vietnamese message text', () => {
    render(<ErrorPresenter error={baseError} />);
    expect(screen.getByText(baseError.message)).toBeInTheDocument();
  });

  it('renders warning icon styling for severity "warning"', () => {
    const { container } = render(<ErrorPresenter error={baseError} />);
    expect(container.querySelector('.text-ds-warning')).toBeInTheDocument();
  });

  it('renders error icon styling for severity "error"', () => {
    const authError: ClassifiedError = {
      category: 'auth_failure',
      severity: 'error',
      message: 'Xác thực thất bại. Kiểm tra tài khoản và mật khẩu SQL Server trong cấu hình.',
    };
    const { container } = render(<ErrorPresenter error={authError} />);
    expect(container.querySelector('.text-ds-destructive')).toBeInTheDocument();
  });

  it('renders info icon styling for severity "info"', () => {
    const unknownError: ClassifiedError = {
      category: 'unknown',
      severity: 'info',
      message: 'Liên hệ quản trị viên nếu lỗi tiếp tục xảy ra.',
      rawCode: 'ERR_UNKNOWN',
      rawMessage: 'Something unexpected happened',
    };
    const { container } = render(<ErrorPresenter error={unknownError} />);
    expect(container.querySelector('.text-ds-info')).toBeInTheDocument();
  });

  it('shows raw code and raw message for unknown category', () => {
    const unknownError: ClassifiedError = {
      category: 'unknown',
      severity: 'info',
      message: 'Liên hệ quản trị viên nếu lỗi tiếp tục xảy ra.',
      rawCode: 'ERR_UNKNOWN',
      rawMessage: 'Something unexpected happened',
    };
    render(<ErrorPresenter error={unknownError} />);
    expect(screen.getByText('Code: ERR_UNKNOWN')).toBeInTheDocument();
    expect(screen.getByText('Something unexpected happened')).toBeInTheDocument();
  });

  it('does not show raw details for known error categories', () => {
    const errorWithRaw: ClassifiedError = {
      ...baseError,
      rawCode: 'ETIMEOUT',
      rawMessage: 'connect ETIMEOUT',
    };
    render(<ErrorPresenter error={errorWithRaw} />);
    expect(screen.queryByText('Code: ETIMEOUT')).not.toBeInTheDocument();
    expect(screen.queryByText('connect ETIMEOUT')).not.toBeInTheDocument();
  });

  it('renders "Thử lại" retry button when onRetry is provided', () => {
    const onRetry = vi.fn();
    render(<ErrorPresenter error={baseError} onRetry={onRetry} />);
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });

  it('does not render retry button when onRetry is not provided', () => {
    render(<ErrorPresenter error={baseError} />);
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
  });

  it('calls onRetry when retry button is clicked', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<ErrorPresenter error={baseError} onRetry={onRetry} />);
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('handles unknown error with only rawCode (no rawMessage)', () => {
    const error: ClassifiedError = {
      category: 'unknown',
      severity: 'info',
      message: 'Liên hệ quản trị viên nếu lỗi tiếp tục xảy ra.',
      rawCode: 'SQL_ERR_999',
    };
    render(<ErrorPresenter error={error} />);
    expect(screen.getByText('Code: SQL_ERR_999')).toBeInTheDocument();
  });

  it('handles unknown error with only rawMessage (no rawCode)', () => {
    const error: ClassifiedError = {
      category: 'unknown',
      severity: 'info',
      message: 'Liên hệ quản trị viên nếu lỗi tiếp tục xảy ra.',
      rawMessage: 'Unexpected server crash',
    };
    render(<ErrorPresenter error={error} />);
    expect(screen.queryByText(/^Code:/)).not.toBeInTheDocument();
    expect(screen.getByText('Unexpected server crash')).toBeInTheDocument();
  });
});
