import express, { type Router } from 'express';

import { normalizeRoleKey, ROLE_LABELS } from '../../../../packages/domain/src/accountRoles.js';
import { allowPublicViewer, isPublicViewerRequest } from '../auth/publicViewer.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import type { AuthStore } from '../auth/authStore.js';
import { sendAdminError } from './adminHttp.js';

// ---------------------------------------------------------------------------
// admin-area-upgrade B5 (design 11.2 server part): GET /api/v4/admin/search?q=
// phuc vu o tim kiem Ctrl K. Mo cho moi tai khoan dang nhap, va cho khach khi
// cong tac xem-cong-khai bat (theo dung cach declarationPageRoutes cho khach doc).
// q trim 2-60 ky tu, ngoai khoang do tra groups rong va khong query gi.
// ---------------------------------------------------------------------------

type Queryable = { query: (text: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> };

export type SearchOptions = {
  pool?: Queryable;
  authStore?: AuthStore | null;
};

const MAX_PER_GROUP = 5;

const DECLARATION_SQL =
  'SELECT declaration_no, company_name, declared_at, staff_name_snapshot FROM declarations ' +
  'WHERE deleted_at IS NULL AND (declaration_no LIKE $1 OR declaration_no_raw LIKE $1) ' +
  'ORDER BY declared_at DESC LIMIT ' + MAX_PER_GROUP;

// design 11.2: ten cong ty tim "contains" — khong phan biet hoa thuong qua ILIKE
// (bang khong co cot da gap dau — xem migration 023 — nen theo design dung ILIKE).
const COMPANY_SQL =
  'SELECT tax_code, company_name FROM mst_assignments ' +
  'WHERE tax_code LIKE $1 OR company_name ILIKE $2 ' +
  'ORDER BY company_name ASC LIMIT ' + MAX_PER_GROUP;

const STAFF_SQL =
  'SELECT m.full_name, t.name AS team_name FROM team_members m ' +
  'LEFT JOIN teams t ON t.id = m.team_id ' +
  "WHERE m.snapshot_key = 'active' AND m.active = 1 AND m.full_name ILIKE $1 " +
  'ORDER BY m.full_name ASC LIMIT ' + MAX_PER_GROUP;

// design 11.2: nhom account chi cho holder accountManage; username hoac ten chua q.
const ACCOUNT_SQL =
  'SELECT username, display_name, role FROM auth_accounts ' +
  "WHERE status <> 'deleted' AND (username ILIKE $1 OR display_name ILIKE $1) " +
  'ORDER BY username ASC LIMIT ' + MAX_PER_GROUP;

// q la literal trong ngu nghia "contains/starts with" — escape ky tu wildcard cua LIKE.
function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function vietnamDayMonthYear(value: unknown): string {
  const date = value instanceof Date ? value : new Date(`${value ?? ''}`);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${vn.getUTCFullYear()}`;
}

function asText(value: unknown): string {
  return `${value ?? ''}`.trim();
}

async function searchDeclarations(pool: Queryable, q: string) {
  const startsWith = `${escapeLike(q)}%`;
  const result = await pool.query(DECLARATION_SQL, [startsWith]);
  return result.rows.slice(0, MAX_PER_GROUP).map((row) => {
    const no = asText(row.declaration_no);
    const company = asText(row.company_name);
    const day = vietnamDayMonthYear(row.declared_at);
    const staff = asText(row.staff_name_snapshot) || 'chưa gán nhân viên';
    return {
      title: no,
      subtitle: `${company}, ${day}, ${staff}`,
      href: `?tab=import&importTab=list&range=all&q=${encodeURIComponent(no)}`,
    };
  });
}

async function searchCompanies(pool: Queryable, q: string) {
  const startsWith = `${escapeLike(q)}%`;
  const contains = `%${escapeLike(q)}%`;
  const result = await pool.query(COMPANY_SQL, [startsWith, contains]);
  return result.rows.slice(0, MAX_PER_GROUP).map((row) => {
    const taxCode = asText(row.tax_code);
    return {
      title: asText(row.company_name),
      subtitle: `MST ${taxCode}`,
      href: `?tab=mst-hq&q=${encodeURIComponent(taxCode)}`,
    };
  });
}

// Key nhan vien cua trang bao cao = normalizeName phia client (src/lib/storeCoreHelpers.js):
// bo dau thanh qua NFD, viet thuong, giu nguyen đ. Dialog chi tiet nhan vien doc param staff
// theo key nay — truyen ten co dau thi param khong match va bi go khoi dia chi.
function staffReportKey(name: string): string {
  return (name ?? '')
    .toString()
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

async function searchStaff(pool: Queryable, q: string) {
  const contains = `%${escapeLike(q)}%`;
  const result = await pool.query(STAFF_SQL, [contains]);
  return result.rows.slice(0, MAX_PER_GROUP).map((row) => {
    const name = asText(row.full_name);
    return {
      title: name,
      subtitle: asText(row.team_name),
      href: `?tab=reports&view=staff&staff=${encodeURIComponent(staffReportKey(name))}`,
    };
  });
}

async function searchAccounts(pool: Queryable, q: string) {
  const contains = `%${escapeLike(q)}%`;
  const result = await pool.query(ACCOUNT_SQL, [contains]);
  return result.rows.slice(0, MAX_PER_GROUP).map((row) => {
    const username = asText(row.username);
    const role = asText(row.role);
    return {
      title: username,
      subtitle: ROLE_LABELS[normalizeRoleKey(role)] ?? role,
      href: `?tab=admin&view=accounts&account=${encodeURIComponent(username)}`,
    };
  });
}

export function buildAdminSearchRouter(options: SearchOptions): Router {
  const router = express.Router();

  router.get('/search', allowPublicViewer, async (req, res) => {
    try {
      const token = readSessionTokenFromRequest(req);
      const account = token ? await readSessionAccount(options.authStore, token) : null;
      if (!account && !isPublicViewerRequest(req)) {
        // design 11.2 khong ghim cau 401; theo dung mau declarationPageRoutes (cau rieng theo
        // tinh nang) — search mo cho moi tai khoan dang nhap, khong rieng quan tri.
        sendAdminError(res, 401, 'auth_required', 'Bạn cần đăng nhập để tìm kiếm.');
        return;
      }

      const q = `${Array.isArray(req.query.q) ? req.query.q[0] : req.query.q ?? ''}`.trim();
      if (q.length < 2 || q.length > 60) {
        res.json({ ok: true, groups: [] });
        return;
      }
      const pool = options.pool;
      if (!pool) {
        res.json({ ok: true, groups: [] });
        return;
      }

      const wantsDeclarations = /^\d{4,}$/.test(q);
      const holdsAccountManage = account?.permissions?.accountManage === true;

      const [declarations, companies, staff, accounts] = await Promise.all([
        wantsDeclarations ? searchDeclarations(pool, q) : Promise.resolve([]),
        searchCompanies(pool, q),
        searchStaff(pool, q),
        holdsAccountManage ? searchAccounts(pool, q) : Promise.resolve([]),
      ]);

      const groups = [
        { kind: 'declaration', items: declarations },
        { kind: 'company', items: companies },
        { kind: 'staff', items: staff },
        { kind: 'account', items: accounts },
      ].filter((group) => group.items.length > 0);

      res.json({ ok: true, groups });
    } catch (error) {
      console.error('admin search failed', error);
      sendAdminError(res, 500, 'internal_error', 'Failed to run the search.');
    }
  });

  return router;
}
