import { test, expect } from './fixtures.js';

import { loginAsAdmin, openHQTab, openImportTab } from './utils.js';

test('quản trị viên thêm đại lý HQ và còn thấy sau khi rời trang', async ({ page }) => {
  const mst = '0312345678';
  const fullName = 'Công ty Hợp Tác';
  const shortName = 'Hợp Tác';

  await loginAsAdmin(page);
  await openHQTab(page);

  await page.getByRole('button', { name: 'Thêm đại lý', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('MST đại lý').fill(mst);
  await dialog.getByLabel('Tên đại lý').fill(fullName);
  await dialog.getByLabel('Tên viết tắt').fill(shortName);
  await dialog.getByRole('button', { name: 'Thêm đại lý', exact: true }).click();

  await expect(page.getByText('Đã thêm đại lý Hợp Tác')).toBeVisible();
  await expect(page.getByRole('cell', { name: fullName, exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: mst, exact: true })).toBeVisible();

  await openImportTab(page);
  await openHQTab(page);
  await expect(page.getByRole('cell', { name: fullName, exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: mst, exact: true })).toBeVisible();
});
