// cng-6u2: mỗi tab đúng một h1, text = nhãn menu trái; eyebrow thanh trên = tên nhóm menu (breadcrumb).
import { test, expect } from './fixtures.js';

import { loginAsAdmin } from './utils.js';

// ui-refresh-2026 1.2: menu trái là rail icon, nhãn đầy đủ nằm ở aria-label của từng tab (không còn nhóm có tiêu đề).
async function readNavigation(page) {
  const tabs = page.locator('.ds-app-shell__rail [role="tab"]');
  await tabs.first().waitFor();
  return tabs.evaluateAll((nodes) => nodes.map((tab) => ({ label: tab.getAttribute('aria-label')?.trim() ?? '' })));
}

test('mỗi tab chính có đúng một h1 khớp nhãn menu và nhóm menu', async ({ page }) => {
  test.setTimeout(120_000);
  await loginAsAdmin(page);

  const entries = await readNavigation(page);
  // ui-refresh-2026: admin thấy đủ 7 tab — dashboard đã gộp vào Báo cáo KPI, 'Lịch sử xuất'
  // không còn là tab riêng (nút trong trang Báo cáo KPI).
  expect(entries.map((entry) => entry.label)).toEqual(
    expect.arrayContaining(['Tờ khai', 'Gán MST và Đại lý', 'Báo cáo KPI', 'Tổ đội', 'Quy tắc KPI', 'Điểm cộng trừ', 'Quản trị']),
  );
  expect(entries).toHaveLength(7);

  const shellHeader = page.locator('.ds-app-shell__main > header');
  const activePanel = page.locator('[role="tabpanel"][data-state="active"]');

  for (const { label } of entries) {
    await test.step(label, async () => {
      const tab = page.locator('.ds-app-shell__rail').getByRole('tab', { name: label, exact: true });
      await tab.scrollIntoViewIfNeeded();
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');

      // Chờ chunk lazy của trang và dữ liệu mock để heading của trang (nếu có) đã render.
      await activePanel.locator('[id^="app-tab-root-"]').first().waitFor({ state: 'visible' });
      await expect(activePanel.getByRole('status').filter({ hasText: /^Đang tải/u })).toHaveCount(0);
      await page.waitForLoadState('networkidle').catch(() => {});

      const h1 = page.locator('h1');
      await expect(h1).toHaveCount(1);
      await expect(h1).toHaveText(label);
      await expect(shellHeader.locator('h1')).toHaveText(label);
    });
  }
});
