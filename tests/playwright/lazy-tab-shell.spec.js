import { test, expect } from './fixtures.js';

import { loginAsAdmin, openTabWithRoot } from './utils.js';

// Chunk lazy: bản build (`/assets/AdminPage-<hash>.js`) hoặc vite dev (`/src/components/admin/AdminPage.tsx`).
const ADMIN_CHUNK_PATTERN =
  /\/(?:assets\/AdminPage-[^/]+\.js|src\/components\/admin\/AdminPage\.tsx)(?:\?.*)?$/;
const REPORT_CENTER_CHUNK_PATTERN =
  /\/(?:assets\/ReportCenterPanel-[^/]+\.js|src\/components\/workflows\/ReportCenterPanel\.jsx)(?:\?.*)?$/;

// cng-lpvv: viet lai theo hanh vi dung hien tai. Shell dung Radix Tabs activationMode="manual"
// (cng-nmdd): focus o lai tren tab trigger sau khi chon — dung mau W3C APG — khong nhay vao panel.
// Trang thai dang tai duoc thong bao cho trinh doc man hinh qua role="status" thay vi cuop focus.
test('shell thông báo trạng thái tải và giữ focus trên tab trigger khi admin chunk còn đang tải', async ({ page }) => {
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
  await expect(loadingStatus).toContainText('Đang tải Quản trị');
  await expect(adminRoot).not.toBeFocused();
  await expect(page.getByRole('tab', { name: 'Quản trị', exact: true }).first()).toBeFocused();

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

  // Copy hien tai cua RuntimeErrorBoundary (admin-area-upgrade M5 da bo dong "Loi runtime").
  const runtimeAlert = page.getByRole('alert').filter({ hasText: 'Trang này gặp lỗi' });

  await expect(runtimeAlert).toContainText('Trang này gặp lỗi');
  await expect(runtimeAlert.getByRole('button', { name: 'Tải lại trang' })).toBeVisible();
});

// Trang Tổng quan cũ (co nut "Mở báo cáo KPI") đã gộp vào Báo cáo KPI (ui-refresh-2026); "reports" la
// tab mac dinh nen chunk ReportCenterPanel bat dau tai ngay sau dang nhap — chan chunk truoc login
// la du de bat trang thai fallback.
test('tab báo cáo hiển thị trạng thái tải khi report center chunk còn đang tải', async ({ page }) => {
  let releaseReportCenterChunk = () => {};
  const reportCenterChunkGate = new Promise((resolve) => {
    releaseReportCenterChunk = resolve;
  });

  await page.route(REPORT_CENTER_CHUNK_PATTERN, async (route) => {
    await reportCenterChunkGate;
    await route.continue();
  });

  await loginAsAdmin(page);

  const reportsRoot = page.locator('#app-tab-root-reports');
  const loadingStatus = reportsRoot.getByRole('status');

  await expect(reportsRoot).toBeVisible();
  await expect(loadingStatus).toContainText('Đang tải Báo cáo KPI');

  releaseReportCenterChunk();

  // Mo ta trang thuoc ReportCenterPanel — xuat hien ngay khi chunk tai xong,
  // khong can cho ReportViewer lazy ben trong.
  await expect(
    reportsRoot.getByText('Xem chi tiết KPI theo nhân viên và tổ đội', { exact: false }),
  ).toBeVisible();
  await expect(loadingStatus).toBeHidden();
});
