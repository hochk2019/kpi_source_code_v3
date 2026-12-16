import { promises as fs } from 'node:fs';

import XLSX from 'xlsx';

import { test, expect } from './fixtures.js';

import {
  createSampleWorkbook,
  importWorkbookViaWizard,
  installWorkbookMock,
  loginAsAdmin,
  openImportTab,
  registerDialogAutoAccept,
} from './utils.js';

test('xuất Excel danh sách tờ khai tháng đang xem', async ({ page, mockState }, testInfo) => {
  registerDialogAutoAccept(page);
  mockState.mockToday = '2026-11-20';
  await page.clock.setFixedTime(new Date('2026-11-20T09:00:00+07:00'));

  const { filePath, binary } = await createSampleWorkbook(testInfo, [
    {
      'Số tờ khai': 'TK-PLAY-001',
      Ngày: '15/11/2026',
      MST: '0101234567',
      'Công ty': 'Công ty Playwright',
      'Loại hình': 'A11',
      'Mục hàng': 5,
    },
  ]);

  await loginAsAdmin(page);
  await openImportTab(page);
  await installWorkbookMock(page, binary);
  await importWorkbookViaWizard(page, filePath);
  await expect(page.locator('tbody tr', { hasText: 'Công ty Playwright' })).toBeVisible();

  // Tháng đang xem không ghi month lên URL, nên tên file là "tất cả" — đúng exportFileName.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Xuất Excel', exact: true }).click(),
  ]);

  expect(download.suggestedFilename()).toBe('to-khai-tat-ca.xlsx');
  const workbook = XLSX.read(await fs.readFile(await download.path()));
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets['Tờ khai'], { header: 1, raw: false });
  expect(rows.flat().some((cell) => String(cell).includes('Công ty Playwright'))).toBe(true);
});
