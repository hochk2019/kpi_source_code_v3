import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import {

  previewDeclRows,

  getDeclRows,

  saveMSTRow,

  getMSTFor,

  getMSTHistoryEntries,

  saveKpiAdjustmentSettings,

  getKpiAdjustmentSettings,

  saveKpiAdjustment,

  getKpiAdjustments,

} from '@/lib/store.js';

import { saveRules, DEFAULT_RULES } from '@/lib/rules.js';

import { computeLicenseSnapshot, normalizeLicenseCode } from '../shared/licenseSummary.js';

import { createAccount, updateAccount, reloadAccounts, getAuth, listAccounts } from '@/auth/localAuth.js';

import { clearStorageCache, getItem as getSharedItem } from '@/lib/storageClient.js';

import { seedDeclRows, mergeDeclRowsViaPreview } from './helpers/seedDeclRows.js';
import { installMockApi } from './helpers/mockApi.js';
import { createKpiAdjustmentsFakeServer } from './helpers/kpiAdjustmentsFakeServer.js';
import { createKpiRulesFakeServer } from './helpers/kpiRulesFakeServer.js';
import { createMstAssignmentsFakeServer } from './helpers/mstAssignmentsFakeServer.js';



const SAMPLE_DECLS = [

  {

    so_tk: '1020304050',

    so_tk_suffix: '01',

    branch: 'HQ01',

    mst: '0312345678',

    company: 'Công ty Tiếp Vận A',

    nhan_vien: 'Nguyễn Văn A',

    team: 'Team A',

    trang_thai: 'moi',

    ngay_dang_ky: '2024-11-02',

    licenses: 2,

    licenseSourceCodes: ['ZB02', 'ZB03'],

  },

  {

    so_tk: '1122334455',

    so_tk_suffix: '01',

    branch: 'HQ02',

    mst: '0300000001',

    company: 'Golden Logistics',

    nhan_vien: 'Trần Thị B',

    team: 'Team B',

    trang_thai: 'cho_duyet',

    ngay_dang_ky: '2024-11-05',

    licenseManualCount: 1,

    licenseSourceCodes: ['ZB03'],

  },

];



let fetchMock;



beforeEach(() => {

  clearStorageCache();

  // v4-save-paths 5.11: phiếu điểm KPI đi qua API /api/v4/kpi-adjustments (máy chủ giả), không còn PUT shared-sync.
  const adjustmentsServer = createKpiAdjustmentsFakeServer({ actor: { username: 'tester', adjustApprove: true } });
  // v4-save-paths 6.12: bộ quy tắc KPI đi qua API /api/v4/kpi-rules (máy chủ giả), không còn PUT shared-sync.
  const rulesServer = createKpiRulesFakeServer();
  const rulesHandler = ({ url, init }) => rulesServer.respond(url, init);
  // v4-save-paths 8.22: gán MST đi qua API /api/v4/mst-assignments (máy chủ giả), không còn PUT shared-sync.
  const mstServer = createMstAssignmentsFakeServer();
  const mstWrite = ({ url, init }) => {
    mstServer.setRows(JSON.parse(getSharedItem('mst_rows_v2') || '[]'));
    return mstServer.respond(url, init);
  };
  fetchMock = installMockApi({
    'POST /api/v4/kpi-adjustments': ({ url, init }) => adjustmentsServer.respond(url, init),
    'POST /api/v4/kpi-rules/sets': rulesHandler,
    'PUT /api/v4/kpi-rules/sets/:ruleId': rulesHandler,
    'POST /api/v4/mst-assignments/batch': mstWrite,
    'GET /api/v4/shared-sync/storage/mst_history_v1': ({ url, init }) => mstServer.respond(url, init),
  });

});



afterEach(() => {

  if (fetchMock?.mockRestore) {

    fetchMock.mockRestore();

  }

});



describe('Tự động hoá quy trình nghiệp vụ chính', () => {

  it('xem trước và import tờ khai rồi gán MST theo lịch sử', async () => {

    seedDeclRows([]);

    const preview = previewDeclRows(SAMPLE_DECLS, { actor: 'tester' });

    expect(preview.mode).toBe('merge');

    expect(preview.totalIncoming).toBe(SAMPLE_DECLS.length);



    const result = mergeDeclRowsViaPreview(SAMPLE_DECLS);

    expect(result.totalStored).toBe(SAMPLE_DECLS.length);

    expect(result.errors).toEqual([]);



    const stored = getDeclRows();

    expect(stored).toHaveLength(2);

    const mstRow = await saveMSTRow(

      {

        mst: '0312345678',

        company: 'Công ty Tiếp Vận A',

        person_import: 'Nguyễn Văn A',

        team: 'Team A',

        effective_from: '2024-10-01',

        status: 'active',

      },

      { actor: 'tester' }

    );

    expect(mstRow.ok).toBe(true);



    const effective = getMSTFor('0312345678', '2024-11-02');

    expect(effective?.person_import).toBe('Nguyễn Văn A');

    const history = getMSTHistoryEntries();

    expect(history.length).toBeGreaterThanOrEqual(1);

    expect(history[0].mst).toBe('0312345678');

  });



  it('đối chiếu giấy phép và tính điểm KPI bổ sung theo rule', async () => {

    const rule = await saveRules({

      ...DEFAULT_RULES,

      id: 'rule-auto-test',

      name: 'Rule automation test',

      license: {

        ...DEFAULT_RULES.license,

        exclude: { codes: ['ZZ00'] },

      },

    });

    expect(rule.id).toBe('rule-auto-test');



    const snapshot = computeLicenseSnapshot(

      {

        licenseSourceCodes: ['ZB02', 'ZZ00', 'zb03'],

        licenseExcludedCodes: 'ZZ00',

        __raw: { 'Số lượng GP': '3' },

      },

      rule

    );

    expect(snapshot.includedCodes).toEqual(['ZB02', 'ZB03']);

    expect(snapshot.excludedCodes).toContain('ZZ00');

    expect(snapshot.includedCount).toBe(2);



    await saveKpiAdjustmentSettings(

      {

        categories: {

          license_support: {

            licensePoints: { ZB02: 2.5 },

          },

        },

      },

      { actor: 'tester', permissions: { adjustApprove: true } }

    );

    const settings = getKpiAdjustmentSettings();

    expect(settings.categories.license_support.licensePoints.ZB02).toBe(2.5);



    const adjustment = await saveKpiAdjustment(

      {

        category: 'license_support',

        staffName: 'Nguyễn Văn A',

        teamName: 'Team A',

        month: '2024-11',

        quantity: 2,

        licenseCode: 'ZB02',

      },

      { actor: 'tester', permissions: { adjustApprove: true } }

    );

    expect(adjustment.totalPoints).toBeCloseTo(5.0, 5);

    expect(getKpiAdjustments()).toHaveLength(1);

    expect(normalizeLicenseCode('zb02')).toBe('ZB02');

  });



  it('tạo và cập nhật tài khoản để kiểm tra phân quyền', async () => {

    await reloadAccounts();

    const created = await createAccount(

      {

        username: 'tester',

        password: '12345678',

        role: 'manager',

        permissions: { adjustApprove: true },

      },

      { actor: 'admin' }

    );

    expect(created?.username).toBe('tester');



    const updated = await updateAccount(

      'tester',

      {

        role: 'admin',

        permissions: { manageAccounts: true },

      },

      { actor: 'admin' }

    );

    expect(updated?.role).toBe('admin');

    expect(updated?.permissions.accountManage).toBe(true);



    const accounts = listAccounts();

    expect(accounts.some((account) => account.username === 'tester')).toBe(true);

    expect(getAuth()?.username).not.toBe('tester');

  });

});

