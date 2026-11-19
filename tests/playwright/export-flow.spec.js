import { test, expect } from './fixtures.js';

import {

  createSampleWorkbook,
  importWorkbookViaWizard,

  installWorkbookMock,

  loginAsAdmin,

  openImportTab,

  registerDialogAutoAccept,

} from './utils.js';



test('xuất Excel các tờ khai đã chọn trong Import Data', async ({ page }, testInfo) => {

  registerDialogAutoAccept(page);

  const { filePath, binary } = await createSampleWorkbook(testInfo);

  await loginAsAdmin(page);

  await openImportTab(page);

  await installWorkbookMock(page, binary);

  await importWorkbookViaWizard(page, filePath);

  const checkbox = page.locator('tbody input[type="checkbox"]').first();

  await checkbox.waitFor();

  await checkbox.check();



  const [download] = await Promise.all([

    page.waitForEvent('download'),

    page.getByRole('button', { name: 'Export Excel' }).click(),

  ]);



  const downloadPath = await download.path();

  expect(download.suggestedFilename()).toMatch(/tokhai_da_chon_/);

  expect(downloadPath).toBeTruthy();

});

