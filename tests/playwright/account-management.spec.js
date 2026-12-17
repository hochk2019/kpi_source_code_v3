import { test, expect } from './fixtures.js';
import { ACCOUNTS as copy, fillCopy } from '../../src/components/admin/adminCopy.js';
import { PERMISSION_DETAILS } from '../../src/components/admin/adminPermissions.js';
import { loginAsAdmin, openAdminTab } from './utils.js';
import { seedVisualAdmin } from './screenMocks.js';

async function openAccountsView(page) {
  await openAdminTab(page);
  await page.locator('#admin-tab-accounts').click();
  await expect(page.locator('[data-testid="admin-accounts-view"]')).toBeVisible();
}

async function openAccountPanel(page, { username, displayName }) {
  await expect(page.getByRole('cell', { name: username, exact: true })).toBeVisible();
  await page.getByRole('cell', { name: username, exact: true }).click();
  const panel = page.getByRole('dialog', { name: displayName });
  await expect(panel).toBeVisible();
  return panel;
}

test.describe('Quản trị — Tài khoản', () => {
  test.beforeEach(async ({ page, mockState }) => {
    seedVisualAdmin(mockState);
    await loginAsAdmin(page);
    await openAccountsView(page);
  });

  test('thêm tài khoản: dialog mật khẩu tạm và row mới trên bảng', async ({ page }) => {
    const username = 'playwright.new.acct';

    await page.getByRole('button', { name: copy.addAccount, exact: true }).click();
    const createDialog = page.getByRole('dialog', { name: copy.create.title });
    await expect(createDialog).toBeVisible();

    await createDialog.locator('#create-username').fill(username);
    await createDialog.locator('#create-member').selectOption({ index: 1 });
    await createDialog.getByRole('button', { name: copy.create.submit, exact: true }).click();

    const tempDialog = page.getByRole('dialog', { name: fillCopy(copy.temporaryPassword.title, { u: username }) });
    await expect(tempDialog).toBeVisible();
    await expect(tempDialog.getByLabel(copy.temporaryPassword.field)).toContainText('Tam!pw01');
    await tempDialog.getByRole('button', { name: copy.temporaryPassword.done, exact: true }).click();
    await expect(tempDialog).toBeHidden();

    await expect(page.getByRole('cell', { name: username, exact: true })).toBeVisible();
  });

  test('trùng tên đăng nhập: giữ dialog và hiện câu lỗi Fixed', async ({ page }) => {
    await page.getByRole('button', { name: copy.addAccount, exact: true }).click();
    const createDialog = page.getByRole('dialog', { name: copy.create.title });
    await createDialog.locator('#create-username').fill('huong.nt');
    await createDialog.getByRole('button', { name: copy.create.submit, exact: true }).click();

    await expect(createDialog.getByRole('alert')).toHaveText(copy.create.errorUsernameTaken);
    await expect(createDialog).toBeVisible();
  });

  test('xóa mềm và khôi phục qua chip Đã xóa', async ({ page }) => {
    const username = 'duc.hq';
    const displayName = 'Hoàng Quốc Đức';

    const panel = await openAccountPanel(page, { username, displayName });

    await panel.getByRole('button', { name: copy.panel.delete, exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: copy.deleteConfirm.confirm, exact: true }).click();

    await expect(panel).toBeHidden();
    await expect(page.getByRole('cell', { name: username, exact: true })).toBeHidden();

    await page.getByRole('button', { name: copy.strip.deleted }).click();
    await expect(page.getByRole('cell', { name: username, exact: true })).toBeVisible();

    const deletedPanel = await openAccountPanel(page, { username, displayName });
    await deletedPanel.getByRole('button', { name: copy.panel.restore, exact: true }).click();
    await expect(deletedPanel.getByText(copy.statusLabel.active)).toBeVisible();
    await page.getByRole('button', { name: copy.panel.closeAria, exact: true }).click();

    await page.locator('[data-testid="admin-accounts-strip"]').getByRole('button', { name: /Đang dùng/ }).click();
    await expect(page.getByRole('cell', { name: username, exact: true })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: username })).toContainText(displayName);
  });

  test('đặt lại mật khẩu: dialog mật khẩu tạm', async ({ page }) => {
    const username = 'mai.vt';
    const displayName = 'Vũ Thị Mai';

    const panel = await openAccountPanel(page, { username, displayName });
    await panel.getByRole('button', { name: copy.panel.resetPassword, exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: copy.resetConfirm.confirm, exact: true }).click();

    const tempDialog = page.getByRole('dialog', { name: fillCopy(copy.temporaryPassword.title, { u: username }) });
    await expect(tempDialog).toBeVisible();
    await expect(tempDialog.getByLabel(copy.temporaryPassword.field)).toContainText('Tam!pw01');
  });

  test('tick quyền: toast và đếm quyền trên heading', async ({ page }) => {
    const username = 'duc.hq';
    const displayName = 'Hoàng Quốc Đức';
    const permissionLabel = PERMISSION_DETAILS.adjustSubmit.label;

    const panel = await openAccountPanel(page, { username, displayName });
    const heading = panel.getByRole('heading', { name: /^Quyền \(/ });
    const beforeText = await heading.textContent();

    const checkbox = panel.getByRole('checkbox', { name: new RegExp(permissionLabel) });
    await expect(checkbox).not.toBeChecked();
    await checkbox.click();

    await expect(checkbox).toBeChecked();
    await expect(heading).not.toHaveText(beforeText);
    await expect(heading).toHaveText(/2\/17/);
  });
});