import {

  ACCOUNT_PERMISSION_KEYS,

  ADMIN_ROLE,

  DEFAULT_ROLE,

  getPermissionTemplate as getRolePermissionTemplate,

  listRoleOptions,

  mergePermissions,

  normalizeRoleKey,

} from "../../packages/domain/src/accountRoles.js";
import {
  getNewPasswordMinLengthMessage,
  getPasswordMinLengthMessage,
  MIN_PASSWORD_LENGTH,
} from "../../packages/domain/src/passwordPolicy.js";



export const PERMISSION_KEYS = [...ACCOUNT_PERMISSION_KEYS];

export const ROLE_OPTIONS = listRoleOptions();

export { ADMIN_ROLE, DEFAULT_ROLE, TEAM_LEAD_ROLE, MANAGER_ROLE } from "../../packages/domain/src/accountRoles.js";
export {
  getNewPasswordMinLengthMessage,
  getPasswordMinLengthMessage,
  getPasswordMinLengthPlaceholder,
  MIN_PASSWORD_LENGTH,
} from "../../packages/domain/src/passwordPolicy.js";



export function normalizeRole(role) {

  return normalizeRoleKey(role);

}



let sessionCache = null;

let accountCache = [];



const LEGACY_SESSION_TOKEN_STORAGE_KEY = 'kpi_session_token';
const CSRF_COOKIE_NAME = 'kpi_csrf';
const CSRF_HEADER_NAME = 'X-CSRF-Token';
const UNSAFE_HTTP_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);



function clearLegacySessionToken() {

  if (typeof window === 'undefined') {

    return;

  }

  try {

    window.localStorage?.removeItem(LEGACY_SESSION_TOKEN_STORAGE_KEY);

  } catch {

    // ignore storage errors

  }

}



export function getSessionToken() {

  clearLegacySessionToken();

  return null;

}



function normalizePermissions(perms, role) {

  const roleKey = normalizeRoleKey(role);

  return mergePermissions(roleKey, perms);

}



function normalizeUserRecord(record) {

  const username = String(record?.username || "").trim();

  if (!username) return null;

  const role = normalizeRoleKey(record?.role);

  const name = String(record?.name || username).trim();

  const permissions = normalizePermissions(record?.permissions, role);

  const memberId = typeof record?.memberId === "string" ? record.memberId.trim() : "";

  const memberName = typeof record?.memberName === "string" ? record.memberName.trim() : "";

  const teamId = typeof record?.teamId === "string" ? record.teamId.trim() : "";

  const teamName = typeof record?.teamName === "string" ? record.teamName.trim() : "";

  return {

    username,

    role,

    name,

    permissions,

    memberId: memberId || null,

    memberName: memberName || null,

    teamId: teamId || null,

    teamName: teamName || null,

  };

}



function setAccountCache(accounts) {

  const normalized = Array.isArray(accounts) ? accounts.map(normalizeUserRecord).filter(Boolean) : [];

  accountCache = normalized;

  return accountCache;

}



let apiBaseCache = null;

function normalizeApiBase(rawBase) {
  if (typeof rawBase !== "string") {
    return "";
  }

  const trimmed = rawBase.trim();
  if (!trimmed || trimmed === "/") {
    return "";
  }

  return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
}

function shouldPreferDevProxy(base) {
  if (!base) {
    return false;
  }

  if (!(base.startsWith("http://") || base.startsWith("https://"))) {
    return false;
  }

  const runtimeEnv = typeof import.meta === "undefined" ? undefined : import.meta.env;

  if (runtimeEnv?.MODE === "test") {
    return true;
  }

  if (typeof window === "undefined") {
    return false;
  }

  if (runtimeEnv?.DEV !== true) {
    return false;
  }

  try {
    const targetOrigin = new URL(base).origin;
    return targetOrigin !== window.location.origin;
  } catch {
    return false;
  }
}

function isIpLiteralHost(hostname) {
  if (!hostname) {
    return false;
  }

  if (hostname.includes(":")) {
    return true;
  }

  return /^\d+(\.\d+){3}$/.test(hostname);
}

// So sánh "site" theo nghĩa cookie SameSite: hai hostname là same-site khi
// trùng nhau hoặc chia sẻ registrable domain. Xấp xỉ eTLD+1 bằng 2 nhãn cuối —
// bảo thủ theo hướng không bao giờ làm hỏng topology đang chạy: các tên miền
// nhiều nhãn kiểu co.uk có thể bị coi là same-site dù thực tế khác site, khi
// đó hành vi giữ nguyên như trước (dùng baked base), không tệ hơn.
export function isCrossSiteHost(apiHostname, pageHostname) {
  const api = (apiHostname || "").toLowerCase();
  const page = (pageHostname || "").toLowerCase();

  if (!api || !page) {
    return true;
  }

  if (api === page) {
    return false;
  }

  if (isIpLiteralHost(api) || isIpLiteralHost(page)) {
    return true;
  }

  const apiLabels = api.split(".");
  const pageLabels = page.split(".");

  if (apiLabels.length < 2 || pageLabels.length < 2) {
    return true;
  }

  return apiLabels.slice(-2).join(".") !== pageLabels.slice(-2).join(".");
}

// Vé cng-khhb: server set cookie session với SameSite=Lax, nên một baked API
// base cross-site so với origin của trang không bao giờ gửi/nhận được cookie —
// mọi endpoint xác thực trả 401 dù đăng nhập thành công. Trong tình huống đó
// client phải ưu tiên đi same-origin (qua proxy của chính server phục vụ
// trang). Topology cross-site không thể nào hoạt động đúng với SameSite=Lax,
// nên fallback này không thể làm hỏng một cấu hình vốn đã hỏng.
export function shouldPreferSameOriginApi(base, pageOrigin) {
  if (!base || !pageOrigin) {
    return false;
  }

  let apiUrl;
  let pageUrl;

  try {
    apiUrl = new URL(base);
    pageUrl = new URL(pageOrigin);
  } catch {
    return false;
  }

  if (apiUrl.origin === pageUrl.origin) {
    return false;
  }

  return isCrossSiteHost(apiUrl.hostname, pageUrl.hostname);
}




// Mot base baked tro ve loopback (localhost/127.x) chi co nghia khi nguoi dung ngoi
// tren chinh may server: voi trinh duyet, localhost la MAY CUA NGUOI DUNG, khong phai
// server. Neu trang duoc mo tu mot dia chi khac (IP LAN, ten may noi bo), base loopback
// baked chac chan la loi cau hinh build — client phai quay ve same-origin (proxy cua
// server phuc vu trang) thay vi goi vao may nguoi dung.
function isLoopbackHost(hostname) {
  return hostname === 'localhost' || hostname === '[::1]' || hostname === '::1' || hostname.startsWith('127.');
}

export function shouldIgnoreLoopbackBase(base, pageOrigin) {
  if (!base || !pageOrigin) {
    return false;
  }

  let apiUrl;
  let pageUrl;

  try {
    apiUrl = new URL(base);
    pageUrl = new URL(pageOrigin);
  } catch {
    return false;
  }

  return isLoopbackHost(apiUrl.hostname) && !isLoopbackHost(pageUrl.hostname);
}

function resolveApiBase() {

  if (apiBaseCache !== null) {

    return apiBaseCache;

  }

  let base = "";

  if (typeof import.meta !== "undefined") {

    base = import.meta.env?.VITE_API_BASE ?? "";

  }

  const normalizedBase = normalizeApiBase(base);
  const pageOrigin = typeof window !== "undefined" ? window.location?.origin : undefined;
  apiBaseCache = shouldPreferDevProxy(normalizedBase)
    || shouldPreferSameOriginApi(normalizedBase, pageOrigin)
    || shouldIgnoreLoopbackBase(normalizedBase, pageOrigin)
    ? ""
    : normalizedBase;

  return apiBaseCache;

}



export function buildUrl(path) {

  const base = resolveApiBase();

  if (!path) return base || "";

  if (path.startsWith("http://") || path.startsWith("https://")) {

    return path;

  }

  const normalized = path.startsWith("/") ? path : `/${path}`;

  if (!base) {
    const origin = typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "http://localhost";
    return `${origin}${normalized}`;
  }

  return `${base}${normalized}`;

}



export function createAuthHeaders(baseHeaders) {

  clearLegacySessionToken();

  const headers =

    baseHeaders instanceof Headers ? new Headers(baseHeaders) : new Headers(baseHeaders || undefined);

  return headers;

}

function readCookie(name) {

  if (typeof document === 'undefined') {

    return '';

  }

  const entries = `${document.cookie || ''}`.split(';');
  for (const entry of entries) {
    const trimmed = entry.trim();
    if (!trimmed.startsWith(`${name}=`)) {
      continue;
    }
    return decodeURIComponent(trimmed.slice(name.length + 1));
  }

  return '';

}

function shouldAttachCsrfHeader(method) {

  return UNSAFE_HTTP_METHODS.has(`${method || 'GET'}`.trim().toUpperCase());

}



// admin-area-upgrade D4 (design 7.6, 4.6): shell state muc ung dung — 403 machine_blocked
// thay toan bo shell bang MachineBlockedScreen; 403 view_as_read_only hien toast cau may chu
// va tai lai phien mot lan (phien xem-thu co the da het phia may chu). App.tsx nghe qua
// subscribeShellState; sessionVersion tang moi lan phien duoc tai lai tu co che nay.
let shellState = { machineBlocked: null, sessionVersion: 0 };
const shellStateListeners = new Set();

export function getShellState() {

  return shellState;

}

export function subscribeShellState(listener) {

  shellStateListeners.add(listener);

  return () => shellStateListeners.delete(listener);

}

function emitShellState(patch) {

  shellState = { ...shellState, ...patch };

  for (const listener of shellStateListeners) {

    listener(shellState);

  }

}

// chong vong lap vo han: tai lai phien cua admin that tu dong tai danh sach tai khoan,
// ma request do cung bi 403 view_as_read_only (dang xem thu chi doc duoc) — neu khong co
// canh gioi nay thi moi 403 lai sinh mot lan tai phien moi, lap vo han ca o production.
let viewAsSessionReloadInFlight = false;

function inspectShellBlocking(response) {

  if (!response || response.status !== 403) return;

  // Kenh phu: khong bao gio duoc lam hong response chinh. Mot so noi goi (test mock,
  // client tuy bien) co the tra response khong co clone() hoac clone() throw — bo qua
  // inspection thay vi de loi lan vao chuoi fetchWithAuth (regression sharedStorageWrite).
  let cloned = null;

  try {

    cloned = typeof response.clone === "function" ? response.clone() : null;

  } catch {

    cloned = null;

  }

  if (!cloned) return;

  cloned
    .json()
    .then((payload) => {
      const code = payload?.error?.code;
      const message = typeof payload?.error?.message === 'string' ? payload.error.message : '';
      if (code === 'machine_blocked') {
        emitShellState({ machineBlocked: { message } });
      } else if (code === 'view_as_read_only' && !viewAsSessionReloadInFlight) {
        viewAsSessionReloadInFlight = true;
        import('../shared/toast.js').then(({ toast }) => {
          toast.error(message || 'Đang xem thử với quyền của tài khoản khác nên không lưu được.', { prefix: false });
        }).catch(() => {});
        loadSession()
          .then(() => emitShellState({ sessionVersion: shellState.sessionVersion + 1 }))
          .catch(() => {})
          .finally(() => {
            viewAsSessionReloadInFlight = false;
          });
      }
    })
    .catch(() => {});

}

export function fetchWithAuth(path, init = {}) {

  if (typeof fetch !== 'function') {

    throw new Error('fetch khA\'ng kh??? d???ng');

  }

  const finalInit = { ...init };

  finalInit.headers = createAuthHeaders(init.headers);
  if (shouldAttachCsrfHeader(finalInit.method) && !finalInit.headers.has(CSRF_HEADER_NAME)) {
    const csrfToken = readCookie(CSRF_COOKIE_NAME);
    if (csrfToken) {
      finalInit.headers.set(CSRF_HEADER_NAME, csrfToken);
    }
  }

  if (finalInit.credentials === undefined) {

    finalInit.credentials = 'include';

  }

  const target = buildUrl(path);

  return fetch(target, finalInit).then((response) => {

    inspectShellBlocking(response);

    return response;

  });

}



async function requestJson(path, { method = "GET", body } = {}) {

  const headers = new Headers();

  const init = { method, headers };

  if (body !== undefined) {

    headers.set("Content-Type", "application/json");

    init.body = JSON.stringify(body);

  }

  const response = await fetchWithAuth(path, init);

  let payload = null;

  try {

    payload = await response.json();

  } catch {

    payload = null;

  }

  if (!response.ok) {

    const message = payload?.error || payload?.message || `HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    throw error;

  }

  return payload;

}

function readResponseData(payload) {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const data = payload.data;
  return data && typeof data === "object" ? data : null;
}

function readAuthUser(payload) {
  const data = readResponseData(payload);
  return data?.user ?? payload?.user ?? data?.account ?? payload?.account ?? null;
}

function readAuthAccount(payload) {
  const data = readResponseData(payload);
  return data?.account ?? payload?.account ?? null;
}

function readAuthAccounts(payload) {
  const data = readResponseData(payload);
  const accounts = data?.accounts ?? payload?.accounts ?? [];
  return Array.isArray(accounts) ? accounts : [];
}

function sanitizeUserForSession(user) {

  if (!user) return null;

  const role = normalizeRoleKey(user.role);

  const memberId = typeof user.memberId === "string" ? user.memberId.trim() : "";

  const memberName = typeof user.memberName === "string" ? user.memberName.trim() : "";

  const teamId = typeof user.teamId === "string" ? user.teamId.trim() : "";

  const teamName = typeof user.teamName === "string" ? user.teamName.trim() : "";

  return {

    username: user.username,

    role,

    name: user.name || user.username,

    permissions: normalizePermissions(user.permissions, role),

    memberId: memberId || null,

    memberName: memberName || null,

    teamId: teamId || null,

    teamName: teamName || null,

    // admin-area-upgrade D4 (design 4.4): giu co bat buoc doi mat khau trong phien client.

    mustChangePassword: user.mustChangePassword === true,

  };

}



function setSessionFromUser(user) {

  clearLegacySessionToken();

  if (!user) {

    sessionCache = null;

    return null;

  }

  const session = { ...sanitizeUserForSession(user), ts: Date.now() };

  sessionCache = session;

  return session;

}



function syncSessionForUser(user) {

  if (sessionCache && user && sessionCache.username === user.username) {

    return setSessionFromUser(user);

  }

  return null;

}

function authRoute(...segments) {
  const normalizedSegments = segments
    .map((segment) => String(segment || "").replace(/^\/+|\/+$/g, ""))
    .filter(Boolean);
  const suffix = normalizedSegments.length ? `/${normalizedSegments.join("/")}` : "";
  return `/api/v4/auth${suffix}`;
}

const AUTH_LOGIN_ROUTE = authRoute("login");
const AUTH_SESSION_ROUTE = authRoute("session");
const AUTH_LOGOUT_ROUTE = authRoute("logout");
const AUTH_ACCOUNTS_ROUTE = authRoute("accounts");

// cng-cx71: máy chủ chỉ cho quản trị có quyền quản lý tài khoản đọc danh sách — người khác gọi sẽ ăn 403.
function reloadAccountsIfAllowed(user) {
  if (user?.role !== "admin" || !user?.permissions?.accountManage) {
    return Promise.resolve();
  }
  return reloadAccounts().catch(() => {});
}

function toUserFacingLoginError(error) {
  const status = Number(error?.status);
  const rawMessage = String(error?.message || "").trim();
  const normalized = rawMessage.toLowerCase();

  if (!rawMessage) {
    return "Không đăng nhập được. Vui lòng thử lại.";
  }

  if (
    normalized.includes("sai tài khoản") ||
    normalized.includes("sai mat khau") ||
    normalized.includes("invalid credential") ||
    status === 401
  ) {
    return "Sai tài khoản hoặc mật khẩu";
  }

  if (status === 404 || normalized.includes("http 404")) {
    return "Không tìm thấy API đăng nhập. Vui lòng kiểm tra API base/proxy.";
  }

  if (
    normalized.includes("failed to fetch") ||
    normalized.includes("networkerror") ||
    normalized.includes("load failed") ||
    normalized.includes("cors") ||
    normalized.includes("err_network")
  ) {
    return "Không kết nối được máy chủ đăng nhập. Vui lòng kiểm tra proxy/CORS.";
  }

  if (status === 429 || normalized.includes("too many request")) {
    return "Bạn thử đăng nhập quá nhiều lần. Vui lòng đợi một lúc rồi thử lại.";
  }

  return rawMessage;
}



function loadUsers() {

  return accountCache.slice();

}



export function getViewerAuth() {

  const permissions = getRolePermissionTemplate(DEFAULT_ROLE);

  permissions.adjustSubmit = false;
  permissions.adjustApprove = false;
  permissions.adjustOverridePoints = false;
  permissions.reportsExport = false;

  return {

    username: "guest",

    role: "viewer",

    name: "Khách",

    permissions,

    memberId: null,

    memberName: null,

    teamId: null,

    teamName: null,

  };

}



export async function login(usernameInput, passwordInput) {

  const username = String(usernameInput || "").trim();

  const password = String(passwordInput || "");

  if (!username || !password) {

    return { ok: false, error: "Sai tài khoản hoặc mật khẩu" };

  }

  try {

    const payload = await requestJson(AUTH_LOGIN_ROUTE, {

      method: "POST",

      body: { username, password },

    });

    const session = setSessionFromUser(readAuthUser(payload));

    await reloadAccountsIfAllowed(session);

    return { ok: true, user: session };

  } catch (err) {

    return { ok: false, error: toUserFacingLoginError(err) };

  }

}



export async function loadSession() {

  try {

    const payload = await requestJson(AUTH_SESSION_ROUTE);

    const sessionUser = readAuthUser(payload);
    const session = setSessionFromUser(sessionUser);

    // admin-area-upgrade D4 (design 4.6): viewAs/viewAsBy nam ngoai `user` trong response —
    // gan vao phien de shell hien banner xem thu. viewAs la tai khoan DANG DUOC XEM.
    if (session) {

      const data = readResponseData(payload) ?? payload ?? {};

      session.viewAs = data?.viewAs && typeof data.viewAs === 'object' ? data.viewAs : null;

      session.viewAsBy = typeof data?.viewAsBy === 'string' ? data.viewAsBy : null;

    }

    if (sessionUser) {

      await reloadAccountsIfAllowed(session);

    }

    return session;

  } catch (err) {

    setSessionFromUser(null);

    throw err;

  }

}



export async function logout() {

  try {

    await requestJson(AUTH_LOGOUT_ROUTE, { method: "POST" });

  } catch {

    // bỏ qua lỗi đăng xuất

  } finally {

    setSessionFromUser(null);

  }

}



export function getAuth() {

  return sessionCache;

}



export function listAccounts() {

  return loadUsers();

}



/**
 * @param {string} [role]
 */
export function getPermissionTemplate(role = DEFAULT_ROLE) {

  return getRolePermissionTemplate(role);

}



export async function reloadAccounts() {

  const payload = await requestJson(AUTH_ACCOUNTS_ROUTE);

  const accounts = setAccountCache(readAuthAccounts(payload));

  if (sessionCache) {

    const current = accounts.find((entry) => entry.username === sessionCache.username);

    if (current) {

      setSessionFromUser(current);

    }

  }

  return accounts;

}



export async function createAccount(payload) {

  const response = await requestJson(AUTH_ACCOUNTS_ROUTE, {

    method: "POST",

    body: { ...payload },

  });

  setAccountCache(readAuthAccounts(response));

  return readAuthAccount(response);

}



export async function updateAccount(usernameInput, patch) {

  const response = await requestJson(authRoute("accounts", encodeURIComponent(usernameInput)), {

    method: "PATCH",

    body: { ...patch },

  });

  const accounts = setAccountCache(readAuthAccounts(response));
  const updatedAccount = readAuthAccount(response);

  syncSessionForUser(updatedAccount);

  return updatedAccount ?? accounts.find((account) => account.username === usernameInput) ?? null;

}



export async function setAccountPassword(usernameInput, newPasswordInput) {

  const password = String(newPasswordInput || "").trim();

  if (password.length < MIN_PASSWORD_LENGTH) {

    throw new Error(getPasswordMinLengthMessage());

  }

  const response = await requestJson(
    authRoute("accounts", encodeURIComponent(usernameInput), "password"),
    {

      method: "POST",

      body: { password },

    },
  );

  setAccountCache(readAuthAccounts(response));

  if (sessionCache?.username === usernameInput) {

    setSessionFromUser(null);

  }

  return true;

}



export async function deleteAccount(usernameInput) {

  const response = await requestJson(authRoute("accounts", encodeURIComponent(usernameInput)), {

    method: "DELETE",

  });

  const accounts = setAccountCache(readAuthAccounts(response));

  const session = getAuth();

  if (session?.username === usernameInput) {

    setSessionFromUser(null);

  }

  return accounts;

}



export async function changeOwnPassword(usernameInput, currentPasswordInput, newPasswordInput) {

  const username = String(usernameInput || "").trim();

  const currentPassword = String(currentPasswordInput || "");

  const newPassword = String(newPasswordInput || "").trim();

  if (newPassword.length < MIN_PASSWORD_LENGTH) {

    throw new Error(getNewPasswordMinLengthMessage());

  }

  const response = await requestJson(authRoute("password", "change"), {

    method: "POST",

    body: { username, currentPassword, newPassword },

  });

  const session = setSessionFromUser(readAuthAccount(response) ?? readAuthUser(response));

  await reloadAccountsIfAllowed(session);

  return session;

}

