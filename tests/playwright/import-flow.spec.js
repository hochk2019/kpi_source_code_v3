import { test, expect } from './fixtures.js';

import {
  createSampleWorkbook,
  importWorkbookViaWizard,
  installWorkbookMock,
  loginAsAdmin,
  openImportTab,
  registerDialogAutoAccept,
} from './utils.js';

const NOVEMBER_ROW = {
  'Số tờ khai': 'TK-PLAY-001',
  Ngày: '15/11/2026',
  MST: '0101234567',
  'Công ty': 'Công ty Playwright',
  'Loại hình': 'A11',
  'Mục hàng': 5,
};

test('quản trị viên import tờ khai từ file Excel mẫu', async ({ page, mockState }, testInfo) => {
  registerDialogAutoAccept(page);
  // Danh sách tháng hiện tại lấy "hôm nay" từ đồng hồ trình duyệt, còn mock lọc theo mockToday.
  mockState.mockToday = '2026-11-20';
  await page.clock.setFixedTime(new Date('2026-11-20T09:00:00+07:00'));

  const { filePath, binary } = await createSampleWorkbook(testInfo, [NOVEMBER_ROW]);

  await loginAsAdmin(page);
  await openImportTab(page);
  await installWorkbookMock(page, binary);
  await importWorkbookViaWizard(page, filePath);

  // file-commit cắt số tờ khai còn chữ số; tên công ty là dấu hiệu nhìn thấy được.
  const savedRow = page.locator('tbody tr', { hasText: 'Công ty Playwright' });
  await expect(savedRow).toBeVisible();
});
