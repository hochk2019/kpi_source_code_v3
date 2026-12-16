import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import request from 'supertest';

import { ADMIN_ROLE, DEFAULT_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildV4App } from '../../server-v4/src/index.ts';
import { authModule } from '../../server-v4/src/modules/auth/auth.module.ts';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME, SESSION_COOKIE_NAME } from '../../server-v4/src/modules/auth/authShared.ts';

// admin-area-upgrade A5 (design 4.4, 4.5): vòng đời tài khoản phía quản trị —
// mật khẩu tạm bắt đổi lần đầu, khóa/mở khóa/xóa/khôi phục, guard G1/G2/G3 và
// sự kiện hệ thống. Fake store triển khai đủ các thành viên tùy chọn design 4.2.
const TEMP_PASSWORD_PATTERN = /^Kpi-[a-km-zA-HJ-NP-Z2-9]{4}-[a-km-zA-HJ-NP-Z2-9]{4}$/;

describe('server-v4 auth accounts admin (design 4.4, 4.5)', () => {
  it('tạo tài khoản không mật khẩu → 201 kèm mật khẩu tạm đúng dạng; đăng nhập kế tiếp phải đổi mật khẩu', async () => {
    const { app, events } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    const response = await request(app)
      .post('/api/v4/auth/accounts')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ username: 'newbie', name: 'Nhân viên mới' });

    expect(response.status).toBe(201);
    expect(response.body.data.temporaryPassword).toMatch(TEMP_PASSWORD_PATTERN);
    const temporaryPassword = response.body.data.temporaryPassword;

    const login = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'newbie', password: temporaryPassword });
    expect(login.status).toBe(200);
    expect(login.body.data.user.mustChangePassword).toBe(true);

    const created = events.filter((entry) => entry.action === 'created');
    expect(created).toHaveLength(1);
    expect(created[0].area).toBe('account');
    expect(created[0].actor).toBe('admin');
    // Không sự kiện nào được chứa mật khẩu tạm hay token phiên.
    expect(JSON.stringify(events)).not.toContain(temporaryPassword);
  });

  it('tạo tài khoản có mật khẩu → không trả mật khẩu tạm nhưng lần đăng nhập đầu vẫn phải đổi mật khẩu', async () => {
    const { app } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    const response = await request(app)
      .post('/api/v4/auth/accounts')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ username: 'newbie', password: 'matkhau123', name: 'Nhân viên mới' });

    expect(response.status).toBe(201);
    expect(response.body.data.temporaryPassword).toBeUndefined();

    const login = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'newbie', password: 'matkhau123' });
    expect(login.status).toBe(200);
    expect(login.body.data.user.mustChangePassword).toBe(true);
  });

  it('đặt lại mật khẩu không truyền password → trả mật khẩu tạm, xóa mọi phiên của tài khoản', async () => {
    const { app, store, events } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    // staff đăng nhập sẵn một phiên.
    await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    expect(store.sessionsOf('staff')).toBe(1);

    const response = await request(app)
      .post('/api/v4/auth/accounts/staff/password')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({});

    expect(response.status).toBe(200);
    expect(response.body.data.temporaryPassword).toMatch(TEMP_PASSWORD_PATTERN);
    expect(store.sessionsOf('staff')).toBe(0);
    expect(store.snapshot('staff').mustChangePassword).toBe(true);

    const reset = events.filter((entry) => entry.action === 'password.reset');
    expect(reset).toHaveLength(1);
    expect(reset[0].area).toBe('account');
    expect(reset[0].actor).toBe('admin');
    expect(reset[0].subject).toBe('staff');
    expect(JSON.stringify(events)).not.toContain(response.body.data.temporaryPassword);
    expect(JSON.stringify(events)).not.toContain(store.snapshot('staff').passwordHash);
  });

  it('đặt lại mật khẩu cho tài khoản đang khóa tạm → đăng nhập được ngay, không phải chờ 5 phút', async () => {
    // tasks.md B6 (nghệm thu accept-admin-api): "wait is not needed (reset the lock
    // by POST …/password)". Khóa tạm chống dò mật khẩu; quản trị đặt lại mật khẩu
    // là tín hiệu mạnh hơn bộ đếm giờ — phiên làm việc thật của nhân viên bị khóa
    // là gọi quản trị và đăng nhập lại ngay.
    const { app, store } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    for (let i = 0; i < 10; i += 1) {
      await request(app)
        .post('/api/v4/auth/login')
        .send({ username: 'staff', password: 'sai-hoan-toan' });
    }
    const locked = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('login_locked');

    const reset = await request(app)
      .post('/api/v4/auth/accounts/staff/password')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({});
    expect(reset.status).toBe(200);
    const temporaryPassword = reset.body.data.temporaryPassword;

    const login = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: temporaryPassword });
    expect(login.status).toBe(200);
    expect(store.snapshot('staff').lockedUntil).toBeNull();
    expect(store.snapshot('staff').failedCount).toBe(0);
  });

  it('tự đổi mật khẩu → phiên kế tiếp có mustChangePassword false và sự kiện password.changed', async () => {
    const { app, events } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    // Tạo tài khoản bắt đổi mật khẩu, đăng nhập bằng mật khẩu tạm rồi tự đổi.
    const created = await request(app)
      .post('/api/v4/auth/accounts')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ username: 'newbie', name: 'Nhân viên mới' });
    const temporaryPassword = created.body.data.temporaryPassword;

    const login = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'newbie', password: temporaryPassword });
    expect(login.status).toBe(200);
    const token = cookieValue(login, SESSION_COOKIE_NAME);
    const csrf = cookieValue(login, CSRF_COOKIE_NAME);

    const change = await request(app)
      .post('/api/v4/auth/password/change')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`)
      .set(CSRF_HEADER_NAME, csrf)
      .send({ username: 'newbie', currentPassword: temporaryPassword, newPassword: 'matkhaumoi123' });
    expect(change.status).toBe(200);

    const newToken = cookieValue(change, SESSION_COOKIE_NAME);
    const sessionResponse = await request(app)
      .get('/api/v4/auth/session')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${newToken}`);
    expect(sessionResponse.status).toBe(200);
    expect(sessionResponse.body.data.user.mustChangePassword).toBe(false);

    const changed = events.filter((entry) => entry.action === 'password.changed');
    expect(changed).toHaveLength(1);
    expect(changed[0].area).toBe('auth');
    expect(changed[0].actor).toBe('newbie');
    expect(JSON.stringify(events)).not.toContain('matkhaumoi123');
    expect(JSON.stringify(events)).not.toContain(temporaryPassword);
  });

  // G2: moi tai khoan moi deu qua buoc tu doi mat khau; phien moi phai mang IP va trinh
  // duyet nhu phien dang nhap (design 4.3 dong 6, 7.1) de muc Truy cap hien dung may.
  it('tự đổi mật khẩu → phiên mới mang IP và trình duyệt của máy đang dùng', async () => {
    const { app, store } = buildAccountsApp();
    const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0';
    const login = await request(app)
      .post('/api/v4/auth/login')
      .set('User-Agent', UA)
      .set('X-Forwarded-For', '10.0.0.7')
      .send({ username: 'staff', password: 'staff123' });
    const token = cookieValue(login, SESSION_COOKIE_NAME);
    const csrf = cookieValue(login, CSRF_COOKIE_NAME);

    const change = await request(app)
      .post('/api/v4/auth/password/change')
      .set('User-Agent', UA)
      .set('X-Forwarded-For', '10.0.0.7')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`)
      .set(CSRF_HEADER_NAME, csrf)
      .send({ username: 'staff', currentPassword: 'staff123', newPassword: 'matkhaumoi123' });
    expect(change.status).toBe(200);

    const session = await store.readSession(cookieValue(change, SESSION_COOKIE_NAME));
    expect(session.ip).toBe('10.0.0.7');
    expect(session.userAgent).toBe(UA);
  });

  it('khóa tài khoản: xóa phiên, biến mất khỏi GET /accounts, đăng nhập báo đã khóa, sự kiện account/locked', async () => {
    const { app, events } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    const staffLoginBefore = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    const staffToken = cookieValue(staffLoginBefore, SESSION_COOKIE_NAME);

    const response = await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ status: 'locked' });

    expect(response.status).toBe(200);

    const list = await request(app)
      .get('/api/v4/auth/accounts')
      .set('Cookie', admin.cookie);
    expect(list.body.data.accounts.map((entry) => entry.username)).not.toContain('staff');

    // Phiên cũ bị xóa ngay khi khóa: cookie phiên của staff không còn dùng được.
    const sessionResponse = await request(app)
      .get('/api/v4/auth/session')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${staffToken}`);
    expect(sessionResponse.body.data.user).toBeNull();

    const staffLogin = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    expect(staffLogin.status).toBe(403);
    expect(staffLogin.body.error.message).toBe('Tài khoản đã bị khóa. Liên hệ quản trị viên.');

    const locked = events.filter((entry) => entry.action === 'locked');
    expect(locked).toHaveLength(1);
    expect(locked[0].area).toBe('account');
    expect(locked[0].actor).toBe('admin');
    expect(locked[0].subject).toBe('staff');
  });

  it('mở khóa: đăng nhập lại được, sự kiện account/unlocked', async () => {
    const { app, events } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ status: 'locked' });

    const unlock = await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ status: 'active' });
    expect(unlock.status).toBe(200);

    const login = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    expect(login.status).toBe(200);

    const unlocked = events.filter((entry) => entry.action === 'unlocked');
    expect(unlocked).toHaveLength(1);
    expect(unlocked[0].area).toBe('account');
    expect(unlocked[0].subject).toBe('staff');
  });

  it('G2: holder thứ hai tự khóa chính mình → 409 self_forbidden', async () => {
    const { app } = buildAccountsApp([
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE }),
      createAccount({ username: 'admin2', password: 'admin2123', role: ADMIN_ROLE }),
    ]);
    const login = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'admin2', password: 'admin2123' });
    const token = cookieValue(login, SESSION_COOKIE_NAME);
    const csrf = cookieValue(login, CSRF_COOKIE_NAME);

    const response = await request(app)
      .patch('/api/v4/auth/accounts/admin2')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`)
      .set(CSRF_HEADER_NAME, csrf)
      .send({ status: 'locked' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('self_forbidden');
    expect(response.body.error.message).toBe('Bạn không tự khóa hay xóa tài khoản của chính mình được.');
  });

  it('G1: khóa holder cuối cùng có quyền quản lý tài khoản → 409 last_admin', async () => {
    const { app } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    // admin là holder duy nhất: staff không có accountManage nên khóa admin
    // (bởi một holder khác không tồn tại trong fixture này) — dùng chính admin
    // gửi lệnh; G1 được kiểm tra trước G2 theo design 3.4.
    const response = await request(app)
      .patch('/api/v4/auth/accounts/admin')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ status: 'locked' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('last_admin');
    expect(response.body.error.message).toBe('Phải còn ít nhất một tài khoản đang dùng có quyền quản lý tài khoản.');
  });

  it('xóa tài khoản: đăng nhập 401 câu trơn, phiên cũ không khôi phục được, sự kiện account/deleted', async () => {
    const { app, events } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    const staffLogin = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    const staffToken = cookieValue(staffLogin, SESSION_COOKIE_NAME);

    const response = await request(app)
      .delete('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf);
    expect(response.status).toBe(200);

    const relogin = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    expect(relogin.status).toBe(401);
    expect(relogin.body.error.message).toBe('Sai tên đăng nhập hoặc mật khẩu.');

    const sessionResponse = await request(app)
      .get('/api/v4/auth/session')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${staffToken}`);
    expect(sessionResponse.body.data.user).toBeNull();

    const deleted = events.filter((entry) => entry.action === 'deleted');
    expect(deleted).toHaveLength(1);
    expect(deleted[0].area).toBe('account');
    expect(deleted[0].actor).toBe('admin');
    expect(deleted[0].subject).toBe('staff');
  });

  it('khôi phục tài khoản đã xóa: 200, đăng nhập lại được, sự kiện account/restored; khôi phục tài khoản không bị xóa → 404', async () => {
    const { app, events } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    // Khôi phục tài khoản đang active → 404.
    const earlyRestore = await request(app)
      .post('/api/v4/auth/accounts/staff/restore')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf);
    expect(earlyRestore.status).toBe(404);

    await request(app)
      .delete('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf);

    const restore = await request(app)
      .post('/api/v4/auth/accounts/staff/restore')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf);
    expect(restore.status).toBe(200);

    const login = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    expect(login.status).toBe(200);

    const restored = events.filter((entry) => entry.action === 'restored');
    expect(restored).toHaveLength(1);
    expect(restored[0].area).toBe('account');
    expect(restored[0].actor).toBe('admin');
    expect(restored[0].subject).toBe('staff');
  });

  it('PATCH role trên tài khoản đang locked → 200 và tài khoản vẫn locked', async () => {
    const { app } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ status: 'locked' });

    const response = await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ role: 'lead' });
    expect(response.status).toBe(200);
    expect(response.body.data.account.role).toBe('lead');

    // Vẫn locked: đăng nhập báo khóa, không phải 401 câu trơn.
    const login = await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    expect(login.status).toBe(403);
    expect(login.body.error.message).toBe('Tài khoản đã bị khóa. Liên hệ quản trị viên.');
  });

  it('PATCH và đặt lại mật khẩu trên tài khoản đã xóa → 404', async () => {
    const { app } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    await request(app)
      .delete('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf);

    const patch = await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ name: 'Không quan trọng' });
    expect(patch.status).toBe(404);

    const reset = await request(app)
      .post('/api/v4/auth/accounts/staff/password')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({});
    expect(reset.status).toBe(404);
  });

  it('đổi vai trò, sửa quyền, sửa hồ sơ: sự kiện role/permissions/profile đúng payload', async () => {
    const { app, events } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ role: 'manager' });
    const roleEvents = events.filter((entry) => entry.action === 'role');
    expect(roleEvents).toHaveLength(1);
    expect(roleEvents[0].area).toBe('account');
    expect(roleEvents[0].summary).toContain('staff');

    await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ permissions: { dataOverride: true, reportsExport: false } });
    const permissionEvents = events.filter((entry) => entry.action === 'permissions');
    expect(permissionEvents).toHaveLength(1);
    expect(permissionEvents[0].payload).toEqual({ added: ['dataOverride'], removed: ['reportsExport'] });

    await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ name: 'Tên mới' });
    const profileEvents = events.filter((entry) => entry.action === 'profile');
    expect(profileEvents).toHaveLength(1);
    expect(profileEvents[0].area).toBe('account');
    expect(profileEvents[0].subject).toBe('staff');
  });

  // G2: hai quan tri vien cung mo panel mot tai khoan, moi nguoi tick mot o — client gui
  // dung o vua doi; may chu ap len quyen HIEN TAI nen quyen nguoi kia vua cap khong mat.
  it('hai lần sửa quyền từng phần nối tiếp (hai quản trị viên) không ghi đè nhau', async () => {
    const { app, store } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    const first = await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ permissions: { importUpload: true } });
    expect(first.status).toBe(200);
    const second = await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ permissions: { mstEdit: true } });
    expect(second.status).toBe(200);

    const staff = (await store.listAccounts()).find((entry) => entry.username === 'staff');
    expect(staff.permissions.importUpload).toBe(true);
    expect(staff.permissions.mstEdit).toBe(true);
    expect(staff.permissions.adjustSubmit).toBe(true);
  });

  it('câu tóm tắt sự kiện đổi quyền dùng nhãn tiếng Việt, không dùng mã quyền', async () => {
    const { app, events } = buildAccountsApp();
    const admin = await loginAsAdmin(app);

    await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ permissions: { importUpload: true, reportsExport: false } });

    const event = events.find((entry) => entry.action === 'permissions');
    expect(event.summary).toBe('Đổi quyền của staff: thêm Tải file Excel tờ khai, bớt Xuất báo cáo');
    expect(event.payload).toEqual({ added: ['importUpload'], removed: ['reportsExport'] });
  });

  it('không sự kiện nào chứa mật khẩu, hash, token phiên hay mật khẩu tạm (design 6.1)', async () => {
    const { app, events, store } = buildAccountsApp();
    const admin = await loginAsAdmin(app);
    const adminToken = admin.token;

    // Chuỗi hành động sinh đủ loại sự kiện: login, tạo tài khoản, reset mật khẩu,
    // đổi mật khẩu, khóa, mở khóa, xóa, khôi phục.
    const created = await request(app)
      .post('/api/v4/auth/accounts')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ username: 'newbie', name: 'Nhân viên mới' });
    const tempPassword = created.body.data.temporaryPassword;

    await request(app)
      .post('/api/v4/auth/login')
      .send({ username: 'staff', password: 'staff123' });
    await request(app)
      .post('/api/v4/auth/accounts/staff/password')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({});
    await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ status: 'locked' });
    await request(app)
      .patch('/api/v4/auth/accounts/staff')
      .set('Cookie', admin.cookie)
      .set(CSRF_HEADER_NAME, admin.csrf)
      .send({ status: 'active' });

    expect(events.length).toBeGreaterThan(4);
    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain('staff123');
    expect(serialized).not.toContain('admin123');
    expect(serialized).not.toContain(tempPassword);
    expect(serialized).not.toContain(adminToken);
    expect(serialized).not.toContain(store.snapshot('staff').passwordHash);
    expect(serialized).not.toContain(store.snapshot('admin').passwordHash);
  });
});

function buildAccountsApp(initialAccounts) {
  const events = [];
  const store = createFullStore(
    initialAccounts ?? [
      createAccount({ username: 'admin', password: 'admin123', role: ADMIN_ROLE }),
      createAccount({ username: 'staff', password: 'staff123', role: DEFAULT_ROLE }),
    ],
  );
  const app = buildV4App({
    modules: [authModule],
    persistence: {
      mode: 'sqlite-dual-write',
      sourceKind: 'dual-write',
      authStore: store,
      dispose: async () => {},
    },
    systemEvents: {
      record: async (event) => {
        events.push(event);
      },
    },
  });
  return { app, store, events };
}

async function loginAsAdmin(app) {
  const login = await request(app)
    .post('/api/v4/auth/login')
    .send({ username: 'admin', password: 'admin123' });
  const token = cookieValue(login, SESSION_COOKIE_NAME);
  const csrf = cookieValue(login, CSRF_COOKIE_NAME);
  return {
    token,
    csrf,
    cookie: `${SESSION_COOKIE_NAME}=${token}; ${CSRF_COOKIE_NAME}=${csrf}`,
  };
}

function createFullStore(initialAccounts) {
  let accounts = initialAccounts.map((entry) => ({
    ...entry,
    status: entry.status ?? 'active',
    mustChangePassword: entry.mustChangePassword ?? false,
    lastLoginAt: null,
    lockedUntil: null,
    createdAt: null,
    failedCount: 0,
  }));
  const sessions = new Map();
  let sessionCounter = 0;

  return {
    async listAccounts() {
      return clone(accounts.filter((entry) => entry.status === 'active').map(stripAdminFields));
    },
    async saveAccounts(nextAccounts) {
      // Ngữ nghĩa upsert của PostgresAuthStore: cột quản trị (status, cờ đổi mật
      // khẩu…) của bản ghi cũ được giữ nguyên, chỉ trường hồ sơ bị ghi đè;
      // username chưa có thì chèn mới ở trạng thái active.
      // cng-gtdy.23: hợp đồng mới — KHÔNG còn đánh dấu xóa tài khoản vắng mặt;
      // xóa mềm chỉ qua setAccountStatus.
      const incoming = new Map(nextAccounts.map((entry) => [entry.username, entry]));
      const seen = new Set();
      accounts = accounts.map((entry) => {
        const next = incoming.get(entry.username);
        if (!next) {
          return entry;
        }
        seen.add(entry.username);
        const adminFields = {
          status: entry.status,
          mustChangePassword: entry.mustChangePassword,
          lastLoginAt: entry.lastLoginAt,
          lockedUntil: entry.lockedUntil,
          createdAt: entry.createdAt,
          failedCount: entry.failedCount,
        };
        return { ...stripAdminFields(next), ...adminFields, username: entry.username };
      });
      for (const [username, next] of incoming.entries()) {
        if (!seen.has(username) && !accounts.some((entry) => entry.username === username)) {
          accounts.push({
            ...stripAdminFields(next),
            status: 'active',
            mustChangePassword: false,
            lastLoginAt: null,
            lockedUntil: null,
            createdAt: null,
            failedCount: 0,
          });
        }
      }
    },
    async saveAccount(record) {
      // Ngữ nghĩa upsert một dòng của PostgresAuthStore.saveAccount.
      const index = accounts.findIndex((entry) => entry.username === record.username);
      if (index < 0) {
        accounts.push({
          ...stripAdminFields(record),
          status: 'active',
          mustChangePassword: false,
          lastLoginAt: null,
          lockedUntil: null,
          createdAt: null,
          failedCount: 0,
        });
        return;
      }
      const current = accounts[index];
      const adminFields = {
        status: current.status,
        mustChangePassword: current.mustChangePassword,
        lastLoginAt: current.lastLoginAt,
        lockedUntil: current.lockedUntil,
        createdAt: current.createdAt,
        failedCount: current.failedCount,
      };
      accounts[index] = { ...stripAdminFields(record), ...adminFields, username: current.username };
    },
    async readSession(token) {
      return clone(sessions.get(token) ?? null);
    },
    async createSession(username, meta = {}) {
      const session = {
        token: `session-${++sessionCounter}`,
        username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
        ip: meta.ip ?? null,
        userAgent: meta.userAgent ?? null,
      };
      sessions.set(session.token, session);
      return clone(session);
    },
    async deleteSession(token) {
      sessions.delete(token);
    },
    async deleteSessionsForUser(username) {
      for (const [token, session] of sessions.entries()) {
        if (session.username === username) {
          sessions.delete(token);
        }
      }
    },
    async listAllAccounts() {
      return clone(accounts);
    },
    async setAccountStatus(username, status) {
      const account = accounts.find((entry) => entry.username === username);
      if (account) {
        account.status = status;
      }
    },
    async setMustChangePassword(username, value) {
      const account = accounts.find((entry) => entry.username === username);
      if (account) {
        account.mustChangePassword = value === true;
      }
    },
    async recordLoginSuccess(username, at) {
      const account = accounts.find((entry) => entry.username === username);
      if (account) {
        account.lastLoginAt = at.toISOString();
        account.failedCount = 0;
        account.lockedUntil = null;
      }
    },
    async recordLoginFailure(username, at) {
      const account = accounts.find((entry) => entry.username === username);
      if (!account) {
        return { failedCount: 0, lockedUntil: null };
      }
      account.failedCount += 1;
      // Trung thực với PostgresAuthStore: lần sai thứ 10 khóa tạm 5 phút và
      // bộ đếm về 0.
      if (account.failedCount >= 10) {
        const count = account.failedCount;
        const until = new Date((at ?? new Date()).getTime() + 5 * 60 * 1000);
        account.lockedUntil = until.toISOString();
        account.failedCount = 0;
        return { failedCount: count, lockedUntil: until };
      }
      return { failedCount: account.failedCount, lockedUntil: null };
    },
    async clearLoginLock(username) {
      const account = accounts.find((entry) => entry.username === username);
      if (account) {
        account.failedCount = 0;
        account.lockedUntil = null;
      }
    },
    async listSessions() {
      return [...sessions.values()].map(clone);
    },
    async touchSessions() {},
    // tiện ích riêng của test
    snapshot(username) {
      return clone(accounts.find((entry) => entry.username === username) ?? null);
    },
    sessionsOf(username) {
      return [...sessions.values()].filter((entry) => entry.username === username).length;
    },
  };
}

function stripAdminFields(account) {
  const {
    status: _status,
    mustChangePassword: _mustChangePassword,
    lastLoginAt: _lastLoginAt,
    lockedUntil: _lockedUntil,
    createdAt: _createdAt,
    failedCount: _failedCount,
    ...base
  } = account;
  return base;
}

function createAccount({ username, password, role, name, status, mustChangePassword }) {
  return {
    username,
    passwordHash: bcrypt.hashSync(password, 10),
    role,
    name: name ?? username,
    permissions: getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: '2026-03-13T00:00:00.000Z',
    status,
    mustChangePassword,
  };
}

function cookieValue(response, name) {
  const cookie = response.headers['set-cookie']?.find((entry) => entry.startsWith(`${name}=`));
  return cookie ? cookie.split(';', 1)[0].slice(name.length + 1) : '';
}

function clone(value) {
  return value === null || value === undefined ? value : JSON.parse(JSON.stringify(value));
}
