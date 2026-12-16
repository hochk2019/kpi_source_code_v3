import { test, expect } from './fixtures.js';

import { loginAsAdmin, openImportTab, openTeamsTab } from './utils.js';

test('quản trị viên thêm nhân viên vào tổ và còn thấy sau khi rời trang', async ({ page }) => {
  const memberName = 'Playwright Member';

  await loginAsAdmin(page);
  await openTeamsTab(page);

  await page.getByRole('button', { name: 'Thêm nhân viên', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#member-dialog-name').fill(memberName);
  await expect(dialog.getByLabel('Họ tên')).toHaveValue(memberName);
  await dialog.getByRole('button', { name: 'Thêm nhân viên', exact: true }).click();

  await expect(page.getByRole('button', { name: memberName, exact: true })).toBeVisible();

  await openImportTab(page);
  await openTeamsTab(page);
  await expect(page.getByRole('button', { name: memberName, exact: true })).toBeVisible();
});
