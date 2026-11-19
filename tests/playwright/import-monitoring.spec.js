// TODO(import-area-redesign 12.3): spec đã đổi sang UI 'Cấu hình nguồn' > 'Đối soát C/O' (CoDiscrepancyMonitorForm) nhưng chưa chạy với server thật; xác nhận selector khi chạy e2e.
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

  const sectionButton = importRoot.getByRole('button', { name: 'Đối soát C/O', exact: true });
  if (await sectionButton.isVisible().catch(() => false)) {
    await sectionButton.click();
  } else {
    await importRoot.getByLabel('Chọn mục cấu hình').click();
    await page.getByRole('option', { name: 'Đối soát C/O' }).click();
  }

  const monitorForm = importRoot.getByRole('form', { name: 'Đối soát C/O' });
  await expect(monitorForm).toBeVisible();

  await monitorForm.getByRole('button', { name: 'Chạy đối soát ngay' }).click();

  await expect(page.getByText('Đã chạy đối soát C/O.')).toBeVisible();
  await expect(monitorForm.getByText('HTTP 500')).toHaveCount(0);
  await expect(monitorForm.getByRole('alert')).toHaveCount(0);
});
