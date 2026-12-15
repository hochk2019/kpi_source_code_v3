import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import RuntimeErrorBoundary from '@/components/errorBoundaries/RuntimeErrorBoundary.jsx';

function AlwaysCrash() {
  throw new Error('boom');
}

function stubLocationReload() {
  const reloadMock = vi.fn();
  const originalLocation = window.location;
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...originalLocation, reload: reloadMock },
  });
  return {
    reloadMock,
    restore() {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    },
  };
}

describe('RuntimeErrorBoundary', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('hiển thị fallback theo copy 10.9 và nút Tải lại trang reload trang', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { reloadMock, restore } = stubLocationReload();

    try {
      render(
        <RuntimeErrorBoundary>
          <AlwaysCrash />
        </RuntimeErrorBoundary>,
      );

      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent('Trang này gặp lỗi');
      expect(alert).toHaveTextContent(
        'Tải lại trang. Nếu vẫn lỗi, báo quản trị viên kèm thời điểm xảy ra.',
      );
      expect(screen.getByText(/Chi tiết kỹ thuật: boom/i)).toBeInTheDocument();
      // G2 (design 10.9, 13.7): khong co dong ngoai copy — bo dong in hoa "Lỗi runtime".
      expect(screen.queryByText('Lỗi runtime')).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Tải lại trang' }));

      expect(reloadMock).toHaveBeenCalledTimes(1);
    } finally {
      restore();
    }
  });

  it('vẫn cho phép override title/description qua props', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <RuntimeErrorBoundary title="Panel tùy chỉnh gặp lỗi." description="Mô tả tùy chỉnh.">
        <AlwaysCrash />
      </RuntimeErrorBoundary>,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Panel tùy chỉnh gặp lỗi.');
    expect(alert).toHaveTextContent('Mô tả tùy chỉnh.');
  });
});
