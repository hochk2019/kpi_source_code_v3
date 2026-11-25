import path from 'node:path';

import { promises as fs } from 'node:fs';

import XLSX from 'xlsx';

import { expect } from '@playwright/test';



export function registerDialogAutoAccept(page, { promptText = 'Playwright@2026' } = {}) {

  page.on('dialog', (dialog) => {
    if (dialog.type() === 'prompt') {
      dialog.accept(promptText).catch(() => {});
      return;
    }

    dialog.accept().catch(() => {});

  });

}



export async function loginAsAdmin(page) {

  await page.goto('/');

  const loginButton = page.getByRole('button', { name: 'Đăng nhập quản trị' });
  const logoutButton = page.getByRole('button', { name: 'Đăng xuất' });

  await Promise.race([
    loginButton.waitFor({ state: 'visible', timeout: 10000 }),
    logoutButton.waitFor({ state: 'visible', timeout: 10000 }),
  ]);

  if (await logoutButton.isVisible().catch(() => false)) {
    return;
  }

  await loginButton.click();
  // Mock API chấp nhận admin/admin123; spec runtime (server thật) truyền mật khẩu qua env, không ghi vào repo.
  await page.getByPlaceholder('admin').fill(process.env.PLAYWRIGHT_ADMIN_USERNAME || 'admin');
  await page.getByPlaceholder(/•/).fill(process.env.PLAYWRIGHT_ADMIN_PASSWORD || 'admin123');

  const loginResponse = await Promise.all([
    page.waitForResponse((resp) => {
      if (resp.request().method() !== 'POST') {
        return false;
      }
      const pathname = new URL(resp.url()).pathname;
      return pathname === '/api/v4/auth/login';
    }),
    page.getByRole('button', { name: /^Đăng nhập$/i }).click(),
  ]).then(([response]) => response);

  if (loginResponse.status() >= 400) {
    const payload = await loginResponse.text().catch(() => '');
    throw new Error(`Đăng nhập quản trị thất bại (${loginResponse.status()}): ${payload}`);
  }

  const signedInWithoutReload = await page
    .getByRole('button', { name: 'Đăng xuất' })
    .isVisible()
    .catch(() => false);

  if (!signedInWithoutReload) {
    await page.reload();
  }

  await page.getByRole('button', { name: 'Đăng xuất' }).waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Đăng nhập quản trị' }).waitFor({ state: 'hidden', timeout: 20000 });

}

async function revealTab(page, tabName) {

  const visibleTab = page.getByRole('tab', { name: tabName });

  // Sidebar render sau khi đăng nhập: chờ tab có trong DOM (kể cả đang ẩn trong nhóm thu gọn ở shell compact)
  // trước khi quyết định có cần mở nhóm hay không, tránh race bỏ qua bước mở nhóm.
  await page.getByRole('tab', { name: tabName, includeHidden: true }).first().waitFor({ state: 'attached' });

  if (await visibleTab.isVisible().catch(() => false)) {
    return visibleTab;
  }

  const group = page
    .locator('.ds-app-shell__nav-group')
    .filter({ has: page.getByRole('tab', { name: tabName, includeHidden: true }) })
    .first();

  if (await group.count()) {
    const toggle = group.locator('.ds-app-shell__group-toggle');
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
  }

  await visibleTab.waitFor();

  return visibleTab;

}



export async function openImportTab(page) {
  const importTab = await revealTab(page, 'Nhập liệu tờ khai');
  const importRoot = page.locator('#app-tab-root-import');

  if (!(await importRoot.isVisible().catch(() => false))) {

    await importTab.scrollIntoViewIfNeeded();
    await importTab.click();

  }

  if (!(await importRoot.isVisible().catch(() => false))) {

    await page.getByRole('button', { name: 'Command Center' }).first().click();

    const commandDialog = page.getByRole('dialog');
    const commandSearch = commandDialog.getByRole('searchbox', { name: 'Tìm thao tác trong Command Center' });

    await commandSearch.fill('Nhập liệu tờ khai');
    await commandDialog.getByRole('button', { name: /^Đi tới tab Nhập liệu tờ khai/i }).click();

  }

  await importRoot.waitFor({ state: 'visible' });
  await Promise.any([
    page.getByRole('button', { name: /Xem trước/i }).waitFor({ timeout: 5000 }),
    page.getByRole('button', { name: /Đồng bộ/i }).waitFor({ timeout: 5000 }),
    importRoot.locator('h1, h2, h3, [role="heading"]').first().waitFor({ timeout: 5000 }),
  ]).catch(() => {});

}

async function openTabWithRoot(page, tabName, tabId) {

  const tab = await revealTab(page, tabName);
  const root = page.locator(`#app-tab-root-${tabId}`);

  if (!(await root.isVisible().catch(() => false))) {
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
  }

  await root.waitFor({ state: 'visible' });

  return root;

}

export async function openAccountsTab(page) {

  await openTabWithRoot(page, 'Tài khoản', 'accounts');
  // Nút submit của form "Tạo tài khoản mới" mang nhãn i18n `common.create` = "Tạo".
  await page.getByRole('button', { name: 'Tạo', exact: true }).waitFor();

}

/** Đóng hộp thoại thông báo của app (useAppDialog → alertdialog, nút "OK"). */
export async function dismissAppAlert(page, message) {
  const dialog = page.getByRole('alertdialog');
  if (message) {
    await expect(dialog).toContainText(message);
  }
  await dialog.getByRole('button', { name: 'OK', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
}

export async function openTeamsTab(page) {

  await openTabWithRoot(page, 'Quản lý Tổ đội', 'teams');
  await page.getByRole('button', { name: 'Lưu thay đổi' }).waitFor();

}

export async function openHQTab(page) {

  // Đại lý HQ nằm trong tab gộp "Gán MST & HQ" (MstHqContainer), mục con "Đại Lý HQ".
  const root = await openTabWithRoot(page, 'Gán MST & HQ', 'mst-hq');
  const saveButton = page.getByRole('button', { name: 'Lưu cấu hình' });
  if (!(await saveButton.isVisible().catch(() => false))) {
    await root.getByRole('button', { name: 'Đại Lý HQ', exact: true }).click();
  }
  await saveButton.waitFor();

}

export async function openReportsTab(page) {

  await openTabWithRoot(page, 'Báo cáo KPI', 'reports');
  await page.getByRole('region', { name: 'Điều khiển báo cáo KPI' }).waitFor();

}



export async function createSampleWorkbook(testInfo, rows = []) {

  const workbook = XLSX.utils.book_new();

  const defaultRows = rows.length

    ? rows

    : [

        {

          'Số tờ khai': 'TK-PLAY-001',

          'Ngày': '15/08/2025',

          MST: '0101234567',

          'Công ty': 'Công ty Playwright',

          'Loại hình': 'A11',

          'Mục hàng': 5,

        },

      ];

  const worksheet = XLSX.utils.json_to_sheet(defaultRows);

  XLSX.utils.book_append_sheet(workbook, worksheet, 'ToKhai');

  const arrayBuffer = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });

  const filePath = path.join(testInfo.outputPath(), `import-${Date.now()}.xlsx`);

  await fs.writeFile(filePath, Buffer.from(arrayBuffer));

  return { filePath, binary: Array.from(new Uint8Array(arrayBuffer)) };

}



export async function installWorkbookMock(page, binary) {

  const payload = Array.isArray(binary) ? binary : Array.from(binary ?? []);

  await page.evaluate((data) => {

    const bytes = new Uint8Array(data || []);

    window.__playwrightWorkbook = bytes;

    class MockFileReader {

      constructor() {

        this.onload = null;

        this.result = null;

      }



      readAsArrayBuffer() {

        const clone = bytes.slice();

        this.result = clone.buffer;

        if (typeof this.onload === 'function') {

          this.onload({ target: this });

        }

      }

    }

    window.FileReader = MockFileReader;

  }, payload);

}

/**
 * Nhập file Excel qua wizard giao diện mới (tab "Nhập dữ liệu") rồi mở lại danh sách.
 * Cần server thật (file-preview/file-commit); không chạy được trong môi trường không có server.
 */
export async function importWorkbookViaWizard(page, filePath) {
  await page.getByRole('tab', { name: 'Nhập dữ liệu', exact: true }).click();
  await page.setInputFiles('#import-file-input', filePath);
  await page.getByRole('button', { name: 'Kiểm tra dữ liệu' }).click();
  await page.getByRole('heading', { name: 'Kết quả kiểm tra' }).waitFor();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await page.getByRole('button', { name: 'Bắt đầu nhập' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Nhập dữ liệu' }).click();
  await page.getByRole('heading', { name: 'Nhập dữ liệu hoàn tất' }).waitFor();
  await page.getByRole('button', { name: 'Xem trong danh sách' }).click();
}