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

  // Copy moi tu E1: nut shell la "Dang nhap" (app.login), form co label chuan a11y.
  // Nut "Dang xuat" nam trong dropdown AccountMenu nen khong the dung lam dau hieu da login;
  // thay bang trigger account menu (chi hien khi co phien dang nhap).
  const loginButton = page.getByRole('button', { name: 'Đăng nhập', exact: true });
  const accountMenuTrigger = page.locator('.ds-account-menu__trigger');

  await Promise.race([
    loginButton.waitFor({ state: 'visible', timeout: 10000 }),
    accountMenuTrigger.waitFor({ state: 'visible', timeout: 10000 }),
  ]);

  if (await accountMenuTrigger.isVisible().catch(() => false)) {
    return;
  }

  await loginButton.click();
  // Mock API chấp nhận admin/admin123; spec runtime (server thật) truyền mật khẩu qua env, không ghi vào repo.
  await page.getByLabel('Tên đăng nhập').fill(process.env.PLAYWRIGHT_ADMIN_USERNAME || 'admin');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.PLAYWRIGHT_ADMIN_PASSWORD || 'admin123');

  const loginResponse = await Promise.all([
    page.waitForResponse((resp) => {
      if (resp.request().method() !== 'POST') {
        return false;
      }
      const pathname = new URL(resp.url()).pathname;
      return pathname === '/api/v4/auth/login';
    }),
    // Submit trong form login: nut shell cung ten "Dang nhap" van nam trong DOM nen phai scope vao form.
    page.locator('form').getByRole('button', { name: /^Đăng nhập$/i }).click(),
  ]).then(([response]) => response);

  if (loginResponse.status() >= 400) {
    const payload = await loginResponse.text().catch(() => '');
    throw new Error(`Đăng nhập quản trị thất bại (${loginResponse.status()}): ${payload}`);
  }

  const signedInWithoutReload = await accountMenuTrigger
    .isVisible()
    .catch(() => false);

  if (!signedInWithoutReload) {
    await page.reload();
  }

  await accountMenuTrigger.waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).waitFor({ state: 'hidden', timeout: 20000 });

}

// Menu trái: rail (khổ rộng) hoặc ngăn kéo (khổ hẹp). Khoanh vùng để không bắt nhầm tab trong trang
// trùng tên (vd. view "Điểm cộng trừ" của Báo cáo KPI). Ngăn kéo vừa bấm tab còn trong DOM khi chạy
// hiệu ứng đóng (data-state="closed") — chỉ nhận ngăn kéo đang mở để không bắt tab sắp bị gỡ.
const SHELL_NAV = '.ds-app-shell__rail, .ds-app-shell__drawer[data-state="open"] .ds-app-shell__drawer-nav';

async function revealTab(page, tabName) {

  const nav = page.locator(SHELL_NAV);
  const visibleTab = nav.getByRole('tab', { name: tabName, exact: true });

  // Shell compact (< 1024px, ui-refresh-2026 1.2): menu trái nằm trong ngăn kéo (Dialog), chỉ render tab
  // khi bấm nút "Mở menu". Mở ngăn kéo trước nếu nút có mặt và tab chưa hiện.
  const menuButton = page.getByRole('button', { name: 'Mở menu', exact: true });
  // Ngăn kéo của lượt trước có thể còn đang chạy hiệu ứng đóng; lúc đó Radix vẫn gắn aria-hidden
  // lên phần còn lại của trang nên nút "Mở menu" không lộ ra theo role. Chờ gỡ hẳn rồi mới xét.
  await page.locator('.ds-app-shell__drawer[data-state="closed"]').waitFor({ state: 'detached' });
  if (!(await visibleTab.isVisible().catch(() => false)) && (await menuButton.isVisible().catch(() => false))) {
    await menuButton.click();
  }

  // Sidebar render sau khi đăng nhập: chờ tab có trong DOM (kể cả đang ẩn trong nhóm thu gọn ở shell compact)
  // trước khi quyết định có cần mở nhóm hay không, tránh race bỏ qua bước mở nhóm.
  await nav.getByRole('tab', { name: tabName, exact: true, includeHidden: true }).first().waitFor({ state: 'attached' });

  if (await visibleTab.isVisible().catch(() => false)) {
    return visibleTab;
  }

  const group = page
    .locator('.ds-app-shell__nav-group')
    .filter({ has: nav.getByRole('tab', { name: tabName, exact: true, includeHidden: true }) })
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
  const importRoot = page.locator('#app-tab-root-import');

  if (!(await importRoot.isVisible().catch(() => false))) {

    const importTab = await revealTab(page, 'Tờ khai');
    await importTab.scrollIntoViewIfNeeded();
    await importTab.click();

  }

  if (!(await importRoot.isVisible().catch(() => false))) {

    await page.getByRole('button', { name: 'Tìm tờ khai' }).first().click();

    const commandDialog = page.getByRole('dialog');
    const commandSearch = commandDialog.getByRole('searchbox', { name: 'Ô tìm kiếm tờ khai, doanh nghiệp, nhân viên' });

    await commandSearch.fill('Tờ khai');
    await commandDialog.getByRole('button', { name: /^Đi tới tab Tờ khai/i }).click();

  }

  await importRoot.waitFor({ state: 'visible' });
  await Promise.any([
    page.getByRole('button', { name: /Xem trước/i }).waitFor({ timeout: 5000 }),
    page.getByRole('button', { name: /Đồng bộ/i }).waitFor({ timeout: 5000 }),
    importRoot.locator('h1, h2, h3, [role="heading"]').first().waitFor({ timeout: 5000 }),
  ]).catch(() => {});

}

export async function openTabWithRoot(page, tabName, tabId) {

  const root = page.locator(`#app-tab-root-${tabId}`);

  if (!(await root.isVisible().catch(() => false))) {
    const tab = await revealTab(page, tabName);
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
  }

  await root.waitFor({ state: 'visible' });

  return root;

}

export async function openAdminTab(page) {

  await openTabWithRoot(page, 'Quản trị', 'admin');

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

  await openTabWithRoot(page, 'Tổ đội', 'teams');
  // team-roster (design 6.9): trang tai xong khi o tim nhân viên xuất hiện; nut 'Luu thay doi' cu khong con.
  await page.getByRole('searchbox', { name: 'Tìm nhân viên…' }).waitFor();

}

export async function openHQTab(page) {

  // Mở công cụ tên và liên kết HQ trong danh mục đối tác. Khách xem thẳng công cụ.
  const root = await openTabWithRoot(page, 'Gán MST và Đại lý', 'mst-hq');
  const catalog = page.locator('[data-testid="hq-agency-catalog-tab"]');
  if (!(await catalog.isVisible().catch(() => false))) {
    await root.getByRole('tab', { name: 'Đối tác dịch vụ', exact: true }).click();
    const tools = root.getByRole('button', { name: 'Công cụ', exact: true });
    await tools.or(catalog).first().waitFor();
    if (await tools.isVisible()) {
      if (await tools.getAttribute('aria-expanded') !== 'true') await tools.click();
      await root.getByRole('button', { name: 'Tên và liên kết HQ', exact: true }).click();
    }
  }
  await catalog.waitFor();

}

export async function openReportsTab(page) {

  await openTabWithRoot(page, 'Báo cáo KPI', 'reports');
  // ui-refresh 2.2 (2b24fa9) doi cum dieu khien tu region sang role=group co chu dich.
  await page.getByRole('group', { name: 'Điều khiển báo cáo KPI' }).waitFor();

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
