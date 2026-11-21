import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import AccountDeleteDialog from '@/components/account-manager/AccountDeleteDialog.jsx';

afterEach(cleanup);

function renderDialog(props = {}) {
  const onConfirm = vi.fn();
  render(
    <AccountDeleteDialog
      open
      onOpenChange={() => {}}
      account={{ username: 'playwright-user' }}
      confirmText=""
      onConfirmTextChange={() => {}}
      onConfirm={onConfirm}
      error=""
      isDeleting={false}
      {...props}
    />,
  );
  return { onConfirm };
}

describe('AccountDeleteDialog', () => {
  it('mô tả có khoảng trắng giữa câu cảnh báo và câu hướng dẫn xác nhận', () => {
    renderDialog();
    const dialog = screen.getByRole('dialog', { name: 'Xác nhận xóa tài khoản' });
    expect(dialog).toHaveTextContent(
      'Tài khoản playwright-user sẽ bị xóa vĩnh viễn. Nhập "playwright-user" để xác nhận',
    );
  });

  it('nút Xóa chỉ bật khi nhập đúng tên tài khoản', () => {
    const { onConfirm } = renderDialog();
    expect(screen.getByRole('button', { name: 'Xóa' })).toBeDisabled();
    cleanup();

    const ready = renderDialog({ confirmText: 'playwright-user' });
    const button = screen.getByRole('button', { name: 'Xóa' });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(ready.onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
