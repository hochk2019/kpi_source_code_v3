import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// vitest.setup.js mock dialog.tsx toàn cục — test này cần bản thật để kiểm tra nút đóng.
vi.unmock('@/components/ui/dialog.tsx');

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog.tsx';

// cng-f2o5: nút X đóng dialog dùng chung trước chỉ là icon 16px (vùng bấm 16x16) với nhãn tiếng Anh.
describe('DialogContent — nút đóng', () => {
  afterEach(cleanup);

  function renderDialog() {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Chi tiết</DialogTitle>
          <DialogDescription>Nội dung</DialogDescription>
        </DialogContent>
      </Dialog>,
    );
    return screen.getByRole('button', { name: 'Đóng' });
  }

  it('có nhãn tiếng Việt "Đóng" cho trình đọc màn hình', () => {
    expect(renderDialog()).toBeInTheDocument();
  });

  it('vùng bấm 32px trên chuột và 44px trên màn hình cảm ứng, có vòng focus rõ', () => {
    const button = renderDialog();
    expect(button.className).toContain('size-8');
    expect(button.className).toContain('pointer-coarse:size-11');
    expect(button.className).toContain('focus-visible:outline-2');
  });
});
