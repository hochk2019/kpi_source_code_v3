import { test, expect } from './fixtures.js';

import {
  loginAsAdmin,
  openImportTab,
  registerDialogAutoAccept,
} from './utils.js';

test('quản trị viên chạy đối soát C/O mà không gặp lỗi HTTP 500', async ({ page }) => {
  registerDialogAutoAccept(page);

  await loginAsAdmin(page);
  await openImportTab(page);

  const importRoot = page.locator('#app-tab-root-import');

  await importRoot.getByRole('tab', { name: 'Cấu hình nguồn' }).click();

  // Viewport 1280px (>= lg): mục cấu hình hiển thị dạng nav dọc; select chỉ dùng ở màn hẹp.
  const sectionNav = importRoot.getByRole('navigation', { name: 'Chọn mục cấu hình' });
  await sectionNav.getByRole('button', { name: 'Đối soát C/O', exact: true }).click();

  const monitorForm = importRoot.getByRole('form', { name: 'Đối soát C/O' });
  await expect(monitorForm).toBeVisible();

  await monitorForm.getByRole('button', { name: 'Chạy đối soát ngay' }).click();

  await expect(page.getByText('Đã chạy đối soát C/O.')).toBeVisible();
  await expect(monitorForm.getByText('HTTP 500')).toHaveCount(0);
  await expect(monitorForm.getByRole('alert')).toHaveCount(0);
});
