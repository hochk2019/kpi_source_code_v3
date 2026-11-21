import { test, expect } from './fixtures.js';

import { loginAsAdmin, openReportsTab } from './utils.js';

// Chunk lazy: bản build (`/assets/AuditLog-<hash>.js`) hoặc vite dev (`/src/components/AuditLog.tsx`).
const AUDIT_CHUNK_PATTERN = /\/(?:assets\/AuditLog-[^/]+\.js|src\/components\/AuditLog\.tsx)(?:\?.*)?$/;
const REPORT_CENTER_CHUNK_PATTERN =
  /\/(?:assets\/ReportCenterPanel-[^/]+\.js|src\/components\/workflows\/ReportCenterPanel\.jsx)(?:\?.*)?$/;

// Workflow guide ("Mở audit trail") đã bỏ ở cng-0if.1; lối đi hiện tại từ report center là nút "Audit Trail".
async function navigateToAuditFromReportCenter(page) {
  await openReportsTab(page);
  await page.locator('#app-tab-root-reports').getByRole('button', { name: 'Audit Trail' }).click();
}

test('report center giữ tab root có focus ổn định khi audit chunk còn đang tải', async ({ page }) => {
  let releaseAuditChunk = () => {};
  const auditChunkGate = new Promise((resolve) => {
    releaseAuditChunk = resolve;
  });

  await page.route(AUDIT_CHUNK_PATTERN, async (route) => {
    await auditChunkGate;
    await route.continue();
  });

  await loginAsAdmin(page);
  await navigateToAuditFromReportCenter(page);

  const auditRoot = page.locator('#app-tab-root-audit');
  const loadingStatus = auditRoot.getByRole('status');

  await expect(auditRoot).toBeVisible();
  await expect(auditRoot).toBeFocused();
  await expect(loadingStatus).toContainText('Đang tải Nhật ký hệ thống');

  releaseAuditChunk();

  await expect(auditRoot.getByText('Lịch sao lưu CSDL')).toBeVisible();
  await expect(loadingStatus).toBeHidden();
});

test('audit tab hiển thị runtime error boundary khi lazy chunk tải lỗi', async ({ page }) => {
  await page.route(AUDIT_CHUNK_PATTERN, async (route) => {
    await route.abort('failed');
  });

  await loginAsAdmin(page);
  await navigateToAuditFromReportCenter(page);

  const runtimeAlert = page.getByRole('alert').filter({ hasText: 'Lỗi runtime' });

  await expect(runtimeAlert).toContainText('Lỗi runtime');
  await expect(runtimeAlert).toContainText('Không thể hiển thị Nhật ký hệ thống');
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
