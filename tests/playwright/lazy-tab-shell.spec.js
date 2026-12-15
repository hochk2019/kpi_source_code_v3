import { test, expect } from './fixtures.js';

import { loginAsAdmin, openTabWithRoot } from './utils.js';

// Chunk lazy: bản build (`/assets/AdminPage-<hash>.js`) hoặc vite dev (`/src/components/admin/AdminPage.tsx`).
const ADMIN_CHUNK_PATTERN =
  /\/(?:assets\/AdminPage-[^/]+\.js|src\/components\/admin\/AdminPage\.tsx)(?:\?.*)?$/;
const REPORT_CENTER_CHUNK_PATTERN =
  /\/(?:assets\/ReportCenterPanel-[^/]+\.js|src\/components\/workflows\/ReportCenterPanel\.jsx)(?:\?.*)?$/;

test('shell giữ tab root có focus ổn định khi admin chunk còn đang tải', async ({ page }) => {
  let releaseAdminChunk = () => {};
  const adminChunkGate = new Promise((resolve) => {
    releaseAdminChunk = resolve;
  });

  await page.route(ADMIN_CHUNK_PATTERN, async (route) => {
    await adminChunkGate;
    await route.continue();
  });

  await loginAsAdmin(page);
  await openTabWithRoot(page, 'Quản trị', 'admin');

  const adminRoot = page.locator('#app-tab-root-admin');
  const loadingStatus = adminRoot.getByRole('status');

  await expect(adminRoot).toBeVisible();
  await expect(adminRoot).toBeFocused();
  await expect(loadingStatus).toContainText('Đang tải Quản trị');

  releaseAdminChunk();

  // Dải chuyển view (Trạng thái / Nhật ký / ...) thuộc AdminPage nên xuất hiện ngay khi chunk tải xong.
  await expect(adminRoot.getByRole('tab', { name: 'Nhật ký' })).toBeVisible();
  await expect(loadingStatus).toBeHidden();
});

test('admin tab hiển thị runtime error boundary khi lazy chunk tải lỗi', async ({ page }) => {
  await page.route(ADMIN_CHUNK_PATTERN, async (route) => {
    await route.abort('failed');
  });

  await loginAsAdmin(page);
  await openTabWithRoot(page, 'Quản trị', 'admin');

  const runtimeAlert = page.getByRole('alert').filter({ hasText: 'Lỗi runtime' });

  await expect(runtimeAlert).toContainText('Lỗi runtime');
  await expect(runtimeAlert).toContainText('Không thể hiển thị Quản trị');
  await expect(runtimeAlert.getByRole('button', { name: 'Thử hiển thị lại' })).toBeVisible();
});

// Workflow guide đã bỏ; hành động nhanh "Mở báo cáo KPI" trên Dashboard tổng quan thay thế điểm vào này.
test('hành động nhanh giữ fallback focus trên tab báo cáo khi report center còn đang tải', async ({ page }) => {
  let releaseReportCenterChunk = () => {};
  const reportCenterChunkGate = new Promise((resolve) => {
    releaseReportCenterChunk = resolve;
  });

  await page.route(REPORT_CENTER_CHUNK_PATTERN, async (route) => {
    await reportCenterChunkGate;
    await route.continue();
  });

  await loginAsAdmin(page);
  await page.getByRole('button', { name: 'Mở báo cáo KPI' }).click();

  const reportsRoot = page.locator('#app-tab-root-reports');
  const loadingStatus = reportsRoot.getByRole('status');

  await expect(reportsRoot).toBeVisible();
  await expect(reportsRoot).toBeFocused();
  await expect(loadingStatus).toContainText('Đang tải Báo cáo KPI');

  releaseReportCenterChunk();

  await expect(page.getByRole('region', { name: 'Điều khiển báo cáo KPI' })).toBeVisible();
  await expect(loadingStatus).toBeHidden();
});
