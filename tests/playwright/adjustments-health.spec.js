import { test, expect } from './fixtures.js';

import { loginAsAdmin } from './utils.js';

async function revealTab(page, tabName) {
  const visibleTab = page.getByRole('tab', { name: tabName });

  await page.getByRole('tab', { name: tabName, includeHidden: true }).first().waitFor({ state: 'attached' });

  if (await visibleTab.isVisible().catch(() => false)) {
    return visibleTab;
  }

  const group = page
    .locator('.ds-app-shell__nav-group')
    .filter({ has: page.getByRole('tab', { name: tabName, includeHidden: true }) })
    .first();

  if (await group.count()) {
    const toggle = group.locator('.ds-app-shell__group-toggle');
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
  }

  await visibleTab.waitFor();
  return visibleTab;
}

async function openTabWithRoot(page, tabName, tabId) {
  const tab = await revealTab(page, tabName);
  const root = page.locator(`#app-tab-root-${tabId}`);

  if (!(await root.isVisible().catch(() => false))) {
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
  }

  await root.waitFor({ state: 'visible' });
  return root;
}

// Workflow 3 chặng ("1. Chọn kỳ điều chỉnh"...) đã thay bằng PageHeader + tabs (cng-0if.5.4). Ý nghĩa nghiệp vụ còn lại:
// mở được workspace điều chỉnh, thấy tổng quan điểm KPI +/-, có lối thêm điểm và lối sang report center.
test('quản trị viên mở workspace điều chỉnh KPI với lối thêm điểm và handoff sang báo cáo', async ({ page }) => {
  await loginAsAdmin(page);
  const root = await openTabWithRoot(page, 'Điểm KPI +/- Thêm', 'adjustments');

  await expect(root).toBeVisible();
  await expect(root.getByRole('heading', { name: 'Điều chỉnh KPI', level: 1 })).toBeVisible();
  await expect(root.getByRole('heading', { name: 'Tổng quan điểm KPI +/-' })).toBeVisible();
  await expect(root.getByRole('button', { name: 'Mở form thêm điểm' })).toBeVisible();
  await expect(root.getByRole('button', { name: 'Tác động KPI' })).toBeVisible();
  await expect(root.getByRole('button', { name: 'Mở Report Center' })).toBeVisible();
});

// Dashboard sức khỏe dữ liệu nay có PageHeader "Sức khỏe Dữ liệu" và các tab triage (cng-0if.6.3).
test('quản trị viên mở dashboard sức khỏe dữ liệu và thấy các khối triage chính', async ({
  page,
}) => {
  await loginAsAdmin(page);
  const root = await openTabWithRoot(page, 'Sức khỏe dữ liệu', 'health');

  await expect(root).toBeVisible();
  await expect(root.getByRole('heading', { name: 'Health & sync triage' })).toBeVisible();
  // PageLayout + PageHeader cùng render h1 trùng tiêu đề (lỗi hệ thống thiết kế, theo dõi ở bead riêng).
  await expect(root.getByRole('heading', { name: 'Sức khỏe Dữ liệu', level: 1 }).first()).toBeVisible();
  await expect(root.getByRole('button', { name: /Đang tải…|Làm mới/u }).first()).toBeVisible();
  for (const tab of ['Tổng quan', 'Trùng lặp', 'Thiếu dữ liệu', 'ECUS', 'Cảnh báo']) {
    await expect(root.getByRole('button', { name: tab, exact: true })).toBeVisible();
  }
});