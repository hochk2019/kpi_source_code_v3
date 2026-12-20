import { test, expect } from './fixtures.js';

import { loginAsAdmin } from './utils.js';

const RAIL_LABELS = ['Báo cáo KPI', 'Tờ khai', 'Gán MST và Đại lý', 'Tổ đội', 'Quy tắc KPI', 'Điểm cộng trừ', 'Quản trị'];

test('cột navy kiểu 1 có logo, nhóm Báo cáo và Vận hành, 7 tab không chồng', async ({ page }) => {
  await loginAsAdmin(page);

  const sidebar = page.locator('.ds-app-shell__sidebar');
  await expect(sidebar).toBeVisible();
  await expect(sidebar.getByRole('img', { name: 'Golden Logistics' })).toBeVisible();
  await expect(sidebar.getByText('Báo cáo', { exact: true })).toBeVisible();
  await expect(sidebar.getByText('Vận hành', { exact: true })).toBeVisible();
  await expect(sidebar.getByText('Hệ thống', { exact: true })).toBeVisible();
  const sideBox = await sidebar.boundingBox();
  expect(sideBox).not.toBeNull();
  expect(sideBox.x).toBeLessThanOrEqual(1);
  expect(sideBox.y).toBeLessThanOrEqual(1);
  expect(sideBox.width).toBeGreaterThanOrEqual(180);
  expect(sideBox.width).toBeLessThanOrEqual(200);

  const rail = page.locator('.ds-app-shell__rail');
  const tabs = rail.getByRole('tab');
  await expect(tabs).toHaveCount(RAIL_LABELS.length);
  for (const label of RAIL_LABELS) {
    await expect(rail.getByRole('tab', { name: label, exact: true })).toBeVisible();
  }

  // Thu tu tren man hinh la thu tu DOM (nhom tren, roi nhom day), khong phai thu tu nhan.
  let previous = null;
  for (let index = 0; index < RAIL_LABELS.length; index += 1) {
    const box = await tabs.nth(index).boundingBox();
    expect(box).not.toBeNull();
    expect(box.height).toBeGreaterThanOrEqual(44);
    if (previous) {
      expect(box.y).toBeGreaterThanOrEqual(previous.y + previous.height - 1);
    }
    previous = box;
  }
});

test('shell hẹp mở menu kéo ra 7 tab, mỗi mục chạm được', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAsAdmin(page);

  await expect(page.locator('.ds-app-shell__layout')).toHaveAttribute('data-shell-layout', 'compact');
  await expect(page.locator('.ds-app-shell__sidebar')).toHaveCount(0);

  await page.getByRole('button', { name: 'Mở menu', exact: true }).click();
  const drawerNav = page.locator('.ds-app-shell__drawer[data-state="open"] .ds-app-shell__drawer-nav');
  await expect(drawerNav).toBeVisible();
  await expect(drawerNav.getByText('Báo cáo', { exact: true })).toBeVisible();
  await expect(drawerNav.getByText('Vận hành', { exact: true })).toBeVisible();

  for (const label of RAIL_LABELS) {
    await expect(drawerNav.getByRole('tab', { name: label, exact: true })).toBeVisible();
  }

  const trigger = drawerNav.locator('.ds-app-shell__drawer-trigger').first();
  const box = await trigger.boundingBox();
  expect(box).not.toBeNull();
  expect(box.height).toBeGreaterThanOrEqual(44);
});
