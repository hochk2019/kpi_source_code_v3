import { test, expect } from './fixtures.js';
import { loginAsAdmin, openAdminTab, openImportTab, openReportsTab, openTeamsTab } from './utils.js';
import { seedVisualAdmin, seedVisualNovember, VISUAL_TODAY } from './screenMocks.js';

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

// cng-qiy9: 5 muc cua trang Quan tri — seed rieng (seedVisualAdmin), mo tab shell "Quan tri"
// roi bam tab muc trong trang. Anh baseline cho Lan duyet truoc khi commit.
const ADMIN_VIEWS = [
  { view: 'status', marker: '[data-testid="admin-status-strip"]' },
  { view: 'log', marker: '[data-testid="admin-log-view"]' },
  { view: 'access', marker: '[data-testid="admin-access-view"]' },
  { view: 'accounts', marker: '[data-testid="admin-accounts-view"]' },
  { view: 'backup', marker: '[data-testid="admin-backup-view"]' },
];

test.describe('Visual regression — Quản trị', () => {
  test.beforeEach(async ({ page, mockState }) => {
    await page.clock.setFixedTime(new Date(`${VISUAL_TODAY}T09:00:00+07:00`));
    seedVisualNovember(mockState);
    seedVisualAdmin(mockState);
    await loginAsAdmin(page);
    await openAdminTab(page);
  });

  for (const { view, marker } of ADMIN_VIEWS) {
    test(`Admin: ${view}`, async ({ page }) => {
      await page.locator(`#admin-tab-${view}`).click();
      await page.locator(marker).waitFor({ state: 'visible' });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);

      await expect(page).toHaveScreenshot(`admin-${view}.png`, {
        fullPage: true,
        animations: 'disabled',
      });
    });
  }
});
