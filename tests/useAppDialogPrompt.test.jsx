import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// vitest.setup.js mock useAppDialog toàn cục — test này cần bản thật để kiểm tra hộp nhập tên.
vi.unmock('@/hooks/useAppDialog.tsx');

import { AppDialogProvider, useAppDialog } from '@/hooks/useAppDialog.tsx';

// cng-cd7p: đổi tên / lưu mẫu báo cáo trước dùng window.prompt của trình duyệt (không đúng giao diện,
// không kiểm tra rỗng tại chỗ). Hộp nhập của app thay thế.
function Harness() {
  const { prompt } = useAppDialog();
  const [result, setResult] = useState('chưa');
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          const value = await prompt('Đổi tên mẫu báo cáo', {
            defaultValue: 'Mẫu cũ',
            confirmLabel: 'Lưu tên',
            requiredMessage: 'Tên mẫu báo cáo không được bỏ trống.',
          });
          setResult(value === null ? 'huỷ' : value);
        }}
      >
        Mở
      </button>
      <output data-testid="result">{result}</output>
    </>
  );
}

describe('useAppDialog().prompt', () => {
  afterEach(cleanup);

  it('hiện ô nhập có nhãn và giá trị sẵn; để trống thì báo lỗi tại chỗ; Enter trả tên đã nhập', async () => {
    const user = userEvent.setup();
    render(
      <AppDialogProvider>
        <Harness />
      </AppDialogProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Mở' }));
    const input = await screen.findByRole('textbox', { name: 'Đổi tên mẫu báo cáo' });
    expect(input).toHaveValue('Mẫu cũ');

    await user.clear(input);
    await user.click(screen.getByRole('button', { name: 'Lưu tên' }));
    expect(await screen.findByText('Tên mẫu báo cáo không được bỏ trống.')).toBeInTheDocument();
    expect(screen.getByTestId('result')).toHaveTextContent('chưa');

    await user.type(input, '  Mẫu mới  {Enter}');
    await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('Mẫu mới'));
    expect(screen.queryByRole('textbox', { name: 'Đổi tên mẫu báo cáo' })).toBeNull();
  });

  it('bấm Hủy trả null', async () => {
    const user = userEvent.setup();
    render(
      <AppDialogProvider>
        <Harness />
      </AppDialogProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Mở' }));
    await screen.findByRole('textbox', { name: 'Đổi tên mẫu báo cáo' });
    await user.click(screen.getByRole('button', { name: 'Hủy' }));

    await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('huỷ'));
  });
});
