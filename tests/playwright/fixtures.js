import { test as base, expect } from '@playwright/test';

import { resetStorageClientForTests, updateCachedItem } from '../../src/lib/storageClient.js';

import {

  createDefaultAccountsState,

  createDefaultHandlers,

  jsonResponse,

  normalisePath,

  resolveHandler,

  safeParse,

} from '../helpers/mockApiState.js';

import { attachScreenMocks, ensureScreenFields } from './screenMocks.js';



function toHeadersObject(headersList) {

  const result = {};

  if (!headersList || typeof headersList[Symbol.iterator] !== 'function') {

    return result;

  }

  for (const entry of headersList) {

    if (!entry) continue;

    const name = typeof entry.name === 'string' ? entry.name : Array.isArray(entry) ? entry[0] : null;

    const value = typeof entry.value === 'string' ? entry.value : Array.isArray(entry) ? entry[1] : null;

    if (name && value !== null && value !== undefined) {

      result[name.toLowerCase()] = value;

    }

  }

  return result;

}

function buildCorsHeaders(requestHeaders) {

  const requestOrigin = String(requestHeaders?.origin || '').trim();
  const referer = String(requestHeaders?.referer || '').trim();
  const fallbackBaseUrl = String(process.env.PLAYWRIGHT_BASE_URL || '')
    .trim()
    || `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT || '4173'}`;
  let fallbackOrigin = 'http://127.0.0.1:4173';
  try {
    fallbackOrigin = new URL(fallbackBaseUrl).origin;
  } catch {
    // keep default fallback origin
  }

  let allowOrigin = requestOrigin;
  if (!allowOrigin && referer) {
    try {
      allowOrigin = new URL(referer).origin;
    } catch {
      allowOrigin = '';
    }
  }
  if (!allowOrigin) {
    allowOrigin = fallbackOrigin;
  }
  const allowHeaders =
    String(requestHeaders?.['access-control-request-headers'] || '').trim() ||
    'Content-Type, X-CSRF-Token';

  return {
    'access-control-allow-origin': allowOrigin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': allowHeaders,
    'access-control-allow-private-network': 'true',
    'access-control-expose-headers': 'Content-Type, Content-Disposition',
    vary: 'Origin',
  };

}



/** Số liệu kết quả job ECUS mock (spec kiểm tra đúng các số này trên màn Kết quả và Lịch sử nhập). */
export const ECUS_COMMIT_RESULT = Object.freeze({ fetched: 3, imported: 2, updated: 1, skipped: 0, reviewLocked: 0 });

export const ECUS_PREVIEW_HASH = 'mock-ecus-preview-hash';

function previewRow(so_tk, mst, cong_ty, action) {
  return {
    key: so_tk,
    so_tk,
    nhanh: '',
    date: '2025-08-01',
    mst,
    cong_ty,
    loai_hinh: 'A11',
    num_items: 1,
    status: action === 'insert' ? 'new' : 'existing',
    locked: action === 'locked',
    changedFields: action === 'update' ? ['cong_ty'] : [],
    action,
  };
}

function buildEcusPreview(from, to) {
  const rows = [
    previewRow('TK-PREVIEW-001', '0101234567', 'CÔNG TY PREVIEW', 'insert'),
    previewRow('TK-PREVIEW-002', '0101234567', 'CÔNG TY PREVIEW', 'insert'),
    previewRow('TK-PREVIEW-888', '0312345678', 'CÔNG TY ĐÃ CÓ', 'update'),
  ];
  return {
    source: 'ecus',
    summary: {
      received: rows.length,
      toInsert: 2,
      toUpdate: 1,
      unchanged: 0,
      reviewLocked: 0,
      invalid: 0,
      filteredByTaxCode: 0,
    },
    rows,
    rowsTruncated: false,
    limited: false,
    issues: [],
    issuesTruncated: false,
    fetched: rows.length,
    range: { from, to },
    previewHash: ECUS_PREVIEW_HASH,
  };
}

function buildEcusJob(id, body) {
  const now = new Date().toISOString();
  return {
    id,
    source: 'ecus',
    status: 'queued',
    actor: 'admin',
    reason: body?.reason || '',
    fileName: null,
    rowCount: null,
    from: body?.from || '',
    to: body?.to || '',
    includeTaxCodes: Array.isArray(body?.includeTaxCodes) ? body.includeTaxCodes : [],
    excludeTaxCodes: [],
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    finishedAt: null,
    step: 'connecting',
    result: null,
    error: null,
  };
}

const test = base.extend({

  apiEvents: async ({ browserName }, applyFixture) => {
    void browserName;

    const events = { preview: [], run: [], jobPolls: [], reportExports: [], requests: [] };

    await applyFixture(events);

  },

  mockState: async ({ browserName }, applyFixture) => {

    void browserName;

    await applyFixture(ensureScreenFields(createDefaultAccountsState()));

  },

  page: async ({ page, apiEvents, mockState }, applyFixture) => {

    resetStorageClientForTests();

    // Handler reporting chạy trong Node gọi getTeamRoster(); kho rỗng sẽ tự seed bằng setItem → fetch thật tới
    // http://localhost (ngoài mock, trả 405). Seed sẵn roster rỗng để dùng roster mặc định mà không gọi mạng.
    updateCachedItem('team_roster_v1', JSON.stringify({ version: 1, teams: [] }));

    const state = mockState;

    const handlerMap = new Map();

    const defaults = createDefaultHandlers(state);

    for (const [key, handler] of Object.entries(defaults)) {

      handlerMap.set(key, handler);

    }



    handlerMap.set('GET /api/bootstrap', () => jsonResponse({ ok: true, data: {} }));

    handlerMap.set('GET /api/v4/declarations/imports/ecus-status', () =>

      jsonResponse({

        ok: true,

        backend: { ok: true, state: 'online', checkedAt: new Date().toISOString(), detail: 'Mock API ready' },

        database: { ok: true, state: 'ready', checkedAt: new Date().toISOString(), detail: 'SQL Server OK' },

        config: {

          enabled: true,

          schedule: '0 3 * * *',

          rangeDays: 2,

          preferMonthFirst: false,

          connection: { server: 'ECUS-SERVER', database: 'ECUS5VNACCS', user: 'sa', hasPassword: true },

          lastRun: new Date().toISOString(),

          lastStatus: 'success',

        },

      })

    );



    // file-preview: mọi dòng có so_tk là "thêm mới"; file-commit (mockApiState) ghi vào kho decl_rows_v1.
    handlerMap.set('POST /api/v4/declarations/imports/file-preview', ({ init }) => {

      const body = safeParse(init?.body, {});

      const incoming = Array.isArray(body?.rows) ? body.rows : [];

      const valid = incoming.filter((row) => String(row?.so_tk || '').trim());

      const rows = valid.map((row) => ({

        ...previewRow(String(row.so_tk), String(row.mst || ''), String(row.cong_ty || ''), 'insert'),

        date: String(row.date || ''),

        source_row_number: row.source_row_number,

      }));

      return jsonResponse({

        ok: true,

        preview: {

          source: 'file',

          summary: {

            received: incoming.length,

            toInsert: rows.length,

            toUpdate: 0,

            unchanged: 0,

            reviewLocked: 0,

            invalid: incoming.length - rows.length,

            filteredByTaxCode: 0,

          },

          rows,

          rowsTruncated: false,

          limited: false,

          issues: [],

          issuesTruncated: false,

          fetched: incoming.length,

          range: { from: '', to: '' },

          previewHash: 'mock-file-preview-hash',

        },

      });

    });

    // Shape đầy đủ như server-v4 (ecusSyncConfig.ts): form Kết nối ECUS đọc connection.options.*.
    handlerMap.set('GET /api/v4/declarations/imports/ecus-config', () =>

      jsonResponse({

        ok: true,

        config: {

          enabled: true,

          schedule: '0 3 * * *',

          schedulePreset: { mode: 'daily', value: 1, time: '03:00', cron: '0 3 * * *' },

          rangeDays: 2,

          preferMonthFirst: false,

          includeTaxCodes: [],

          excludeTaxCodes: [],

          connection: {

            server: 'ECUS-SERVER',

            database: 'ECUS5VNACCS',

            user: 'sa',

            password: '',

            port: 1433,

            requestTimeout: 60000,

            hasPassword: true,

            options: { encrypt: false, trustServerCertificate: true },

          },

        },

      })

    );

    handlerMap.set('POST /api/import/ecus/preview', ({ init, path }) => {

      const body = safeParse(init?.body, {});

      apiEvents.preview.push({ path, body });

      const from = body?.from || '2025-08-01';

      const to = body?.to || '2025-08-02';

      return jsonResponse({

        ok: true,

        preview: {

          rows: [

            {

              so_tk: 'TK-PREVIEW-001',

              date: '2025-08-01',

              mst: '0101234567',

              cong_ty: 'CÔNG TY PREVIEW',

              nhan_vien: '',

              status: 'new',

              co_line_count: 2,

            },

            {

              so_tk: 'TK-PREVIEW-888',

              date: '2025-08-01',

              mst: '0312345678',

              cong_ty: 'CÔNG TY ĐÃ CÓ',

              nhan_vien: 'Hạnh',

              status: 'existing',

              co_line_count: 0,

            },

          ],

          limited: false,

          fetched: 2,

          range: { from, to },

        },

      });

    });

    handlerMap.set('POST /api/v4/declarations/imports/ecus-preview', ({ init, path }) => {

      const body = safeParse(init?.body, {});

      apiEvents.preview.push({ path, body });

      const from = body?.from || '2025-08-01';

      const to = body?.to || '2025-08-02';

      return jsonResponse({ ok: true, preview: buildEcusPreview(from, to) });

    });



    handlerMap.set('POST /api/import/ecus/run', ({ init, path }) => {

      const body = safeParse(init?.body, {});

      apiEvents.run.push({ path, body });

      return jsonResponse({

        ok: true,

        result: { imported: 4, fetched: 4, skipped: 0, alerts: {} },

      });

    });

    // ECUS commit async: tạo job queued; GET ecus-jobs/:id trả running ở lần poll đầu rồi completed.
    const ecusJobs = new Map();

    handlerMap.set('POST /api/v4/declarations/imports/ecus-commit', ({ init, path }) => {

      const body = safeParse(init?.body, {});

      apiEvents.run.push({ path, body });

      const job = buildEcusJob(`job-ecus-${String(ecusJobs.size + 1).padStart(3, '0')}`, body);

      ecusJobs.set(job.id, { job, polls: 0 });

      return jsonResponse({ ok: true, job }, 202);

    });

    handlerMap.set('GET /api/v4/declarations/imports/ecus-jobs/:jobId', ({ path }) => {

      const jobId = decodeURIComponent(path.split('/').pop() || '');

      apiEvents.jobPolls.push(jobId);

      const entry = ecusJobs.get(jobId);

      if (!entry) {

        return jsonResponse({ ok: false, error: 'Không tìm thấy job', code: 'job_not_found' }, 404);

      }

      entry.polls += 1;

      const now = new Date().toISOString();

      entry.job =

        entry.polls === 1

          ? { ...entry.job, status: 'running', step: 'processing', startedAt: now, updatedAt: now }

          : {

              ...entry.job,

              status: 'completed',

              step: 'completed',

              finishedAt: now,

              updatedAt: now,

              result: { ...ECUS_COMMIT_RESULT, runAt: now, actor: entry.job.actor, reason: entry.job.reason, jobId },

            };

      return jsonResponse({ ok: true, job: entry.job });

    });

    handlerMap.set('GET /api/v4/declarations/imports/jobs', () =>

      jsonResponse({ ok: true, scope: 'all', jobs: [...ecusJobs.values()].map(({ job }) => job).reverse() })

    );



    handlerMap.set('POST /api/reports/export', ({ init }) => {

      const payload = safeParse(init?.body, {});

      apiEvents.reportExports.push(payload);

      const buffer = Buffer.from('mock-excel');

      return {

        ok: true,

        status: 200,

        body: buffer,

        headers: {

          'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',

          'content-disposition': "attachment; filename=bao-cao-kpi.xlsx",

        },

      };

    });
    handlerMap.set('POST /api/v4/reporting/exports', ({ init }) => {

      const payload = safeParse(init?.body, {});

      apiEvents.reportExports.push(payload);

      const buffer = Buffer.from('mock-excel');

      return {

        ok: true,

        status: 200,

        body: buffer,

        headers: {

          'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',

          'content-disposition': "attachment; filename=bao-cao-kpi.xlsx",

        },

      };

    });



    handlerMap.set('GET /api/import/co-discrepancy', () =>

      jsonResponse({ ok: true, state: { lastRun: null, total: 0, limited: false, entries: [] } })

    );

    handlerMap.set('GET /api/v4/declarations/imports/co-codes', () =>

      jsonResponse({ ok: true, config: { whitelist: [], blacklist: [] } })

    );

    handlerMap.set('PUT /api/v4/declarations/imports/co-codes', ({ init }) => {

      const body = safeParse(init?.body, {});

      return jsonResponse({ ok: true, config: body?.config || { whitelist: [], blacklist: [] } });

    });

    handlerMap.set('GET /api/v4/declarations/imports/co-discrepancy', () =>

      jsonResponse({
        ok: true,
        config: { enabled: false, cron: '', rangeDays: 3, threshold: 10, sampleLimit: 500 },
        state: { lastRun: null, total: 0, limited: false, entries: [] },
      })

    );



    handlerMap.set('GET /api/import/co-discrepancy/config', () =>

      jsonResponse({

        ok: true,

        config: { enabled: false, cron: '', rangeDays: 3, threshold: 10, sampleLimit: 500 },

      })

    );



    handlerMap.set('POST /api/import/co-discrepancy/config', ({ init }) => {

      const body = safeParse(init?.body, {});

      return jsonResponse({ ok: true, config: body?.config || {} });

    });

    handlerMap.set('PUT /api/v4/declarations/imports/co-discrepancy/config', ({ init }) => {

      const body = safeParse(init?.body, {});

      return jsonResponse({ ok: true, config: body?.config || {} });

    });

    handlerMap.set('POST /api/v4/declarations/imports/co-discrepancy/run', ({ init }) => {

      const body = safeParse(init?.body, {});

      return jsonResponse({

        ok: true,

        result: {

          config: { enabled: false, cron: '', rangeDays: 3, threshold: 10, sampleLimit: 500 },

          state: {

            lastRunAt: null,

            range: body?.range || null,

            mismatchCount: 0,

            totalChecked: 0,

            status: 'ok',

            error: null,

            durationMs: 0,

            mismatches: [],

            triggered: false,

            limited: false,

            actor: null,

            reason: body?.reason || null,

          },

        },

      });

    });



    attachScreenMocks(handlerMap, state);

    await page.route('**/api/**', async (route, request) => {

      const method = request.method();

      const url = request.url();

      const path = normalisePath(url);

      const headersArray =

        typeof request.headersArray === 'function'

          ? request.headersArray()

          : Object.entries(request.headers());

      const requestHeaders = toHeadersObject(headersArray);
      const corsHeaders = buildCorsHeaders(requestHeaders);

      apiEvents.requests.push({ method, path });

      if (method === 'OPTIONS') {

        await route.fulfill({ status: 204, body: '', headers: corsHeaders });

        return;

      }

      const handler = resolveHandler(handlerMap, method, path);

      if (handler) {

        const init = {

          method,

          headers: requestHeaders,

          body: request.postData(),

        };

        const result = await handler({ method, url, init, path });

        if (!result) {

          await route.fulfill({ status: 204, body: '', headers: corsHeaders });

          return;

        }



        const headers = { ...corsHeaders, 'content-type': 'application/json', ...(result.headers || {}) };

        const status = result.status ?? (result.ok === false ? 500 : 200);

        if (result.body !== undefined) {

          await route.fulfill({ status, body: result.body, headers });

          return;

        }

        if (typeof result.json === 'function') {

          const payload = await result.json();

          await route.fulfill({ status, body: JSON.stringify(payload), headers });

          return;

        }

        await route.fulfill({ status, body: JSON.stringify(result), headers });

        return;

      }



      await route.fulfill({
        status: 200,
        body: JSON.stringify({ ok: true }),
        headers: { ...corsHeaders, 'content-type': 'application/json' },
      });

    });



    await applyFixture(page);

  },

});



export { test, expect };

