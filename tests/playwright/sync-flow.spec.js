import { test, expect, ECUS_COMMIT_RESULT, ECUS_PREVIEW_HASH } from './fixtures.js';
import { loginAsAdmin, openImportTab, registerDialogAutoAccept } from './utils.js';

const LEGACY_IMPORT_PATHS = [
  '/api/import/ecus/config',
  '/api/import/ecus/status',
  '/api/import/ecus/preview',
  '/api/import/ecus/run',
  '/api/import/search',
  '/api/import/deleted-declarations',
];

async function openEcusWizard(page) {
  await loginAsAdmin(page);
  await openImportTab(page);
  const importRoot = page.locator('#app-tab-root-import');
  await importRoot.getByRole('tab', { name: 'Nhập dữ liệu', exact: true }).click();
  await expect(page).toHaveURL(/importTab=import/);
  await importRoot.getByRole('radio', { name: /Đồng bộ ECUS/ }).check();
  await expect(importRoot.getByTestId('ecus-connection')).toContainText('Đã kết nối · ECUS-SERVER/ECUS5VNACCS');
  return importRoot;
}

test('đồng bộ ECUS qua wizard: kiểm tra, xác nhận, chạy job tới hoàn tất và ghi lịch sử', async ({
  page,
  apiEvents,
}) => {
  registerDialogAutoAccept(page);
  const importRoot = await openEcusWizard(page);

  await importRoot.locator('#ecus-from').fill('2025-08-01');
  await importRoot.locator('#ecus-to').fill('2025-08-02');
  const mstInput = importRoot.getByLabel('Chỉ lấy các MST');
  await mstInput.fill('0101234567');
  await mstInput.press('Enter');
  await expect(importRoot.getByRole('button', { name: 'Bỏ MST 0101234567' })).toBeVisible();

  // Bước 2: Kiểm tra
  await importRoot.getByRole('button', { name: 'Kiểm tra dữ liệu' }).click();
  await expect(importRoot.getByRole('heading', { name: 'Kết quả kiểm tra' })).toBeVisible();
  expect(apiEvents.preview).toHaveLength(1);
  expect(apiEvents.preview[0]?.path).toBe('/api/v4/declarations/imports/ecus-preview');
  expect(apiEvents.preview[0]?.body).toMatchObject({
    from: '2025-08-01',
    to: '2025-08-02',
    includeTaxCodes: ['0101234567'],
  });
  const previewTable = importRoot.getByRole('table', { name: 'Danh sách tờ khai sau khi kiểm tra' });
  await expect(previewTable.getByRole('cell', { name: 'TK-PREVIEW-001' })).toBeVisible();
  await expect(previewTable.getByRole('cell', { name: 'CÔNG TY ĐÃ CÓ' })).toBeVisible();

  // Bước 3: Xác nhận
  await importRoot.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(importRoot.getByRole('heading', { name: 'Xác nhận nhập dữ liệu' })).toBeVisible();
  await expect(importRoot.getByText('Nguồn: Đồng bộ ECUS · 2025-08-01 – 2025-08-02')).toBeVisible();
  await importRoot.getByLabel('Ghi chú lô nhập (không bắt buộc)').fill('Playwright ECUS');
  await importRoot.getByRole('button', { name: 'Bắt đầu nhập' }).click();

  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('heading', { name: 'Xác nhận nhập 3 tờ khai' })).toBeVisible();
  expect(apiEvents.run).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Nhập dữ liệu' }).click();

  // Bước 4: Kết quả (sau khi poll job tới completed)
  await expect(importRoot.getByRole('heading', { name: 'Nhập dữ liệu hoàn tất' })).toBeVisible({ timeout: 15_000 });
  expect(apiEvents.run).toHaveLength(1);
  expect(apiEvents.run[0]?.path).toBe('/api/v4/declarations/imports/ecus-commit');
  expect(apiEvents.run[0]?.body).toMatchObject({
    from: '2025-08-01',
    to: '2025-08-02',
    includeTaxCodes: ['0101234567'],
    previewHash: ECUS_PREVIEW_HASH,
    fetchedTotal: 3,
    reason: 'Playwright ECUS',
    async: true,
  });
  expect(apiEvents.jobPolls.length).toBeGreaterThanOrEqual(2);
  expect(new Set(apiEvents.jobPolls)).toEqual(new Set(['job-ecus-001']));

  const resultSection = importRoot.locator('section[aria-labelledby="import-result-heading"]');
  for (const [label, value] of [
    ['Thêm mới', ECUS_COMMIT_RESULT.imported],
    ['Cập nhật', ECUS_COMMIT_RESULT.updated],
    ['Bỏ qua', ECUS_COMMIT_RESULT.skipped],
  ]) {
    await expect(
      resultSection.locator('dl > div').filter({ has: page.locator('dt', { hasText: label }) }).locator('dd')
    ).toHaveText(String(value));
  }
  await expect(resultSection.getByText(/Lô job-ecus-001 ·/)).toBeVisible();

  // Danh sách được làm mới qua kho shared-sync trước khi hiện nút "Xem trong danh sách".
  const openList = resultSection.getByRole('button', { name: 'Xem trong danh sách' });
  await expect(openList).toBeVisible();
  expect(
    apiEvents.requests.some(
      ({ method, path }) => method === 'GET' && path === '/api/v4/shared-sync/storage/decl_rows_v1'
    )
  ).toBe(true);
  await openList.click();
  await expect(page).toHaveURL(/importTab=list/);
  await expect(importRoot.getByRole('tab', { name: 'Danh sách tờ khai' })).toHaveAttribute('aria-selected', 'true');

  // Lịch sử nhập có job vừa chạy với đúng số liệu.
  await importRoot.getByRole('tab', { name: 'Lịch sử nhập' }).click();
  const historyTable = importRoot.getByRole('table', { name: 'Lịch sử các lô nhập tờ khai' });
  const jobRow = historyTable.getByRole('row').filter({ hasText: 'ECUS' }).first();
  await expect(jobRow).toBeVisible();
  await expect(jobRow).toContainText('Hoàn tất');
  await expect(jobRow).toContainText('admin');
  const cells = jobRow.getByRole('cell');
  await expect(cells.nth(5)).toHaveText(String(ECUS_COMMIT_RESULT.imported));
  await expect(cells.nth(6)).toHaveText(String(ECUS_COMMIT_RESULT.updated));
  await expect(cells.nth(7)).toHaveText(String(ECUS_COMMIT_RESULT.skipped));

  expect(apiEvents.requests.some(({ path }) => LEGACY_IMPORT_PATHS.includes(path))).toBe(false);
});

test('hủy hộp thoại xác nhận không gọi ecus-commit', async ({ page, apiEvents }) => {
  registerDialogAutoAccept(page);
  const importRoot = await openEcusWizard(page);

  await importRoot.locator('#ecus-from').fill('2025-08-01');
  await importRoot.locator('#ecus-to').fill('2025-08-02');
  await importRoot.getByRole('button', { name: 'Kiểm tra dữ liệu' }).click();
  await expect(importRoot.getByRole('heading', { name: 'Kết quả kiểm tra' })).toBeVisible();
  await importRoot.getByRole('button', { name: 'Tiếp tục' }).click();
  await importRoot.getByRole('button', { name: 'Bắt đầu nhập' }).click();

  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Hủy' }).click();
  await expect(dialog).toBeHidden();
  await expect(importRoot.getByRole('heading', { name: 'Xác nhận nhập dữ liệu' })).toBeVisible();
  expect(apiEvents.run).toHaveLength(0);
});
