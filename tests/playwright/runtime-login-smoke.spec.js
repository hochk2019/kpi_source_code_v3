import { test, expect } from '@playwright/test';

const LOGIN_PATHNAMES = new Set(['/api/v4/auth/login']);

// Nhóm 3 của cng-boef: chỉ chạy khi trỏ tới API thật.
// `pnpm exec playwright test` mặc định mở bản preview (SPA), health trả HTML 200 — không đủ.
// Chạy riêng: playwright.runtime.config.mjs, hoặc đặt PLAYWRIGHT_BASE_URL tới server đang sống.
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

test.describe('runtime non-mock smoke', () => {
  test('health check and login request reach backend runtime', async ({ page, request }) => {
    await skipUnlessRealApi(request);

    const loginStatuses = [];
    page.on('response', (response) => {
      if (response.request().method() !== 'POST') {
        return;
      }
      const pathname = new URL(response.url()).pathname;
      if (LOGIN_PATHNAMES.has(pathname)) {
        loginStatuses.push(response.status());
      }
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.getByLabel('Tên đăng nhập').fill('runtime-smoke-invalid');
    await page.getByLabel('Mật khẩu').fill('runtime-smoke-invalid');

    await Promise.all([
      page.waitForResponse((response) => {
        if (response.request().method() !== 'POST') {
          return false;
        }
        const pathname = new URL(response.url()).pathname;
        return LOGIN_PATHNAMES.has(pathname);
      }),
      page.locator('form').getByRole('button', { name: /^Đăng nhập$/i }).click(),
    ]);
    await page.getByText(/Sai tên đăng nhập hoặc mật khẩu/i).waitFor({ timeout: 20000 });
    expect(loginStatuses.length).toBeGreaterThan(0);
    expect(loginStatuses.some((status) => status === 200 || status === 401 || status === 404)).toBe(true);

    await expect(
      page.getByText(/Không kết nối được máy chủ\./i),
    ).toHaveCount(0);
  });
});
