import { test, expect } from '@playwright/test';

import {
  createSampleWorkbook,
  importWorkbookViaWizard,
  loginAsAdmin,
  openImportTab,
  openReportsTab,
} from './utils.js';

// Cùng điều kiện với runtime-login-smoke: preview SPA không phải API thật.
// Chạy bằng playwright.runtime.config.mjs hoặc PLAYWRIGHT_BASE_URL trỏ tới server đang sống.
async function skipUnlessRealApi(request) {
  let ok = false;
  try {
    const body = await (await request.get('/api/v4/health')).json();
    ok = body?.ok === true;
  } catch {
    ok = false;
  }
  test.skip(!ok, 'Bỏ qua: không có API thật (GET /api/v4/health phải là JSON { ok: true }).');
}

test.describe('runtime import + reporting smoke', () => {
  async function expectReportingScopeState(page, emptyText) {
    const exportButton = page.getByRole('button', { name: 'Xuất Excel' }).first();
    const noDataGuard = page.getByText(emptyText);

    // Báo cáo tải bất đồng bộ từ server thật: chờ một trong hai trạng thái xuất hiện rồi mới rẽ nhánh,
    // tránh kiểm tra isVisible() lúc dữ liệu còn đang tải.
    await expect(exportButton.or(noDataGuard)).toBeVisible();

    if (await exportButton.isVisible().catch(() => false)) {
      await expect(exportButton).toBeVisible();

      if (await exportButton.isDisabled()) {
        const disabledReason = exportButton.locator('xpath=../span[1]');
        await expect(disabledReason).toBeVisible();
      }

      return;
    }

    await expect(noDataGuard).toBeVisible();
  }

  test('import valid workbook via wizard and keeps export available in staff/team scopes', async ({
    page,
    request,
  }, testInfo) => {
    await skipUnlessRealApi(request);
    await loginAsAdmin(page);
    await openImportTab(page);

    const now = new Date();
    const today = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    const { filePath } = await createSampleWorkbook(testInfo, [
      {
        'Số tờ khai': 'TK-PLAY-001',
        Ngày: today,
        MST: '0101234567',
        'Công ty': 'Công ty Playwright',
        'Loại hình': 'A11',
        'Mục hàng': 5,
      },
    ]);

    await importWorkbookViaWizard(page, filePath);
    // DB thật có nhiều tờ khai cùng ngày (phân trang 10 dòng): tìm theo số tờ khai thay vì giả định nằm ở trang 1.
    await page.getByRole('searchbox', { name: 'Tìm số tờ khai, MST, công ty…' }).fill('TK-PLAY-001');
    await expect(page.locator('tbody tr', { hasText: 'Công ty Playwright' })).toBeVisible();

    await openReportsTab(page);

    await page.getByRole('tab', { name: 'Theo nhân viên', exact: true }).click();
    await expectReportingScopeState(page, 'Chưa có dữ liệu nhân viên trong giai đoạn được chọn.');

    await page.getByRole('tab', { name: 'Theo tổ đội', exact: true }).click();
    await expectReportingScopeState(page, 'Chưa có dữ liệu tổ đội trong giai đoạn được chọn.');
  });
});
