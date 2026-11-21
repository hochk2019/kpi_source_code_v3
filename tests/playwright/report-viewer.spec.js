import { test, expect } from './fixtures.js';

import {
  openAccountsTab,
  openHQTab,
  openImportTab,
  loginAsAdmin,
  openReportsTab,
  openTeamsTab,
} from './utils.js';

test('quản trị viên xem báo cáo KPI và đổi cấu hình hiển thị', async ({ page }) => {
  await loginAsAdmin(page);
  await openReportsTab(page);
  const reportControls = page.getByRole('region', { name: 'Điều khiển báo cáo KPI' });

  // Widget "Top nhân viên" đã chuyển sang Dashboard tổng quan (dc93dfc); Report viewer mở thẳng vào khu khám phá phạm vi.
  await expect(page.getByRole('region', { name: 'Khám phá phạm vi báo cáo KPI' })).toBeVisible();

  const rangeSelect = reportControls.locator('label:has-text("Khoảng thời gian") + select').first();

  await rangeSelect.selectOption('all_time');
  await expect(rangeSelect).toHaveValue('all_time');

  await expect(
    page.getByText('Chưa có dữ liệu tờ khai trong khoảng thời gian đã chọn. Vui lòng import dữ liệu hoặc thay đổi bộ lọc.')
  ).toBeVisible();

  const licensesCheckbox = page.getByRole('checkbox', { name: 'Số giấy phép' });

  await expect(licensesCheckbox).toBeVisible();
  await licensesCheckbox.uncheck();
  await expect(licensesCheckbox).not.toBeChecked();
  await licensesCheckbox.check();
  await expect(licensesCheckbox).toBeChecked();
});

test('điều hướng tuần tự vẫn mở được báo cáo KPI sau khi đi qua nhiều tab', async ({ page }) => {
  await loginAsAdmin(page);

  await openImportTab(page);
  await openAccountsTab(page);
  await openTeamsTab(page);
  await openHQTab(page);
  await openReportsTab(page);

  await expect(page.locator('#app-tab-root-reports')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Điều khiển báo cáo KPI' })).toBeVisible();
});

test('mobile compact shell vẫn mở được báo cáo KPI sau chuỗi điều hướng tuần tự', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await loginAsAdmin(page);

  await openImportTab(page);
  await openAccountsTab(page);
  await openTeamsTab(page);
  await openHQTab(page);
  await openReportsTab(page);

  await expect(page.locator('#app-tab-root-reports')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Điều khiển báo cáo KPI' })).toBeVisible();
});

// "Sơ đồ report center" (ReportingWorkspaceGuidePanel) đã bỏ khỏi ReportViewer (dc93dfc). Ý nghĩa nghiệp vụ còn lại:
// trên mobile, khu lịch gửi có mặt trong report center, cuộn tới được và không tràn ngang khung 390px.
test('mobile report center vẫn tới được khu lịch gửi mà không tràn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await loginAsAdmin(page);
  await openReportsTab(page);

  const schedulePanel = page.locator('#report-viewer-schedule').getByRole('region', { name: 'Lập lịch gửi báo cáo KPI' });
  await schedulePanel.scrollIntoViewIfNeeded();
  await expect(schedulePanel).toBeInViewport();

  const box = await schedulePanel.boundingBox();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});

// Workflow guide (nút "Tới khu export") đã bỏ ở cng-0if.1; lối tắt hiện tại tới khu export là Command Center.
test('command center handoff focus đúng tới khu export của report center', async ({ page }) => {
  await loginAsAdmin(page);
  await openReportsTab(page);

  await page.getByRole('button', { name: /Mở Command Center/ }).first().click();
  const commandDialog = page.getByRole('dialog');
  await commandDialog.getByRole('searchbox', { name: 'Tìm thao tác trong Command Center' }).fill('phát hành & export');
  await commandDialog.getByRole('button', { name: /Báo cáo KPI: phát hành & export/ }).click();

  const exportSurface = page.locator('#app-workflow-reports-export');

  await expect(exportSurface).toBeVisible();
  await expect(exportSurface).toBeFocused();
});

test('schedule preview cập nhật đầu ra và next-run ngay khi chỉnh draft', async ({ page }) => {
  await loginAsAdmin(page);
  await openReportsTab(page);

  const schedulePanel = page.getByRole('region', { name: 'Lập lịch gửi báo cáo KPI' });

  await expect(schedulePanel.getByText('Xem trước lần gửi kế tiếp')).toBeVisible();

  await schedulePanel.getByLabel('Tên lịch gửi').fill('Lịch điều hành');
  await schedulePanel.getByLabel(/Email nhận/i).fill('ceo@company.vn, ops@company.vn');
  await schedulePanel.getByLabel('Chu kỳ gửi').selectOption('monthly');
  await schedulePanel.getByRole('spinbutton').fill('15');
  await schedulePanel.getByLabel('Thời gian gửi').fill('09:45');
  await schedulePanel.getByRole('checkbox', { name: 'PDF', exact: true }).check();

  await expect(schedulePanel).toContainText('Lịch điều hành');
  await expect(schedulePanel).toContainText('Ngày 15 hàng tháng lúc 09:45');
  await expect(schedulePanel).toContainText('Excel + PDF');
  await expect(schedulePanel).toContainText(/2 email • ceo@company\.vn, ops@company\.vn/);
  await expect(schedulePanel).toContainText(/Lần chạy dự kiến/);
  await expect(schedulePanel).toContainText(/09:45 \d{2}\/\d{2}\/\d{4}/);
});
