import { test, expect } from './fixtures.js';
import { loginAsAdmin, openImportTab, openReportsTab, openTeamsTab } from './utils.js';
import { seedVisualNovember, VISUAL_TODAY } from './screenMocks.js';

// Dashboard đã gộp vào Báo cáo KPI. Ảnh Quản trị thuộc bead cng-qiy9.
// Ảnh trong thư mục snapshots là mẫu làm việc: chụp lại sau khi có dữ liệu giả, Lan xem rồi mới commit.
const PAGES = [
  { name: 'import', setup: (page) => openImportTab(page) },
  { name: 'teams', setup: (page) => openTeamsTab(page) },
  { name: 'reports', setup: (page) => openReportsTab(page) },
];

test.describe('Visual regression', () => {
  test.beforeEach(async ({ page, mockState }) => {
    await page.clock.setFixedTime(new Date(`${VISUAL_TODAY}T09:00:00+07:00`));
    seedVisualNovember(mockState);
    await loginAsAdmin(page);
  });

  for (const { name, setup } of PAGES) {
    test(`Page: ${name}`, async ({ page }) => {
      await setup(page);
      if (name === 'import') {
        await expect(page.getByRole('cell', { name: /Công ty Playwright/ }).first()).toBeVisible();
      } else {
        await expect(page.getByText('Trần Văn Minh', { exact: true }).first()).toBeVisible();
      }
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);

      await expect(page).toHaveScreenshot(`${name}.png`, {
        fullPage: true,
        animations: 'disabled',
      });
    });
  }
});
