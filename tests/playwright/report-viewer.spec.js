import { promises as fs } from 'node:fs';

import XLSX from 'xlsx';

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

// cng-p37: nút "Xuất báo cáo" ở đầu trang xuất dữ liệu đang hiển thị. Read-model mock có kỳ cố định để tên file ổn định.
const EXPORT_RANGE = { from: '2026-03-01', to: '2026-03-31' };
const EXPORT_FILE_BASE = 'bao-cao-kpi-01-03-2026-31-03-2026';
const EXPORT_REPORT_VIEW = {
  meta: {},
  summary: {
    range: EXPORT_RANGE,
    ruleSet: { id: 'default', name: 'Default KPI' },
    summary: { decls: 3, import: 2, export: 1, kpi: 6.5, licenses: 2, co: 1, coLines: 3 },
    trend: { series: [] },
    companies: { staff: [], teams: [] },
  },
  staff: {
    items: [
      {
        key: 'lan',
        name: 'Nguyễn Thị Lan',
        teamLabel: 'Tổ Xanh',
        stats: { decls: 2, kpi: 5.5, import: 1, export: 1, items: 12, licenses: 2, co: 1, coLines: 3, licenseCodes: ['GP01'] },
        rows: [
          {
            date: '2026-03-05', so_tk: '10234567890', loai_hinh: 'A11', isExport: false, num_items: 10, licenses: 2,
            hasCO: true, coLineCount: 3, licenseCodes: ['GP01'], kpi: 3.5, mst: '0101234567', cong_ty: 'Công ty Ánh Dương',
          },
          { date: '2026-03-20', so_tk: '30111111111', loai_hinh: 'B11', isExport: true, num_items: 2, kpi: 2, mst: '0309876543', cong_ty: 'Công ty Bình Minh' },
        ],
      },
      {
        key: 'minh',
        name: 'Trần Văn Minh',
        teamLabel: 'Tổ Đỏ',
        stats: { decls: 1, kpi: 1, import: 1, export: 0, items: 3 },
        rows: [{ date: '2026-03-07', so_tk: '10999999999', loai_hinh: 'A12', kpi: 1, mst: '0101111111', cong_ty: 'Công ty Cửu Long' }],
      },
    ],
  },
  teams: { items: [] },
};

async function openReportsWithExportData(page) {
  await page.route('**/api/v4/reporting/view**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: EXPORT_REPORT_VIEW }) }),
  );
  await loginAsAdmin(page);
  await openReportsTab(page);
  const trigger = page.getByRole('button', { name: 'Xuất báo cáo', exact: true });
  await trigger.click();
  await expect(page.getByRole('menuitem', { name: /Excel \(\.xlsx\)/ })).not.toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  return trigger;
}

async function downloadVia(page, trigger, itemName) {
  await trigger.click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: itemName }).click(),
  ]);
  return download;
}

test('Xuất báo cáo: tải Excel và CSV thật theo dữ liệu đang hiển thị', async ({ page }) => {
  const trigger = await openReportsWithExportData(page);

  const xlsxDownload = await downloadVia(page, trigger, /Excel \(\.xlsx\)/);
  expect(xlsxDownload.suggestedFilename()).toBe(`${EXPORT_FILE_BASE}.xlsx`);
  const workbook = XLSX.read(await fs.readFile(await xlsxDownload.path()));
  expect(workbook.SheetNames).toEqual(['Tổng hợp', 'Chi tiết']);
  const summaryRows = XLSX.utils.sheet_to_json(workbook.Sheets['Tổng hợp'], { header: 1, raw: false });
  expect(summaryRows[0]).toEqual([
    'Nhân viên', 'Tổ đội', 'Tờ khai', 'Điểm KPI', 'Nhập', 'Xuất', 'Mục hàng', 'Số GP', 'Tờ khai C/O', 'Dòng C/O', 'Mã giấy phép',
  ]);
  expect(summaryRows.slice(1).map((row) => row.slice(0, 4))).toEqual([
    ['Nguyễn Thị Lan', 'Tổ Xanh', '2', '5.50'],
    ['Trần Văn Minh', 'Tổ Đỏ', '1', '1.00'],
  ]);
  expect(workbook.Sheets['Tổng hợp'].D2).toMatchObject({ t: 'n', v: 5.5 });
  const detail = workbook.Sheets['Chi tiết'];
  expect(detail.A1.v).toBe('Ngày');
  expect(detail.A2).toMatchObject({ t: 'n', w: '05/03/2026' });
  expect(XLSX.utils.sheet_to_json(detail, { header: 1, raw: false })).toHaveLength(4);
  const notifications = page.getByRole('region', { name: /Notifications/ });
  await expect(notifications.getByText('Đã xuất báo cáo Excel.')).toBeVisible();
  await expect(notifications.getByText(`${EXPORT_FILE_BASE}.xlsx`, { exact: true })).toBeVisible();

  const csvDownload = await downloadVia(page, trigger, /CSV \(\.csv, UTF-8\)/);
  expect(csvDownload.suggestedFilename()).toBe(`${EXPORT_FILE_BASE}.csv`);
  const csvBytes = await fs.readFile(await csvDownload.path());
  expect([...csvBytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const csvLines = csvBytes.toString('utf8').slice(1).split('\r\n');
  expect(csvLines[0]).toBe('Nhân viên,Tổ đội,Tờ khai,Điểm KPI,Nhập,Xuất,Mục hàng,Số GP,Tờ khai C/O,Dòng C/O,Mã giấy phép');
  expect(csvLines[1]).toBe('Nguyễn Thị Lan,Tổ Xanh,2,5.5,1,1,12,2,1,3,GP01');
});

test('Xuất báo cáo: PDF / In chỉ in vùng báo cáo, tiêu đề là tên file', async ({ page }, testInfo) => {
  const trigger = await openReportsWithExportData(page);
  await page.evaluate(() => {
    window.print = () => {
      window.__reportPrintState = {
        printing: document.documentElement.classList.contains('kpi-report-printing'),
        title: document.title,
      };
    };
  });

  await trigger.click();
  await page.getByRole('menuitem', { name: /PDF \/ In/ }).click();
  await expect.poll(() => page.evaluate(() => window.__reportPrintState)).toEqual({ printing: true, title: EXPORT_FILE_BASE });

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.ds-app-shell__sidebar')).toBeHidden();
  await expect(trigger).toBeHidden();
  await expect(page.locator('[data-report-print-root]')).toBeVisible();
  await expect(page.getByText('Kỳ báo cáo: 01/03/2026 – 31/03/2026 · Tất cả nhân viên')).toBeVisible();
  const shotPath = testInfo.outputPath('report-print.png');
  await page.screenshot({ path: shotPath, fullPage: true });
  await testInfo.attach('report-print', { path: shotPath, contentType: 'image/png' });
});
