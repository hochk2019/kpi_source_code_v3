// Test cho slipViews.ts (spec kpi-adjustments-upgrade, task A4, design 4.1 va 4.2).
// Gia tri mong doi lay tu design, khong tinh lai bang code dang viet.

import { describe, expect, it } from 'vitest';

import { buildSlipInbox, buildSlipPage, lookupDeclarations } from '../../server-v4/src/modules/kpi-adjustments/slipViews.ts';
import { buildTeamTimeline } from '../../packages/domain/src/teamTimeline.js';
import { LEAD, MANAGER, READER, ROSTER, STAFF_HA, STAFF_NOLINK, TODAY } from './helpers/slipFixtures.js';

const TS = (day, hour = 9) => `2026-11-${String(day).padStart(2, '0')}T0${hour}:00:00.000Z`;

// Row da qua sanitizeAdjustment: du truong toi thieu cho mot phieu.
const row = (over = {}) => ({
  id: 'slip-1',
  category: 'cancel_staff',
  categoryLabel: 'Huỷ tờ khai (do lỗi nhân viên)',
  month: '2026-11',
  status: 'pending',
  staffName: 'Đặng Thu Hà',
  teamName: 'Team 1',
  quantity: 2,
  unitPoints: -0.5,
  extraQuantity: null,
  extraUnitPoints: null,
  totalPoints: -1,
  references: ['1067123990'],
  companyName: 'Công ty A',
  taxCode: '0101234567',
  note: 'sai sót',
  createdBy: 'tp.minh',
  createdAt: TS(1),
  updatedAt: TS(1),
  version: 1,
  history: [
    { ts: TS(1), actor: 'tp.minh', action: 'create', detail: 'Tạo phiếu' },
  ],
  ...over,
});

const SETTINGS_OFF = { categories: {}, autoApprove: { enabled: false, note: null, updatedAt: null, updatedBy: null }, updatedAt: null, updatedBy: null };
const SETTINGS_ON = { categories: {}, autoApprove: { enabled: true, note: null, updatedAt: '2026-11-20T00:00:00.000Z', updatedBy: 'tp.minh' }, updatedAt: null, updatedBy: null };

const page = (over = {}) => buildSlipPage({
  month: '2026-11', today: TODAY, rows: [], roster: ROSTER, settings: SETTINGS_OFF, actor: LEAD,
  ...over,
});

describe('buildSlipPage items va monthCounts', () => {
  it('items chi gom phieu cua thang, moi nhat theo updatedAt dung truoc', () => {
    const rows = [
      row({ id: 'cu', updatedAt: TS(2) }),
      row({ id: 'moi', updatedAt: TS(5) }),
      row({ id: 'thang-khac', month: '2026-10', updatedAt: TS(6) }),
    ];
    const result = page({ rows });
    expect(result.items.map((item) => item.id)).toEqual(['moi', 'cu']);
    expect(result.month).toBe('2026-11');
    expect(result.today).toBe(TODAY);
  });

  it('monthCounts dem phieu song tren moi thang', () => {
    const rows = [
      row({ id: 'a', month: '2026-10' }),
      row({ id: 'b', month: '2026-10' }),
      row({ id: 'c', month: '2026-11' }),
    ];
    expect(page({ rows }).monthCounts).toEqual({ '2026-10': 2, '2026-11': 1 });
  });

  it('item day du truong: loai da biet co optionKey, fullLabel, kind; lich su cu truoc', () => {
    const rows = [row({
      history: [
        { ts: TS(3), actor: 'tp.minh', action: 'update', detail: 'Sửa' },
        { ts: TS(1), actor: 'tp.minh', action: 'create', detail: 'Tạo phiếu' },
      ],
    })];
    const [item] = page({ rows }).items;
    expect(item).toMatchObject({
      optionKey: 'cancel_staff', kind: 'quantity', licenseCode: '',
      fullLabel: 'Huỷ tờ khai (do lỗi nhân viên)', grade: null,
    });
    expect(item.history.map((h) => h.action)).toEqual(['create', 'update']);
  });

  it('loai khong con trong danh muc: optionKey rong, fullLabel lay categoryLabel, kind quantity', () => {
    const rows = [row({ category: 'loai_cu_khong_con', categoryLabel: 'Loại cũ đã bỏ' })];
    const [item] = page({ rows }).items;
    expect(item).toMatchObject({ optionKey: '', fullLabel: 'Loại cũ đã bỏ', kind: 'quantity' });
  });

  it('phieu cham diem: grade la diem muc, kind grade', () => {
    const rows = [row({ category: 'teamwork', quantity: 1, unitPoints: 4, totalPoints: 4 })];
    const [item] = page({ rows }).items;
    expect(item).toMatchObject({ optionKey: 'teamwork', kind: 'grade', grade: 4 });
  });
});

describe('buildSlipPage quyen can tren cung mot phieu', () => {
  const pending = () => row({ status: 'pending', createdBy: 'ha.dt' });

  it('nguoi duyet: decide duoc phieu cho duyet cua nguoi khac, khong sua, xoa duoc', () => {
    const [item] = page({ rows: [pending()], actor: LEAD }).items;
    expect(item.can).toEqual({ edit: false, delete: true, decide: true });
  });

  it('nguoi tao: sua va xoa duoc phieu cho duyet cua minh, khong quyet', () => {
    const [item] = page({ rows: [pending()], actor: STAFF_HA }).items;
    expect(item.can).toEqual({ edit: true, delete: true, decide: false });
  });

  it('khach: khong duoc gi', () => {
    const [item] = page({ rows: [pending()], actor: null }).items;
    expect(item.can).toEqual({ edit: false, delete: false, decide: false });
  });
});

describe('buildSlipPage rejectReason', () => {
  it('phieu bi tu choi: rejectReason la chi tiet cua muc status.rejected cuoi cung', () => {
    const rows = [row({
      status: 'rejected',
      history: [
        { ts: TS(1), actor: 'ha.dt', action: 'create', detail: 'Tạo phiếu' },
        { ts: TS(2), actor: 'tp.minh', action: 'status.rejected', detail: 'Chưa đủ căn cứ' },
      ],
    })];
    const [item] = page({ rows }).items;
    expect(item.rejectReason).toBe('Chưa đủ căn cứ');
  });

  it('phieu khong bi tu choi: rejectReason rong', () => {
    const [item] = page({ rows: [row()] }).items;
    expect(item.rejectReason).toBe('');
  });
});

describe('buildSlipPage people va teams', () => {
  it('Ha o Team 2 trong thang 2026-10 va Team 1 trong thang 2026-11', () => {
    const oct = page({ month: '2026-10' }).people.find((p) => p.name === 'Đặng Thu Hà');
    const nov = page({ month: '2026-11' }).people.find((p) => p.name === 'Đặng Thu Hà');
    expect(oct).toMatchObject({ team: 'Team 2', active: true });
    expect(nov).toMatchObject({ team: 'Team 1', active: true });
  });

  it('nguoi da nghi: active false va dung cuoi danh sach', () => {
    const roster = {
      ...ROSTER,
      departed: [{ id: 'm-cu', name: 'Trần Đã Nghỉ', leftOn: '2026-10-15' }],
      memberships: [...ROSTER.memberships, { memberId: 'm-cu', teamId: 't2', from: null, to: '2026-10-15' }],
    };
    const people = page({ roster }).people;
    const departed = people.find((p) => p.name === 'Trần Đã Nghỉ');
    expect(departed).toMatchObject({ active: false });
    expect(people[people.length - 1].name).toBe('Trần Đã Nghỉ');
  });

  it('teams theo thu tu roster', () => {
    expect(page().teams).toEqual(['Team 1', 'Team 2']);
  });

  it('page tra roster de form tra to theo thang dang nhap', () => {
    expect(page().roster).toEqual(ROSTER);
  });
});

describe('buildSlipPage viewer va autoApprove', () => {
  it('khach luon thay autoApprove tat du cai dat dang bat', () => {
    const result = page({ settings: SETTINGS_ON, actor: null });
    expect(result.viewer.kind).toBe('guest');
    expect(result.autoApprove).toEqual({ enabled: false, updatedBy: null, updatedAt: null });
  });

  it('nguoi dang nhap thay autoApprove theo cai dat', () => {
    const result = page({ settings: SETTINGS_ON, actor: LEAD });
    expect(result.autoApprove).toEqual({ enabled: true, updatedBy: 'tp.minh', updatedAt: '2026-11-20T00:00:00.000Z' });
  });

  it('viewer.staffName cua STAFF_HA la ten chuan trong roster', () => {
    const result = page({ actor: STAFF_HA });
    expect(result.viewer.staffName).toBe('Đặng Thu Hà');
  });

  it('viewer.staffName cua STAFF_NOLINK la rong; nguoi duyet cung rong', () => {
    expect(page({ actor: STAFF_NOLINK }).viewer.staffName).toBe('');
    expect(page({ actor: LEAD }).viewer.staffName).toBe('');
  });

  it('viewer.canOverridePoints theo quyen cua actor', () => {
    expect(page({ actor: MANAGER }).viewer.canOverridePoints).toBe(true);
    expect(page({ actor: LEAD }).viewer.canOverridePoints).toBe(false);
  });
});

describe('buildSlipPage types', () => {
  it('co 16 loai, day du truong doc', () => {
    const types = page().types;
    expect(types).toHaveLength(16);
    const cancel = types.find((t) => t.optionKey === 'cancel_staff');
    expect(cancel).toMatchObject({
      group: 'cancel', groupLabel: 'Huỷ tờ khai', label: 'Do lỗi nhân viên',
      fullLabel: 'Huỷ tờ khai (do lỗi nhân viên)', category: 'cancel_staff',
      licenseCode: '', kind: 'quantity', needsDeclaration: true, noteAlways: false, hasExtra: false,
    });
    expect(typeof cancel.unit).toBe('number');
    const zb02 = types.find((t) => t.optionKey === 'license_zb02');
    expect(zb02.licenseCode).toBe('ZB02');
    const zb99 = types.find((t) => t.optionKey === 'license_zb99');
    expect(zb99.licenseCode).toBe('ZB99');
    const teamwork = types.find((t) => t.optionKey === 'teamwork');
    expect(teamwork.kind).toBe('grade');
    expect(Array.isArray(teamwork.grades)).toBe(true);
  });

  it('cai dat ghi de: cancel_staff.defaultUnit -2 cho unit -2', () => {
    const settings = { ...SETTINGS_OFF, categories: { cancel_staff: { defaultUnit: -2 } } };
    const cancel = page({ settings }).types.find((t) => t.optionKey === 'cancel_staff');
    expect(cancel.unit).toBe(-2);
  });
});

describe('buildSlipInbox', () => {
  const pendingOf = (id, createdBy, createdAt) => row({ id, status: 'pending', createdBy, createdAt, updatedAt: createdAt });
  const rejectedOf = (id, createdBy, detail, ts) => row({
    id, status: 'rejected', createdBy,
    history: [
      { ts: TS(1), actor: createdBy, action: 'create', detail: 'Tạo phiếu' },
      { ts, actor: 'tp.minh', action: 'status.rejected', detail },
    ],
  });

  it('nguoi duyet thay phieu cho duyet cua nguoi khac, khong thay cua minh', () => {
    const rows = [pendingOf('cua-lead', 'tp.minh', TS(1)), pendingOf('cua-ha', 'ha.dt', TS(2))];
    const inbox = buildSlipInbox({ rows, actor: LEAD });
    expect(inbox.pending.map((p) => p.id)).toEqual(['cua-ha']);
    expect(inbox.pendingCount).toBe(1);
    expect(inbox.count).toBe(1);
  });

  it('nguoi nop thay phieu cua minh bi tu choi kem ly do, nguoi tu choi va ngay', () => {
    const rows = [rejectedOf('bi-tu-choi', 'ha.dt', 'Thiếu chứng từ', TS(4))];
    const inbox = buildSlipInbox({ rows, actor: STAFF_HA });
    expect(inbox.rejected).toEqual([
      expect.objectContaining({ id: 'bi-tu-choi', reason: 'Thiếu chứng từ', rejectedBy: 'tp.minh', rejectedAt: TS(4) }),
    ]);
    expect(inbox.pendingCount).toBe(0);
    expect(inbox.count).toBe(1);
  });

  it('nguoi chi doc: moi thu bang 0', () => {
    const rows = [pendingOf('cua-ha', 'ha.dt', TS(1)), rejectedOf('bi-tu-choi', 'ha.dt', 'Lý do', TS(4))];
    const inbox = buildSlipInbox({ rows, actor: READER });
    expect(inbox).toMatchObject({ pendingCount: 0, pending: [], rejected: [], count: 0 });
  });

  it('pending cu nhat dung truoc, toi da 20 nhung pendingCount dem du', () => {
    const rows = Array.from({ length: 25 }, (_, i) =>
      pendingOf(`p${i}`, 'ha.dt', `2026-11-${String(i + 1).padStart(2, '0')}T09:00:00.000Z`));
    const inbox = buildSlipInbox({ rows, actor: LEAD });
    expect(inbox.pending).toHaveLength(20);
    expect(inbox.pendingCount).toBe(25);
    expect(inbox.pending[0].id).toBe('p0');
  });

  it('rejected moi nhat dung truoc, toi da 20', () => {
    const rows = Array.from({ length: 3 }, (_, i) =>
      rejectedOf(`r${i}`, 'ha.dt', 'Lý do', `2026-11-0${i + 1}T09:00:00.000Z`));
    const inbox = buildSlipInbox({ rows, actor: STAFF_HA });
    expect(inbox.rejected.map((r) => r.id)).toEqual(['r2', 'r1', 'r0']);
  });

  it('khach: moi thu bang 0', () => {
    const rows = [pendingOf('cua-ha', 'ha.dt', TS(1))];
    expect(buildSlipInbox({ rows, actor: null })).toMatchObject({ pendingCount: 0, pending: [], rejected: [], count: 0 });
  });
});

describe('lookupDeclarations (design 4.3)', () => {
  const TIMELINE = buildTeamTimeline(ROSTER);
  const decl = (over = {}) => ({
    so_tk_full: '106712345670',
    so_tk: '10671234567',
    cong_ty: 'Công ty A',
    mst: '0101234567',
    nhan_vien: 'Hà bé',
    date: '2026-11-15',
    ...over,
  });
  const lookup = (over = {}) => lookupDeclarations({
    q: '', declarations: [], rows: [], timeline: TIMELINE, ...over,
  });

  it('q duoi 3 ky tu sau trim: items rong', () => {
    expect(lookup({ q: ' 10 ', declarations: [decl()] }).items).toEqual([]);
    expect(lookup({ q: '', declarations: [decl()] }).items).toEqual([]);
  });

  it('tim theo mot phan so to khai', () => {
    const rows = [decl(), decl({ so_tk_full: '999000111222', so_tk: '99900011122' })];
    const result = lookup({ q: '106712', declarations: rows });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].soTk).toBe('106712345670');
    expect(result.items[0].month).toBe('2026-11');
    expect(result.items[0].company).toBe('Công ty A');
    expect(result.items[0].mst).toBe('0101234567');
  });

  it('tim theo MST', () => {
    const rows = [decl(), decl({ mst: '0299999999' })];
    const result = lookup({ q: '0101234', declarations: rows });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].mst).toBe('0101234567');
  });

  it('tim theo ten cong ty khong dau, khong phan biet hoa thuong', () => {
    const rows = [decl()];
    expect(lookup({ q: 'cong ty', declarations: rows }).items).toHaveLength(1);
    expect(lookup({ q: 'CONG TY', declarations: rows }).items).toHaveLength(1);
  });

  it('dong da xoa van tra ve voi deleted true', () => {
    const rows = [decl({ deleted_at: '2026-11-20T00:00:00.000Z' })];
    const [item] = lookup({ q: '106712', declarations: rows }).items;
    expect(item.deleted).toBe(true);
  });

  it("staffName la ten chuan tai ngay to khai: 'Ha be' ra 'Dang Thu Ha'", () => {
    const [item] = lookup({ q: '106712', declarations: [decl()] }).items;
    expect(item.staffRaw).toBe('Hà bé');
    expect(item.staffName).toBe('Đặng Thu Hà');
  });

  it('staffName rong khi khong biet nguoi; ngay loi dinh dang thi date rong', () => {
    const [item] = lookup({ q: '106712', declarations: [decl({ nhan_vien: 'Người Lạ', date: '15/11/2026' })] }).items;
    expect(item.staffName).toBe('');
    expect(item.date).toBe('');
    expect(item.month).toBe('');
  });

  it('slips liet ke phieu cho duyet va da duyet tham chieu to khai, khong liet ke bi tu choi', () => {
    const slips = [
      row({ id: 'cho-duyet', status: 'pending', references: ['10671234567'] }),
      row({ id: 'da-duyet', status: 'approved', references: ['106712345670'] }),
      row({ id: 'bi-tu-choi', status: 'rejected', references: ['10671234567'] }),
      row({ id: 'khong-lien-quan', status: 'pending', references: ['88800011122'] }),
    ];
    const [item] = lookup({ q: '106712', declarations: [decl()], rows: slips }).items;
    expect(item.slips.map((s) => s.id)).toEqual(['cho-duyet', 'da-duyet']);
    expect(item.slips[0]).toMatchObject({
      optionKey: 'cancel_staff', fullLabel: 'Huỷ tờ khai (do lỗi nhân viên)',
      staffName: 'Đặng Thu Hà', status: 'pending',
    });
  });

  it('so khop 11 so dau: to khai full 12 so van tinh la cung mot', () => {
    const slips = [row({ id: 'cho-duyet', status: 'pending', references: ['106712345679'] })];
    const [item] = lookup({ q: '106712', declarations: [decl()], rows: slips }).items;
    expect(item.slips.map((s) => s.id)).toEqual(['cho-duyet']);
  });

  it('sap xep ngay giam dan roi den so, toi da 10', () => {
    const rows = [
      decl({ so_tk_full: '106700000020', date: '2026-11-10' }),
      decl({ so_tk_full: '106700000010', date: '2026-11-10' }),
      decl({ so_tk_full: '106700000030', date: '2026-11-20' }),
    ];
    const result = lookup({ q: '106700', declarations: rows });
    expect(result.items.map((i) => i.soTk)).toEqual(['106700000030', '106700000010', '106700000020']);
    const many = Array.from({ length: 12 }, (_, i) => decl({ so_tk_full: '1067000000' + String(i).padStart(2, '0') }));
    expect(lookup({ q: '106700', declarations: many }).items).toHaveLength(10);
  });
});
