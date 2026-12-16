import { test, expect } from './fixtures.js';

import { loginAsAdmin, openTabWithRoot } from './utils.js';

// Trang Điểm cộng trừ (design 5): một h1 = nhãn menu, có lối thêm phiếu và lối sang Báo cáo KPI.
test('quản trị viên mở trang điểm cộng trừ với lối thêm phiếu và sang báo cáo', async ({ page }) => {
  await loginAsAdmin(page);
  const root = await openTabWithRoot(page, 'Điểm cộng trừ', 'adjustments');

  await expect(root).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Điểm cộng trừ');
  // Tháng trống có hai nút cùng tên: thanh công cụ và dòng trạng thái trống.
  await expect(page.getByRole('button', { name: 'Thêm phiếu', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Xem trong Báo cáo KPI', exact: true })).toBeVisible();
});
