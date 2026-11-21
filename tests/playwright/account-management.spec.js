import { test, expect } from './fixtures.js';

import {
  dismissAppAlert,
  loginAsAdmin,
  openAccountsTab,
  registerDialogAutoAccept,
} from './utils.js';

test('quản trị viên tạo và xóa tài khoản từ giao diện quản trị', async ({ page }) => {
  registerDialogAutoAccept(page);

  await loginAsAdmin(page);
  await openAccountsTab(page);

  const username = 'playwright-user';
  const accountsTable = page.getByRole('table', { name: 'Danh sách tài khoản KPI' });

  await page.getByPlaceholder('username').fill(username);
  await page.getByPlaceholder('Tên người dùng').fill('Tài khoản Playwright');
  await page.getByPlaceholder(/Ít nhất \d+ ký tự/).fill('Playwright@2026');
  // Nút submit form "Tạo tài khoản mới" mang nhãn i18n `common.create` = "Tạo"; app báo thành công bằng alertdialog.
  await page.getByRole('button', { name: 'Tạo', exact: true }).click();
  await dismissAppAlert(page, 'Đã tạo tài khoản mới.');

  const accountRow = accountsTable.locator('tbody tr', { hasText: username });

  await expect(accountRow).toBeVisible();

  await accountRow.getByRole('button', { name: 'Xóa tài khoản' }).click();

  // AccountDeleteDialog (i18n): tiêu đề "Xác nhận xóa tài khoản", ô nhập `Nhập "<username>" để xác nhận`, nút "Xóa".
  const deleteDialog = page.getByRole('dialog', { name: 'Xác nhận xóa tài khoản' });
  const confirmInput = deleteDialog.getByRole('textbox', { name: `Nhập "${username}" để xác nhận` });
  const confirmButton = deleteDialog.getByRole('button', { name: 'Xóa', exact: true });

  await expect(confirmButton).toBeDisabled();
  await confirmInput.fill(username);
  await confirmButton.click();

  await expect(accountRow).toHaveCount(0);
});
