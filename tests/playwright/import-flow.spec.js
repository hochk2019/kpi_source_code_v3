import { test, expect } from './fixtures.js';

import {

  createSampleWorkbook,
  importWorkbookViaWizard,

  installWorkbookMock,

  loginAsAdmin,

  openImportTab,

  registerDialogAutoAccept,

} from './utils.js';



test('quản trị viên import tờ khai từ file Excel mẫu', async ({ page }, testInfo) => {

  registerDialogAutoAccept(page);

  const { filePath, binary } = await createSampleWorkbook(testInfo);

  await loginAsAdmin(page);

  await openImportTab(page);

  await installWorkbookMock(page, binary);

  await importWorkbookViaWizard(page, filePath);

  const savedRow = page.locator('tbody tr', { hasText: 'TK-PLAY-001' });

  await expect(savedRow).toBeVisible();

  await expect(savedRow).toContainText('Công ty Playwright');

});

