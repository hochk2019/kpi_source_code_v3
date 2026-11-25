// cng-6u2: mỗi tab đúng một h1, text = nhãn menu trái; eyebrow thanh trên = tên nhóm menu (breadcrumb).
import { test, expect } from './fixtures.js';

import { loginAsAdmin } from './utils.js';

async function readNavigation(page) {
  const groups = page.locator('.ds-app-shell__nav-group');
  await groups.first().waitFor();
  return groups.evaluateAll((nodes) =>
    nodes.flatMap((group) => {
      const section = group.querySelector('.ds-app-shell__group-title')?.textContent?.trim() ?? '';
      return Array.from(group.querySelectorAll('[role="tab"]')).map((tab) => ({
        section,
        label: tab.textContent.trim(),
      }));
    }),
  );
}

test('mỗi tab chính có đúng một h1 khớp nhãn menu và nhóm menu', async ({ page }) => {
  test.setTimeout(120_000);
  await loginAsAdmin(page);

  const entries = await readNavigation(page);
  // Admin thấy đủ 12 tab (kiểm kê evidence/h1-audit); nhãn Import đã thống nhất "Nhập liệu tờ khai".
  expect(entries.map((entry) => entry.label)).toEqual(
    expect.arrayContaining(['Tổng quan KPI', 'Nhập liệu tờ khai', 'Báo cáo KPI', 'Lịch sử export']),
  );
  expect(entries).toHaveLength(12);

  const shellHeader = page.locator('.ds-app-shell__main > header');
  const activePanel = page.locator('[role="tabpanel"][data-state="active"]');

  for (const { section, label } of entries) {
    await test.step(label, async () => {
      const tab = page.locator('.ds-app-shell__nav-list').getByRole('tab', { name: label, exact: true });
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
      await expect(shellHeader.locator('p').first()).toHaveText(section);
    });
  }
});
