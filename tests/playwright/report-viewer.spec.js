import { promises as fs } from 'node:fs';

import XLSX from 'xlsx';

import { test, expect } from './fixtures.js';

import {
  openAdminTab,
  openHQTab,
  openImportTab,
  loginAsAdmin,
  openReportsTab,
  openTeamsTab,
} from './utils.js';

test('quản trị viên xem báo cáo KPI và đổi cấu hình hiển thị', async ({ page }) => {
  await loginAsAdmin(page);
  await openReportsTab(page);
  // ui-refresh 2.2 (2b24fa9): cum dieu khien dung role=group; select ky nam trong label "Ky".
  const reportControls = page.getByRole('group', { name: 'Điều khiển báo cáo KPI' });

  // View Tổng quan của report center (ui-refresh-2026 muc 4): region chính là bảng tổng quan KPI.
  await expect(page.getByRole('region', { name: 'Tổng quan KPI' })).toBeVisible();

  const rangeSelect = reportControls.getByRole('combobox', { name: 'Kỳ', exact: true });

  await rangeSelect.selectOption('all_time');
  await expect(rangeSelect).toHaveValue('all_time');

  // "Cau hinh hien thi" hien tai nam trong popover Tuy chon: bo quy tac KPI + thong tin cach tinh diem.
  await reportControls.getByRole('button', { name: 'Tùy chọn' }).click();
  await expect(page.getByLabel('Bộ quy tắc KPI')).toBeVisible();
  await expect(page.getByText('Cách tính điểm')).toBeVisible();
  await page.keyboard.press('Escape');
});

test('điều hướng tuần tự vẫn mở được báo cáo KPI sau khi đi qua nhiều tab', async ({ page }) => {
  await loginAsAdmin(page);

  await openImportTab(page);
  await openAdminTab(page);
  await openTeamsTab(page);
  await openHQTab(page);
  await openReportsTab(page);

  await expect(page.locator('#app-tab-root-reports')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Điều khiển báo cáo KPI' })).toBeVisible();
});

test('mobile compact shell vẫn mở được báo cáo KPI sau chuỗi điều hướng tuần tự', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await loginAsAdmin(page);

  await openImportTab(page);
  await openAdminTab(page);
  await openTeamsTab(page);
  await openHQTab(page);
  await openReportsTab(page);

  await expect(page.locator('#app-tab-root-reports')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Điều khiển báo cáo KPI' })).toBeVisible();
});

// "Sơ đồ report center" (ReportingWorkspaceGuidePanel) đã bỏ khỏi ReportViewer (dc93dfc). Ý nghĩa nghiệp vụ còn lại:
// trên mobile, khu lịch gửi có mặt trong report center, cuộn tới được và không tràn ngang khung 390px.
// ui-refresh-2026: lịch gửi là một view riêng trong report center, phải qua tab "Lịch gửi báo cáo".
test('mobile report center vẫn tới được khu lịch gửi mà không tràn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await loginAsAdmin(page);
  await openReportsTab(page);
  await page.getByRole('tab', { name: 'Lịch gửi báo cáo' }).click();

  const schedulePanel = page.locator('#report-viewer-schedule').getByRole('region', { name: 'Lịch gửi báo cáo KPI' });
  await schedulePanel.scrollIntoViewIfNeeded();
  await expect(schedulePanel).toBeInViewport();

  const box = await schedulePanel.boundingBox();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});

// Workflow guide (nút "Tới khu export") đã bỏ ở cng-0if.1 và anchor "#app-workflow-reports-export" không còn.
// Ý nghĩa nghiệp vụ hiện tại: command center deep-link đúng vào view của report center.
test('command center deep-link tới view lịch gửi của report center', async ({ page }) => {
  await loginAsAdmin(page);
  await openReportsTab(page);

  await page.getByRole('button', { name: /Tìm tờ khai, doanh nghiệp/ }).first().click();
  const commandDialog = page.getByRole('dialog');
  await commandDialog.getByRole('searchbox', { name: 'Ô tìm kiếm tờ khai, doanh nghiệp, nhân viên' }).fill('lịch gửi');
  // Lenh dieu huong co href render la lien ket that (<a>), khong phai button.
  await commandDialog.getByRole('link', { name: /Báo cáo: Lịch gửi báo cáo/ }).click();

  await expect(page).toHaveURL(/view=schedule/);
  await expect(page.getByRole('region', { name: 'Lịch gửi báo cáo KPI' })).toBeVisible();
});

// Form lịch gửi chuyển từ inline trong section sang dialog "Tạo lịch gửi" (ui-refresh-2026);
// khoi preview "Xem truoc lan gui ke tiep" nam trong dialog va cap nhat theo draft (client-side).
test('schedule preview cập nhật đầu ra và next-run ngay khi chỉnh draft', async ({ page }) => {
  await loginAsAdmin(page);
  await openReportsTab(page);
  await page.getByRole('tab', { name: 'Lịch gửi báo cáo' }).click();

  await page.getByRole('button', { name: 'Tạo lịch gửi' }).click();
  const dialog = page.getByRole('dialog');

  await expect(dialog.getByText('Xem trước lần gửi kế tiếp')).toBeVisible();

  await dialog.getByLabel('Tên lịch gửi').fill('Lịch điều hành');
  await dialog.getByLabel(/Email nhận/i).fill('ceo@company.vn, ops@company.vn');
  await dialog.getByLabel('Chu kỳ gửi').selectOption('monthly');
  await dialog.getByLabel('Ngày trong tháng').fill('15');
  await dialog.getByLabel('Thời gian gửi').fill('09:45');
  await dialog.getByRole('checkbox', { name: 'PDF', exact: true }).check();

  await expect(dialog).toContainText('Lịch điều hành');
  await expect(dialog).toContainText('Ngày 15 hàng tháng lúc 09:45');
  await expect(dialog).toContainText('Excel + PDF');
  await expect(dialog).toContainText(/2 email • ceo@company\.vn, ops@company\.vn/);
  await expect(dialog).toContainText(/Lần chạy dự kiến/);
  await expect(dialog).toContainText(/09:45/);
  await expect(dialog).toContainText(/\d{2}\/\d{2}\/\d{4}/);
});

// cng-p37: nút "Xuất báo cáo" ở đầu trang xuất dữ liệu đang hiển thị. Read-model mock có kỳ cố định để tên file ổn định.
const EXPORT_RANGE = { from: '2026-03-01', to: '2026-03-31' };
const EXPORT_FILE_BASE = 'bao-cao-kpi-01-03-2026-31-03-2026';
const EXPORT_FILE_BASE_OVERVIEW = 'bao-cao-kpi-tong-quan-01-03-2026-31-03-2026';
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
  // Design 18.1 (2e54870, report-page-upgrade): workbook theo các view của trang; sheet rỗng bị bỏ trừ "Tổng quan".
  expect(workbook.SheetNames).toEqual(['Tổng quan', 'Nhận định', 'Theo nhân viên', 'Theo doanh nghiệp', 'Tờ khai']);
  const overviewRows = XLSX.utils.sheet_to_json(workbook.Sheets['Tổng quan'], { header: 1, raw: true });
  const findRow = (rows, label) => rows.find((row) => row[0] === label);
  expect(findRow(overviewRows, 'Chỉ tiêu')).toEqual(['Chỉ tiêu', 'Giá trị', 'Kỳ trước', 'Thay đổi (%)']);
  expect(findRow(overviewRows, 'Tổng tờ khai')?.[1]).toBe(3);
  expect(findRow(overviewRows, 'Điểm KPI')?.[1]).toBe(6.5);
  const declRows = XLSX.utils.sheet_to_json(workbook.Sheets['Tờ khai'], { header: 1, raw: false });
  const declNumbers = declRows.flat().filter((cell) => /^\d{11}$/.test(String(cell)));
  expect(declNumbers.sort()).toEqual(['10234567890', '10999999999', '30111111111']);
  const notifications = page.getByRole('region', { name: /Notifications/ });
  await expect(notifications.getByText('Đã xuất báo cáo Excel.')).toBeVisible();
  await expect(notifications.getByText(`${EXPORT_FILE_BASE}.xlsx`, { exact: true })).toBeVisible();

  // CSV theo view đang xem (Tổng quan) và tên file có slug view (design 18.1).
  const csvDownload = await downloadVia(page, trigger, /CSV \(\.csv, UTF-8\)/);
  expect(csvDownload.suggestedFilename()).toBe(`${EXPORT_FILE_BASE_OVERVIEW}.csv`);
  const csvBytes = await fs.readFile(await csvDownload.path());
  expect([...csvBytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const csvLines = csvBytes.toString('utf8').slice(1).split('\r\n');
  expect(csvLines).toContain('Chỉ tiêu,Giá trị,Kỳ trước,Thay đổi (%)');
  expect(csvLines.some((line) => line.startsWith('Tổng tờ khai,3'))).toBe(true);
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
  await expect.poll(() => page.evaluate(() => window.__reportPrintState)).toEqual({ printing: true, title: EXPORT_FILE_BASE_OVERVIEW });

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.ds-app-shell__sidebar')).toBeHidden();
  await expect(trigger).toBeHidden();
  await expect(page.locator('[data-report-print-root]')).toBeVisible();
  // Dòng đầu bản in (design 18.1): "Báo cáo KPI · <view> · Kỳ báo cáo: … · Bộ quy tắc: … · In lúc …".
  await expect(page.getByText(/Báo cáo KPI · Tổng quan · Kỳ báo cáo: 01\/03\/2026 – 31\/03\/2026/)).toBeVisible();
  const shotPath = testInfo.outputPath('report-print.png');
  await page.screenshot({ path: shotPath, fullPage: true });
  await testInfo.attach('report-print', { path: shotPath, contentType: 'image/png' });
});
