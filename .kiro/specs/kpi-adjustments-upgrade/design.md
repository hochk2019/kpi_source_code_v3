# Design: KPI adjustments page upgrade ("Điểm cộng trừ")

> Read `requirements.md` first. Open `mockup.html` in a browser: it is the target of layout,
> wording and flows. Do not copy its CSS or JavaScript into the product.
> Every sentence a user sees is in section 6. Do not reword it.
> Where this file and the mockup differ, this file wins. The mockup leaves out, on purpose, a few
> things this file requires: the licence choice "Xin giấy phép khác", the field "Số tờ khai bổ
> sung", "Nhập số điểm khác", "Dùng số này", the editable inputs of "Mức điểm từng loại phiếu",
> and the "z phiếu xoá" part of the grade summary. The mockup also shows role "Quản lý" for every
> người duyệt and uses example data only.

## 1. Map of the change

### 1.1 New files

| File | Purpose |
|---|---|
| `packages/domain/src/slipPoints.js` (+ `slipPoints.d.ts`) | Catalogue of slip types and the points formula (section 2). Pure. |
| `server-v4/src/modules/kpi-adjustments/slipRules.ts` | Pure rules of a write: validation, staff and team, status (section 3). |
| `server-v4/src/modules/kpi-adjustments/slipViews.ts` | Pure builders of the read payloads: page, inbox, declaration lookup (section 4). |
| `server-v4/src/modules/kpi-adjustments/slipImport.ts` | Pure validator of import rows and grade entries (sections 4.5, 4.6). |
| `src/components/point-slips/**` | The new page (section 5). |
| `.cutover/accept-point-slips-api.mjs`, `.cutover/measure-point-slips.mjs` | Acceptance and speed scripts (section 7). `.cutover/` is gitignored: do not commit them. |

### 1.2 Changed files

| File | Change |
|---|---|
| `server-v4/src/modules/kpi-adjustments/kpiAdjustmentsService.ts` | Create and update go through `slipRules`; new methods of section 4. |
| `.../KpiAdjustmentsController.ts`, `kpiAdjustmentsRoutes.ts`, `kpi-adjustments.module.ts` | New routes; read guard; request schemas. |
| `server-v4/src/app/build-v4-app.ts` | Pass `persistence.teamsReader` and `persistence.declarationsReader` to `buildKpiAdjustmentsRouter`. |
| `src/lib/apiRoutes.js` | Routes of section 4 under `API_V4_ROUTES.kpiAdjustments`. |
| `src/components/KPICalculator.tsx` | `PAGE_MODULES.KPIAdjustments` lazy-loads `@/components/point-slips/PointSlipsPage.jsx`. |
| `src/build/chunkStrategy.js` | Replace the entry `'KPIAdjustmentsWorkflowPanel'` by `'PointSlipsPage'`. |
| `src/components/NotificationCenter.tsx` | One section "Điểm cộng trừ" fed by `GET /inbox` (section 5.9). |
| `src/components/reporting/ReportAdjustmentsView.jsx` | Link "Mở trang Điểm cộng trừ" carries the month (section 5.10). |
| `src/components/team-roster/MemberPanel.jsx` | Link "Xem phiếu điểm" (section 5.10). |

### 1.3 Deleted in task C9 (with the tests that test only them)

`src/components/KPIAdjustments.tsx`, `src/components/workflows/KPIAdjustmentsWorkflowPanel.jsx`,
`src/components/kpi-adjustments/hooks/*`, `src/components/kpi-adjustments/panels/*`, and of
`src/components/kpi-adjustments/model/*` every file that nothing else imports after the page is
gone. Keep `model/adjustmentPermissions.js` and any `model/*` file that `src/lib/kpiAdjustments/*`
still imports (check with `git grep -n "kpi-adjustments/" -- src`).

### 1.4 Not touched

`src/lib/kpiAdjustments.js`, `src/lib/kpiAdjustments/*` (the report's store), every file under
`server-v4/src/migration/files/`, `packages/domain/src/reportingLegacyMath.js`,
`packages/domain/src/kpiAdjustments.js` (read only: `KPI_ADJUSTMENT_CATEGORY_CONFIG`), both
stores (`postgresKpiAdjustmentsStore.ts`, `sqliteKpiAdjustmentsStore.ts`) and the store interface.

## 2. Slip types and points: `packages/domain/src/slipPoints.js`

Pure ES module, no clock, imports only `KPI_ADJUSTMENT_CATEGORY_CONFIG` from `./kpiAdjustments.js`.
Add `slipPoints.d.ts` next to it (pattern: `teamTimeline.d.ts`).

### 2.1 Catalogue

`SLIP_GROUPS` is a frozen array in this order. `optionKey` is the identity of a type on the wire.

| Group key | Group label | optionKey | Option label | category | licenseCode |
|---|---|---|---|---|---|
| `cancel` | Huỷ tờ khai | `cancel_staff` | Do lỗi nhân viên | `cancel_staff` | |
| | | `cancel_customer` | Do lỗi khách hàng | `cancel_customer` | |
| `correction` | Sửa tờ khai | `correction_staff` | Do lỗi nhân viên | `correction_staff` | |
| | | `correction_customer` | Do lỗi khách hàng | `correction_customer` | |
| | | `co_correction` | Bổ sung C/O | `co_correction` | |
| `support` | Hỗ trợ | `support_fixed` | Thông quan luồng xanh | `support_fixed` | |
| | | `support_dynamic` | Thông quan luồng vàng, đỏ | `support_dynamic` | |
| | | `license_zb02` | Xin giấy phép ZB02 | `license_support` | `ZB02` |
| | | `license_zb03` | Xin giấy phép ZB03 | `license_support` | `ZB03` |
| | | `license_zb99` | Xin giấy phép khác | `license_support` | `ZB99` |
| | | `support_misc` | Hỗ trợ khác | `support_misc` | |
| `tax` | Hoàn thuế | `tax_refund_staff` | Do lỗi nhân viên | `tax_refund_staff` | |
| | | `tax_refund_customer` | Theo yêu cầu khách hàng | `tax_refund_customer` | |
| `attitude` | Thái độ | `teamwork` | Tinh thần hoạt động nhóm | `teamwork` | |
| | | `coworker_attitude` | Thái độ với đồng nghiệp | `coworker_attitude` | |
| | | `customer_attitude` | Thái độ với khách hàng | `customer_attitude` | |

Derived, per option:

- `kind`: `'grade'` for group `attitude`, else `'quantity'`.
- `fullLabel`: for `attitude` the option label; otherwise
  `<group label> (<option label with its first letter in lower case>)`, for example
  `Huỷ tờ khai (do lỗi nhân viên)`, `Hỗ trợ (xin giấy phép ZB02)`, `Sửa tờ khai (bổ sung C/O)`.
- `needsDeclaration`: true for the five options of groups `cancel` and `correction`.
- `noteAlways`: true for `support_misc`.
- `hasExtra`: true for `tax_refund_customer`.

### 2.2 Exports

```js
export const SLIP_GROUPS;                       // section 2.1
export const GRADE_CATEGORIES;                  // ['teamwork','coworker_attitude','customer_attitude']
export function listSlipOptions();              // flat array of options with the derived fields
export function findSlipOption(optionKey);      // option or null
export function slipOptionKeyOf(category, licenseCode); // '' when the category is unknown
export function resolveSlipUnits(optionKey, settings);  // { unit, extraUnit, grades } or null
export function computeSlipPoints({ optionKey, quantity, grade, extraQuantity, settings });
export function roundSlipPoint(value);          // Math.round(value * 100) / 100, non-finite -> 0
```

`slipOptionKeyOf`: `license_support` with code `ZB02` or `ZB03` gives `license_zb02`/`license_zb03`,
any other or empty code gives `license_zb99`; every other known category gives itself.

`resolveSlipUnits(optionKey, settings)`; `o = settings?.categories?.[category] ?? {}`,
`c = KPI_ADJUSTMENT_CATEGORY_CONFIG[category]`, `num(x)` = finite number or `undefined`:

| Option | `unit` | `extraUnit` | `grades` |
|---|---|---|---|
| `attitude` options | `0` | `null` | `c.grades` (array of `{ value, label }`) |
| `license_zb02`, `license_zb03` | `num(o.licensePoints?.[code]) ?? num(c.licensePoints[code]) ?? num(o.defaultUnit) ?? c.defaultUnit` | `null` | `null` |
| `license_zb99` | `num(o.licensePoints?.ZB99) ?? num(o.defaultUnit) ?? c.defaultUnit` | `null` | `null` |
| `support_misc` | `num(o.modeUnits?.dynamic) ?? 0.1` | `null` | `null` |
| `tax_refund_customer` | `num(o.defaultUnit) ?? c.defaultUnit` | `num(o.extraUnitPoints) ?? c.extraPointConfig.defaultUnit` | `null` |
| every other option | `num(o.defaultUnit) ?? c.defaultUnit` | `null` | `null` |

`computeSlipPoints` returns `{ ok: true, quantity, unitPoints, extraQuantity, extraUnitPoints, totalPoints }`
or `{ ok: false, error }` with `error` one of `'invalid_type' | 'invalid_quantity' | 'invalid_grade' | 'invalid_extra'`:

- grade option: `grade` must equal the `value` of one of `grades`; then `quantity = 1`,
  `unitPoints = grade`, `totalPoints = grade`, `extraQuantity = null`, `extraUnitPoints = null`.
- quantity option: `quantity` must be an integer from 1 to 1000;
  `totalPoints = roundSlipPoint(quantity * unit + (extraQuantity ?? 0) * (extraUnit ?? 0))`.
  `extraQuantity` is read only when `hasExtra`: must be an integer from 0 to 1000 (missing = 0);
  for other options the result carries `extraQuantity: null`, `extraUnitPoints: null`.

### 2.3 Test table (task A1; file `tests/slipPoints.test.js`; `settings` empty unless given)

| # | Input | Expected |
|---|---|---|
| 1 | `cancel_staff`, quantity 1 | total `-1.5`, unit `-1.5` |
| 2 | `correction_customer`, quantity 2 | total `3` |
| 3 | `support_fixed`, quantity 10 | total `0.5` |
| 4 | `support_fixed`, quantity 3 | total `0.15` (rounding) |
| 5 | `support_dynamic`, quantity 4 | total `1` |
| 6 | `license_zb02`, quantity 1 | total `2` |
| 7 | `license_zb03`, quantity 2 | total `3` |
| 8 | `license_zb99`, quantity 1 | total `1.5` |
| 9 | `support_misc`, quantity 20 | total `2` |
| 10 | `tax_refund_staff`, quantity 1 | total `-2` |
| 11 | `tax_refund_customer`, quantity 1, extraQuantity 3 | total `3.5`, extraUnitPoints `0.5` |
| 12 | `tax_refund_customer`, quantity 1, no extraQuantity | total `2`, extraQuantity `0` |
| 13 | `cancel_staff`, quantity 1, extraQuantity 5 | total `-1.5`, extraQuantity `null` |
| 14 | `teamwork`, grade 10 | total `10`, quantity `1` |
| 15 | `customer_attitude`, grade -5 | total `-5` |
| 16 | `teamwork`, grade 7 | `{ ok: false, error: 'invalid_grade' }` |
| 17 | `cancel_staff`, quantity 0 | `invalid_quantity` |
| 18 | `cancel_staff`, quantity 1.5 | `invalid_quantity` |
| 19 | `cancel_staff`, quantity 1001 | `invalid_quantity` |
| 20 | `tax_refund_customer`, quantity 1, extraQuantity -1 | `invalid_extra` |
| 21 | `nope`, quantity 1 | `invalid_type` |
| 22 | `cancel_staff`, quantity 1, settings `{ categories: { cancel_staff: { defaultUnit: -2 } } }` | total `-2` |
| 23 | `license_zb02`, quantity 1, settings `{ categories: { license_support: { licensePoints: { ZB02: 3 } } } }` | total `3` |
| 24 | `license_zb99`, quantity 1, settings `{ categories: { license_support: { defaultUnit: 1 } } }` | total `1` |
| 25 | `support_misc`, quantity 5, settings `{ categories: { support_misc: { modeUnits: { dynamic: 0.2 } } } }` | total `1` |
| 26 | `tax_refund_customer`, quantity 1, extraQuantity 2, settings `{ categories: { tax_refund_customer: { extraUnitPoints: 1 } } }` | total `4` |
| 27 | `slipOptionKeyOf('license_support', 'zb02')` | `'license_zb02'` |
| 28 | `slipOptionKeyOf('license_support', '')` | `'license_zb99'` |
| 29 | `slipOptionKeyOf('teamwork')` | `'teamwork'` |
| 30 | `slipOptionKeyOf('unknown')` | `''` |
| 31 | `findSlipOption('license_zb03').fullLabel` | `'Hỗ trợ (xin giấy phép ZB03)'` |
| 32 | `findSlipOption('teamwork').fullLabel` | `'Tinh thần hoạt động nhóm'` |
| 33 | `listSlipOptions().length` | `16` |
| 34 | options with `needsDeclaration` | exactly the five of `cancel` and `correction` |

## 3. Write rules: `server-v4/src/modules/kpi-adjustments/slipRules.ts`

Pure: no store, no clock (the caller passes `today` and `nowIso`). It throws
`KpiAdjustmentsHttpError` (move that class to `slipRules.ts` or import it from the service file
without creating an import cycle; the simplest is a new file `kpiAdjustmentsHttpError.ts` that
both import, re-exported from `kpiAdjustmentsService.ts` so existing imports keep working).

### 3.1 Types

```ts
export type SlipViewerKind = 'approver' | 'submitter' | 'reader' | 'guest';
export function viewerKindOf(actor: KpiAdjustmentActor | null): SlipViewerKind;
// null -> 'guest'; permissions.adjustApprove -> 'approver'; permissions.adjustSubmit -> 'submitter'; else 'reader'

export type SlipIntent = {
  optionKey?: string; category?: string; licenseCode?: string;  // optionKey wins; else slipOptionKeyOf(category, licenseCode)
  month?: string; staffName?: string;
  quantity?: number; grade?: number; extraQuantity?: number;
  references?: string[]; note?: string; totalPoints?: number;
};
export type SlipRuleContext = {
  actor: KpiAdjustmentActor;
  settings: KpiAdjustmentSettingsDocument;
  timeline: TeamTimeline;          // buildTeamTimeline(roster)
  today: string;                   // 'YYYY-MM-DD', vietnamYmd(new Date()) from packages/domain/src/ruleTimeline.js
};
export type SlipFields = {
  optionKey: string; category: string; licenseCode?: string; mode?: string;
  month: string; staffName: string; teamName: string;
  quantity: number; unitPoints: number; extraQuantity?: number; extraUnitPoints?: number; totalPoints: number;
  references: string[]; note: string;
};
export function resolveSlipFields(intent: SlipIntent, ctx: SlipRuleContext): SlipFields;
```

`mode` is `'dynamic'` for `support_misc`, otherwise undefined.

### 3.2 `resolveSlipFields`: checks in this order (first failure wins)

| # | Check | HTTP, code | Message (exact) |
|---|---|---|---|
| 1 | viewer kind is `approver` or `submitter` | 403 `forbidden` | Bạn không có quyền thêm hoặc sửa phiếu điểm. |
| 2 | option exists (`findSlipOption`) | 400 `invalid_type` | Loại phiếu không hợp lệ. |
| 3 | `month` matches `^\d{4}-(0[1-9]\|1[0-2])$` | 400 `invalid_month` | Tháng tính điểm phải có dạng yyyy-mm. |
| 4 | `month <= today.slice(0, 7)` | 400 `future_month` | Tháng tính điểm không được sau tháng hiện tại. |
| 5 | submitter: `actor.memberName` is not empty and `resolveTeamMember(timeline, actor.memberName, lastDay).known` | 403 `no_linked_member` | Tài khoản của bạn chưa gắn với nhân viên nào ở trang Tổ đội. Nhờ quản trị viên gắn tài khoản rồi thử lại. |
| 6 | submitter: `intent.staffName` empty, or it resolves (known) to the same `name` as check 5 | 403 `staff_forbidden` | Bạn chỉ được đề xuất phiếu cho chính mình. |
| 7 | approver: `intent.staffName` not empty | 400 `staff_required` | Chọn nhân viên được cộng hoặc trừ điểm. |
| 8 | approver: `resolveTeamMember(timeline, intent.staffName, lastDay).known` | 400 `unknown_staff` | Không tìm thấy nhân viên "{tên}" ở trang Tổ đội. |
| 9 | every reference, after removing every non-digit, has 11 or 12 digits | 400 `invalid_reference` | Số tờ khai "{giá trị}" không hợp lệ: cần 11 hoặc 12 chữ số. |
| 10 | at most 50 references (after dropping empty ones and duplicates, order kept) | 400 `too_many_references` | Mỗi phiếu gắn tối đa 50 tờ khai. |
| 11 | `needsDeclaration` and no reference | 400 `reference_required` | Chọn ít nhất một tờ khai liên quan. |
| 12 | `computeSlipPoints` (quantity = number of references when there is at least one, else `intent.quantity`) | 400 with the code of the error | `invalid_quantity`: Số lượng phải là số nguyên từ 1 đến 1000. `invalid_grade`: Mức đánh giá không hợp lệ. `invalid_extra`: Số tờ khai bổ sung phải là số nguyên từ 0 đến 1000. |
| 13 | when `intent.totalPoints` is a finite number and `actor.permissions.adjustOverridePoints`: total becomes `roundSlipPoint(intent.totalPoints)`; it must be between -10000 and 10000 | 400 `invalid_total` | Tổng điểm phải trong khoảng -10000 đến 10000. |
| 14 | note (trimmed) at most 1000 characters | 400 `note_too_long` | Ghi chú tối đa 1000 ký tự. |
| 15 | note not empty when `totalPoints < 0` or `noteAlways` | 400 `note_required` | Nhập ghi chú: phiếu trừ điểm và Hỗ trợ khác cần ghi rõ lý do. |

`lastDay = lastDayOfMonth(month)` (`packages/domain/src/teamTimeline.js`). Result: `staffName` is
the `name` the roster returns (canonical, also when the input was an alternative name),
`teamName` its `team` (may be `''`). Grade options always get `references: []`. A `totalPoints`
sent by an account without `adjustOverridePoints` is ignored silently.

### 3.3 Status

```ts
export type SlipStatusDecision = {
  status: 'pending' | 'approved' | 'rejected';
  changed: boolean;                 // differs from the current status (always true on create)
  statusActor: string;              // who the history line names
  statusDetail: string;             // text of the history line
};
export function decideSlipStatus(input: {
  kind: 'approver' | 'submitter'; isCreate: boolean;
  currentStatus: 'pending' | 'approved' | 'rejected' | null;
  actorUsername: string; autoApprove: { enabled: boolean; updatedBy: string | null; note: string | null };
}): SlipStatusDecision;
```

| # | kind | create/edit | current | auto | status | statusActor | statusDetail |
|---|---|---|---|---|---|---|---|
| 1 | approver | create | | any | approved | actor | Người duyệt nhập, có hiệu lực ngay |
| 2 | submitter | create | | off | pending | actor | (empty) |
| 3 | submitter | create | | on | approved | `autoApprove.updatedBy` or `'auto-approve'` | `Duyệt tự động` or `Duyệt tự động: {note}` |
| 4 | approver | edit | approved | any | approved, `changed: false` | | |
| 5 | approver | edit | pending | any | pending, `changed: false` | | |
| 6 | approver | edit | rejected | any | approved | actor | Người duyệt sửa, có hiệu lực ngay |
| 7 | submitter | edit | pending | any | pending, `changed: false` | | |
| 8 | submitter | edit | rejected | off | pending | actor | Gửi lại sau khi bị từ chối |
| 9 | submitter | edit | rejected | on | approved | as row 3 | as row 3 |

Row "submitter, edit, approved" never reaches this function (section 3.4 refuses it first).

### 3.4 Who may edit, delete, decide

```ts
export function slipCapabilities(slip: { status; createdBy }, actor: KpiAdjustmentActor | null):
  { edit: boolean; delete: boolean; decide: boolean };
```

`own` = same user by `toUsernameKey` (`server-v4/src/modules/auth/authShared.ts`).

| Viewer | edit | delete | decide (approve or reject) |
|---|---|---|---|
| approver | status `approved` or `rejected` | always | status `pending` and not `own` |
| submitter | `own` and status `pending` or `rejected` | `own` and status `pending` or `rejected` | never |
| reader, guest | never | never | never |

The approver does not edit a waiting slip in the page (mockup: only "Duyệt phiếu" and "Từ chối
phiếu" there), hence `edit: false` for `pending`. The service still allows that `PATCH`
(row 5 of 3.3) so nothing breaks for another client.

Refusals of the service (exact messages):

| Case | HTTP, code | Message |
|---|---|---|
| submitter edits a slip of someone else | 403 `edit_forbidden` | Bạn chỉ được sửa phiếu do mình tạo. |
| submitter edits an approved slip | 403 `edit_forbidden` | Phiếu đã duyệt chỉ người duyệt mới sửa được. |
| delete not allowed by the table | 403 `delete_forbidden` | Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt hoặc bị từ chối. |
| reject without a reason (after trim) | 400 `reason_required` | Nhập lý do từ chối để người tạo biết cần sửa gì. |
| grade slip while another live slip has the same person, month and category (section 3.5) | 409 `duplicate_grade` | {tên} đã có phiếu "{fullLabel}" của tháng {mm/yyyy}. Mở phiếu đó để sửa. |

The existing rules stay as they are: no permission to decide (403), deciding a slip one created
(403 `self_approval_forbidden`), stale `expectedVersion` (409 `version_conflict`), not found (404).

### 3.5 Service flow of create and update (`kpiAdjustmentsService.ts`)

The constructor gains a third argument:

```ts
type SlipReaders = {
  readRoster(): Promise<unknown>;            // persistence.teamsReader.readTeamRoster()
  readDeclarations(): Promise<unknown[]>;    // persistence.declarationsReader.readDeclarationRows()
  now?(): Date;                              // default () => new Date(); tests inject a fixed clock
};
constructor(repository, store, readers: SlipReaders)
```

`createAdjustment(actor, body)`:

1. `settings = await store.readSettings()`; `timeline = buildTeamTimeline(await readers.readRoster())`;
   `today = vietnamYmd(now)`.
2. `fields = resolveSlipFields(body, { actor, settings, timeline, today })`.
3. Grade option: `rows = await repository.listAdjustments({ month: fields.month })`; if a row has
   the same `category`, status not `rejected`, and `normalizeName(row.staffName) === normalizeName(fields.staffName)`
   (`normalizeName` from `packages/domain/src/reportingLegacySupport.js`): throw `duplicate_grade`.
4. `decision = decideSlipStatus({ kind, isCreate: true, currentStatus: null, ... })`.
5. Company snapshot: when `fields.references.length > 0`, find the first declaration row whose
   number matches `fields.references[0]` (section 4.3 says how to compare); take `companyName`
   and `taxCode` from it; not found: both undefined.
6. Build the stored record exactly as `buildStoredRecord` does today (id `randomUUID()`,
   `createdBy`, `version: 1`, history entry `create` with `detail = fields.note`; when the
   decision is `approved` a second entry `status.approved` with `actor = decision.statusActor`,
   `detail = decision.statusDetail`, and `approvedAt = nowIso`, `approvedBy = decision.statusActor`).
7. `store.createAdjustment(record)`; return `toOutputRecord(stored)`.

`updateAdjustment(actor, id, body)`: read the slip (404), `assertExpectedVersion`, refuse by 3.4
(use `viewerKindOf` and `own`), then steps 1 to 5 with `isCreate: false` and the slip's status
(in step 3 skip the slip itself), then build the record: history entry `update`; when
`decision.changed`, a second entry `status.<status>` (`status.pending` for row 8); leaving
`rejected` clears `rejectedAt`/`rejectedBy`; becoming `approved` sets `approvedAt`/`approvedBy`;
`version + 1`. When the body has no reference and the slip had none, keep the slip's
`companyName`/`taxCode`.

`status`, `teamName`, `unitPoints`, `extraUnitPoints`, `mode`, `companyName`, `taxCode` in a body
are ignored (the zod schema simply does not list them).

`changeStatus`: add the `reason_required` check before the store call. `deleteAdjustment`: use
`slipCapabilities(...).delete`.

### 3.6 Test tables (task A2: `tests/server-v4/slipRules.test.js`; task A3: service tests)

Roster used by every server test of this spec (build it once in `tests/server-v4/helpers/slipFixtures.js`):

```js
export const ROSTER = {
  version: 1,
  teams: [
    { id: 't1', name: 'Team 1', members: [
      { id: 'm-ha', name: 'Đặng Thu Hà', aliases: ['Hà bé'] },
      { id: 'm-hoa', name: 'Nguyễn Xuân Hòa', aliases: ['Hòa'] } ] },
    { id: 't2', name: 'Team 2', members: [ { id: 'm-trang', name: 'Phạm Thu Trang' } ] },
  ],
  memberships: [
    { memberId: 'm-ha', teamId: 't2', from: null, to: '2026-10-31' },
    { memberId: 'm-ha', teamId: 't1', from: '2026-11-01', to: null },
    { memberId: 'm-hoa', teamId: 't1', from: null, to: null },
    { memberId: 'm-trang', teamId: 't2', from: null, to: null },
  ],
};
export const TODAY = '2026-12-04';
export const actor = (username, permissions, memberName = null) =>
  ({ username, role: 'staff', name: username, permissions, memberId: null, memberName, teamId: null, teamName: null });
export const LEAD = actor('tp.minh', { adjustSubmit: true, adjustApprove: true });
export const MANAGER = actor('ql.an', { adjustSubmit: true, adjustApprove: true, adjustOverridePoints: true });
export const STAFF_HA = actor('ha.dt', { adjustSubmit: true }, 'Đặng Thu Hà');
export const STAFF_NOLINK = actor('nv.moi', { adjustSubmit: true }, null);
export const READER = actor('xem', {});
```

Before writing the fixture, read `tests/reportingLegacySupport.test.js` or
`tests/server-v4/teamRosterDocument.test.js` to confirm the roster shape the sanitizer accepts
(field names `aliases`, `memberships`); if `buildTeamTimeline(ROSTER)` does not resolve
`'Hà bé'` to `'Đặng Thu Hà'`, fix the fixture, not the product code.

`resolveSlipFields` (settings = `createDefaultAdjustmentSettings()`):

| # | Actor | Intent | Expected |
|---|---|---|---|
| 1 | LEAD | `cancel_staff`, month `2026-11`, staff `Hà bé`, refs `['106712345670']`, note `x` | staffName `Đặng Thu Hà`, teamName `Team 1`, quantity 1, total -1.5 |
| 2 | LEAD | same, month `2026-10` | teamName `Team 2` |
| 3 | LEAD | `cancel_staff`, refs two numbers, `quantity: 9` | quantity 2, total -3 |
| 4 | LEAD | `support_fixed`, staff `Nguyễn Xuân Hòa`, quantity 10, no refs, no note | total 0.5, references `[]` |
| 5 | LEAD | `category: 'license_support', licenseCode: 'ZB02'`, quantity 1 | optionKey `license_zb02`, licenseCode `ZB02`, total 2 |
| 6 | LEAD | `teamwork`, grade 5, refs `['106712345670']` | references `[]`, total 5 |
| 7 | LEAD | `support_misc`, quantity 3, note `Đào tạo` | mode `dynamic`, total 0.3 |
| 8 | READER | anything | 403 `forbidden` |
| 9 | LEAD | optionKey `nope` | 400 `invalid_type` |
| 10 | LEAD | month `2026-13` | 400 `invalid_month` |
| 11 | LEAD | month `2027-01` | 400 `future_month` |
| 12 | LEAD | month `2026-12` (current) | accepted |
| 13 | STAFF_NOLINK | valid intent | 403 `no_linked_member` |
| 14 | STAFF_HA | no staffName | staffName `Đặng Thu Hà` |
| 15 | STAFF_HA | staffName `Hà bé` | accepted, staffName `Đặng Thu Hà` |
| 16 | STAFF_HA | staffName `Nguyễn Xuân Hòa` | 403 `staff_forbidden` |
| 17 | LEAD | no staffName | 400 `staff_required` |
| 18 | LEAD | staffName `Người Lạ` | 400 `unknown_staff`, message contains `"Người Lạ"` |
| 19 | LEAD | refs `['12345']` | 400 `invalid_reference` |
| 20 | LEAD | refs `[' 1067-1234-5670 ', '106712345670']` | references `['106712345670']` |
| 21 | LEAD | 51 different valid refs | 400 `too_many_references` |
| 22 | LEAD | `correction_staff`, no refs | 400 `reference_required` |
| 23 | LEAD | `support_fixed`, quantity 0 | 400 `invalid_quantity` |
| 24 | LEAD | `teamwork`, grade 3 | 400 `invalid_grade` |
| 25 | LEAD | `tax_refund_customer`, quantity 1, extraQuantity 2 | total 3 |
| 26 | LEAD | `support_fixed`, quantity 1, `totalPoints: 99` | total 0.05 (ignored) |
| 27 | MANAGER | `support_fixed`, quantity 1, `totalPoints: 4` | total 4 |
| 28 | MANAGER | `totalPoints: 20000` | 400 `invalid_total` |
| 29 | LEAD | `cancel_staff` with ref, no note | 400 `note_required` |
| 30 | LEAD | `support_misc`, quantity 1, no note | 400 `note_required` |
| 31 | LEAD | note of 1001 characters | 400 `note_too_long` |

`decideSlipStatus`: the nine rows of 3.3, one test each. `slipCapabilities`: one test per cell of
3.4 (approver x 3 statuses, own and not own; submitter own and not own x 3 statuses; reader; `null`).

Service (task A3; rewrite the block "tạo và sửa" of `tests/server-v4/kpiAdjustmentsService.test.js`
and add cases; keep every `changeStatus` and `deleteAdjustment` case, adding the new ones):

| # | Case | Expected |
|---|---|---|
| S1 | LEAD creates `cancel_staff` for `Hà bé` | status `approved`, `approvedBy: 'tp.minh'`, `createdBy: 'tp.minh'`, history actions `['create','status.approved']`, staffName `Đặng Thu Hà` |
| S2 | STAFF_HA creates, auto off | status `pending`, history `['create']` |
| S3 | STAFF_HA creates, auto on (`updatedBy: 'ql.an'`) | status `approved`, `approvedBy: 'ql.an'`, last history detail `Duyệt tự động` |
| S4 | body carries `status: 'approved'`, `unitPoints: 50`, `teamName: 'X'` from STAFF_HA, auto off | status `pending`, unitPoints from the catalogue, teamName `Team 1` |
| S5 | LEAD creates `teamwork` for Hà twice in `2026-11` | second: 409 `duplicate_grade` |
| S6 | same, but the first slip is `rejected` | second accepted |
| S7 | create with ref `106712345670`, declarations contain a row `{ so_tk: '106712345670', cong_ty: 'Công ty A', mst: '0106031470' }` | `companyName: 'Công ty A'`, `taxCode: '0106031470'` |
| S8 | ref not among the declarations | accepted, no companyName |
| S9 | STAFF_HA edits own `rejected` slip, auto off | status `pending`, `rejectedAt` undefined, history ends `['update','status.pending']`, version + 1 |
| S10 | STAFF_HA edits own `approved` slip | 403 `edit_forbidden` |
| S11 | STAFF_HA edits a slip created by `hoa.nx` | 403 `edit_forbidden` |
| S12 | LEAD edits a `rejected` slip | status `approved`, `approvedBy: 'tp.minh'` |
| S13 | LEAD edits an `approved` slip (changes quantity) | status `approved`, `approvedAt` unchanged, total recomputed |
| S14 | edit with stale `expectedVersion` | 409 `version_conflict` |
| S15 | reject with `reason: '  '` | 400 `reason_required` |
| S16 | STAFF_HA deletes own `rejected` slip | deleted |
| S17 | STAFF_HA deletes own `approved` slip | 403 `delete_forbidden` |

Tests of the old behaviour that this spec changes on purpose, and only these, are rewritten to
the new tables: a body `status` on `POST`/`PATCH` (was honoured for approvers), client
`unitPoints` (was trusted), creating with a staff name unknown to the roster (was accepted),
rejecting without a reason (was accepted), reading the list without a session (was open). List
every rewritten test in `progress.md` with one line of why. A test that fails for any other
reason is a regression: fix the code.

## 4. API (all under `/api/v4/kpi-adjustments`)

Envelope and errors as the module has today (`handleSuccess` gives `{ ok: true, data }`;
`handleAdjustmentError` gives `{ ok: false, error: { code, message } }`). Client paths go into
`API_V4_ROUTES.kpiAdjustments` in `src/lib/apiRoutes.js`.

Read guard (T13) for `GET /`, `GET /page`: mount `allowPublicViewer` on the route and, in the
controller, `actor = account or null`; when `actor` is null and `isPublicViewerRequest(req)` is
false: 401 `auth_required`, "Bạn cần đăng nhập để xem phiếu điểm." Pattern:
`TeamsController.readActorOrNull` and `teamsService.requireActorOrPublicViewer`.

| Method, path | Who | Section |
|---|---|---|
| `GET /` | session or public viewer | unchanged payload |
| `GET /page?month=YYYY-MM` | session or public viewer | 4.1 |
| `GET /inbox` | session | 4.2 |
| `GET /declaration-lookup?q=` | approver or submitter | 4.3 |
| `POST /` | approver or submitter | 3.5; body = `SlipIntent` |
| `PATCH /:id` | by 3.4 | 3.5; body = `SlipIntent` + `expectedVersion` |
| `POST /:id/status` | approver | unchanged + `reason_required` |
| `DELETE /:id` | by 3.4 | unchanged |
| `POST /grades` | approver | 4.5 |
| `POST /import/preview`, `POST /import/commit` | approver or submitter | 4.6 |
| `GET /settings`, `PUT /settings` | unchanged | |

Register the fixed paths (`/page`, `/inbox`, `/declaration-lookup`, `/grades`, `/import/*`,
`/settings`) before `/:adjustmentId` routes. Add every route to `kpi-adjustments.module.ts`.

Zod body of `POST /` and `PATCH /:id` (`z.object`, unknown keys stripped):
`optionKey`, `category`, `licenseCode`, `month`, `staffName`, `note` optional trimmed strings;
`quantity`, `grade`, `extraQuantity`, `totalPoints` optional `z.coerce.number().finite()`;
`references` optional array of strings; `expectedVersion` optional positive integer (PATCH).

### 4.1 `GET /page?month=YYYY-MM`

`month` missing or malformed: use `today.slice(0, 7)`. Built by
`buildSlipPage(input)` in `slipViews.ts` (pure):

```ts
buildSlipPage({ month, today, rows /* all live rows, sanitized */, roster, settings, actor }): {
  month: string; today: string;
  items: SlipView[];                         // rows of `month`, newest `updatedAt` first
  monthCounts: Record<string, number>;       // live slips per month, every month
  viewer: { kind: SlipViewerKind; username: string; staffName: string; canOverridePoints: boolean };
  autoApprove: { enabled: boolean; updatedBy: string | null; updatedAt: string | null };
  people: { name: string; team: string; active: boolean }[];
  teams: string[];
  types: SlipTypeView[];
}
type SlipView = {
  id; month; optionKey; category; licenseCode; fullLabel; kind: 'quantity' | 'grade';
  staffName; teamName; quantity; grade: number | null; unitPoints; extraQuantity; extraUnitPoints; totalPoints;
  references: string[]; companyName; taxCode; note;
  status; rejectReason: string;              // detail of the last history entry `status.rejected` when status is rejected, else ''
  createdBy; createdAt; updatedAt; version;
  history: { ts: string; actor: string; action: string; detail: string }[];   // oldest first
  can: { edit: boolean; delete: boolean; decide: boolean };                   // slipCapabilities
};
type SlipTypeView = {
  optionKey; group; groupLabel; label; fullLabel; category; licenseCode: string;
  kind; unit: number; extraUnit: number | null; grades: { value: number; label: string }[] | null;
  needsDeclaration: boolean; noteAlways: boolean; hasExtra: boolean;
};
```

- `viewer.staffName`: for a submitter the canonical name of `actor.memberName` (resolved at the
  last day of `month`), `''` when not linked or not known; for others `''`.
- `autoApprove`: for a guest always `{ enabled: false, updatedBy: null, updatedAt: null }`.
- `people`: every member of `roster.teams[].members` (`active: true`) and of `roster.departed`
  (`active: false`); `name` and `team` from `resolveTeamMember(timeline, name, lastDayOfMonth(month))`;
  order: roster team order, then name (`localeCompare(..., 'vi')`), inactive people last.
- `teams`: names of `roster.teams` in roster order.
- A slip whose category is unknown to the catalogue keeps `optionKey: ''`,
  `fullLabel = row.categoryLabel`, `kind: 'quantity'`.
- `grade`: `unitPoints` for grade slips, else `null`.
- Rows come from `repository.listAdjustments({})` (already excludes deleted rows).

Tests (task A4, `tests/server-v4/slipViews.test.js`): items only of the month and sorted;
`monthCounts` over all months; `can` for an approver, the creator and a guest on the same slip;
`rejectReason` from history; `people` gives Hà `Team 2` for `2026-10` and `Team 1` for `2026-11`;
a departed person is `active: false` and last; guest gets `autoApprove.enabled: false` even when
the setting is on; `types` has 16 entries and reflects a settings override
(`cancel_staff.defaultUnit: -2` gives `unit: -2`); `viewer.staffName` for STAFF_HA and
STAFF_NOLINK. Route test (add to `tests/server-v4/postgresKpiAdjustmentsRoute.test.js`): no
session and public viewer off gives 401 for `GET /` and `GET /page`; public viewer on gives 200
and `viewer.kind: 'guest'`.

### 4.2 `GET /inbox`

`buildSlipInbox({ rows, actor })` in `slipViews.ts`:

```ts
{ pendingCount: number;
  pending: { id; month; staffName; fullLabel; totalPoints; createdBy; createdAt }[];   // approver only, max 20, oldest first
  rejected: { id; month; fullLabel; totalPoints; reason; rejectedBy; rejectedAt }[];   // max 20, newest first
  count: number }                                                                      // pendingCount + rejected.length
```

`pending`: slips with status `pending` not created by the actor, only when the actor is an
approver (else `[]`, `pendingCount: 0`). `rejected`: slips with status `rejected` created by the
actor. No session: 401 `auth_required`. Tests (A4): approver sees others' pending, not own;
submitter sees own rejected with the reason; reader gets zeros; cap at 20 with the full
`pendingCount`.

### 4.3 `GET /declaration-lookup?q=`

`q` trimmed; shorter than 3 characters: `{ items: [] }`. Otherwise
`lookupDeclarations({ q, declarations, rows, timeline })` in `slipViews.ts`:

- A declaration row's number is `digits(row.so_tk_full ?? row.so_tk)`; its company is the first
  non-empty of `row.cong_ty`, `row.company`, `row.ten_cong_ty`, `row.doanh_nghiep`; MST is
  `digits(row.mst ?? row.ma_so_thue)`; raw staff is `row.nhan_vien ?? row.staff`; date is
  `row.date` (`'YYYY-MM-DD'`) when it matches that shape, else `''`; deleted is
  `Boolean(row.deleted_at)`.
- Match: when `digits(q)` has at least 3 digits, the number contains it or the MST contains it;
  otherwise, or in addition, the company contains `q` (compare lower-case without accents:
  `stripDiacritics` from `server-v4/src/legacy/legacy-normalizers.ts`).
- Order: date descending, then number. At most 10.
- Two numbers are "the same declaration" when both have at least 11 digits and their first 11
  digits are equal (the system keeps the first 11 digits as `so_tk`; the twelfth digit of
  `so_tk_full` is a suffix). Use one helper `sameDeclaration(a, b)` for the lookup, the company
  snapshot (3.5) and the duplicate checks (5.6, 4.6). `sameDeclaration` and
  `declarationFacts(row)` (the first bullet above, returning
  `{ soTk, company, mst, staffRaw, date, deleted }`) are exported from `slipRules.ts` and written
  in task A2 with these rows: `('106712345670','10671234567')` true; `('106712345670','106712345671')`
  true; `('10671234567','10671234568')` false; `('12345','12345')` false; `('1067-1234-5670',' 106712345670 ')` true.

```ts
{ items: { soTk: string; date: string; month: string; company: string; mst: string;
           staffRaw: string; staffName: string;      // canonical name at `date` (or today when no date), '' when unknown
           deleted: boolean;
           slips: { id; optionKey; fullLabel; staffName; status }[] }[] }   // live slips that reference it
```

Tests (A5): match by number part, by MST, by company without accents; fewer than 3 characters
gives none; a deleted row is returned with `deleted: true`; `staffName` resolves `Hà bé`; `slips`
lists a pending and an approved slip, not a rejected one; cap 10; 403 for a reader, 401 without
a session.

### 4.4 Settings

Unchanged routes. The page reads effective points from `types` of 4.1 (so a guest and a reader
see them) and saves through `PUT /settings` with a patch
`{ categories: { [category]: { defaultUnit } } }`, for licence options
`{ categories: { license_support: { licensePoints: { [code]: value } } } }`, for `support_misc`
`{ categories: { support_misc: { modeUnits: { dynamic: value } } } }`, for the extra unit
`{ categories: { tax_refund_customer: { extraUnitPoints: value } } }`. Auto-approve:
`{ autoApprove: { enabled } }`.

### 4.5 `POST /grades` (approver)

Body `{ month: 'YYYY-MM', entries: [{ staffName, category, grade: number | null }] }`, 1 to 300
entries. `planGradeEntries({ month, entries, rows, settings, timeline, today, actor })` in
`slipImport.ts` returns `{ ok: false, message }` or `{ ok: true, actions }`:

1. `month` as checks 3 and 4 of 3.2. Each entry: category in `GRADE_CATEGORIES` else
   "Dòng {n}: tiêu chí không hợp lệ."; staff known else "Dòng {n}: không tìm thấy nhân viên
   "{tên}" ở trang Tổ đội."; grade `null` or a valid grade else "Dòng {n}: mức đánh giá không hợp
   lệ."; the same person and category twice else "Dòng {n}: trùng với dòng {m}." (`n`, `m`
   count from 1). Any failure: HTTP 400 `invalid_request` with that message, nothing written.
2. Per entry, `live` = the live slip of that person, month, category:

| live | grade | Action |
|---|---|---|
| none | null | `skip` |
| none | value | `create` (status approved, history as row 1 of 3.3 but `statusDetail` = `Chấm điểm cả tổ`) |
| exists | same value and status approved | `skip` |
| exists | other value, or status pending | `update` (unitPoints and total = grade, status approved, history `update` with detail `Chấm điểm cả tổ`, plus `status.approved` when it was pending) |
| exists | null | `delete` (soft delete, as `deleteAdjustment`) |

The service applies the actions one after the other and returns
`{ created, updated, deleted, unchanged }`. Tests (A6): each row of the table; each validation
message; a submitter gets 403; nothing is written when one entry is invalid.

### 4.6 `POST /import/preview` and `POST /import/commit`

Body `{ rows: [{ row: number, staff, type, month, declarations, quantity, grade, extraQuantity, note }] }`,
every field except `row` an optional string as typed in Excel; 1 to 500 rows (more: 400
"File có quá 500 dòng. Tách thành nhiều file rồi nhập lại.").

`planImportRows({ rows, existing /* live rows */, settings, timeline, today, actor })` in
`slipImport.ts` returns for each row
`{ row, ok, message, staffName, fullLabel, totalPoints, fields /* SlipFields or null */ }`:

1. `type`: match, lower-case without accents and with single spaces, against every option's
   `fullLabel` and `optionKey`; no match: "Không nhận ra loại phiếu "{giá trị}"."
2. `month`: `mm/yyyy`, `m/yyyy` or `yyyy-mm`; anything else: "Tháng phải có dạng mm/yyyy."
3. `declarations`: split on `,`, `;`, whitespace and new lines.
4. `quantity`, `grade`, `extraQuantity`: empty means not given; otherwise `Number(value.replace(',', '.'))`.
5. `staff`: for a submitter an empty cell means themselves.
6. `resolveSlipFields(...)`; a thrown error becomes the row's `message`.
7. Duplicates, checked against `existing` and against earlier valid rows of the same file:
   - grade option with the same person, month, category: "{tên} đã có phiếu "{fullLabel}" của
     tháng {mm/yyyy}." or "Trùng với dòng {m} trong file."
   - quantity option where a live slip of the same category references the same declaration:
     "Tờ khai {số} đã có phiếu cùng loại ({đã duyệt | chờ duyệt})." or "Trùng với dòng {m} trong file."
8. Valid row: `message` is `'Hợp lệ'`, or `Tên "{giá trị}" được nhận là {tên chính}.` when the
   canonical name differs from the typed one (compare with `normalizeName`).

`preview` returns `{ rows, valid, invalid }`. `commit` runs the same plan again, creates the
valid rows through the same path as `createAdjustment` (status by 3.3; the `create` history
entry gets detail `Nhập từ Excel (dòng {n})` in front of the note, separated by `. ` when there
is a note) and returns `{ created, skipped: [{ row, message }] }`.

Tests (A7): each message above; a mixed file gives the right `valid`/`invalid`; the alias
message; a submitter with an empty staff cell; commit creates only valid rows and the status
follows the actor kind and auto-approve; 501 rows refused.

## 5. The page: `src/components/point-slips/`

Patterns to copy: `src/components/team-roster/` (page, API client, URL state, strip, toolbar,
right panel from the Radix dialog with `hideClose`, dialogs, copy file, Excel export). Primitives:
`Button` (`@/components/ui/button.tsx`), `Dialog*` (`@/components/ui/dialog`), `SearchField`
(`@/components/designSystem/shellPrimitives.tsx`), `Switch`, `Popover*`, `toast` from
`@/shared/toast` with `{ prefix: false }`, `useAppDialog` for the delete confirm.
No new dependency. No file over 400 lines: split instead.

| File | Role |
|---|---|
| `PointSlipsPage.jsx` | Default export `({ currentUser })`. Owns URL state, data, open panel or dialog, write helper. |
| `pointSlipsApi.js` | `createPointSlipsApi({ request = requestV4Json })`: `getPage(month)`, `getInbox()`, `lookupDeclarations(q)`, `create(intent)`, `update(id, intent, expectedVersion)`, `changeStatus(id, { status, reason, expectedVersion })`, `remove(id, expectedVersion)`, `saveGrades(body)`, `previewImport(rows)`, `commitImport(rows)`, `saveSettings(patch)`. |
| `usePointSlipsPage.js` | Loads `getPage(month)`; keeps the previous data while a new month loads (R9.3); `reload()`. Pattern `useTeamOverview.js`. |
| `pointSlipsCopy.js` | Every string of section 6, grouped; `fillCopy(template, vars)`. |
| `model/urlState.js` | Section 5.1. |
| `model/slipView.js` | Pure: `filterSlips`, `monthNumbers`, `formatPoints`, `monthLabel`, `shiftMonth`, `nearestEarlierMonth`, `staffTotalChange`. |
| `model/excel.js` | Pure: `IMPORT_HEADERS`, `sheetRowsToImportRows(rows)`, `buildTemplateSheets(types)`, `buildExportRows(items)`. |
| `SlipNumbersStrip.jsx`, `SlipToolbar.jsx`, `SlipTable.jsx` | Sections 5.2 to 5.4. |
| `SlipDetailPanel.jsx`, `SlipFormPanel.jsx` | Sections 5.5, 5.6. |
| `dialogs/RejectDialog.jsx`, `AutoApproveDialog.jsx`, `RatesDialog.jsx`, `GradeTeamDialog.jsx`, `ImportSlipsDialog.jsx` | Sections 5.5, 5.7, 5.8. |

Write helper of the page (one place, pattern `runCommand` of `TeamRosterPage.jsx`): await the
API call; on success `page.reload()`, `void refreshSharedKeys([KPI_ADJUSTMENTS_KEY])` (T2), and
tell the bell to reload (`window.dispatchEvent(new Event('kpi:point-slips-changed'))`); errors
are thrown to the panel or dialog, which shows `error.message` in an element with `role="alert"`.
No optimistic update, no local draft storage.

### 5.1 URL state (`model/urlState.js`)

Params (defaults are not written): `month` (`YYYY-MM`; default: none, meaning the server's
current month), `q`, `status` (`pending|approved|rejected`), `team`, `group` (group key of 2.1),
`staff` (canonical name), `mine` (`0` only when a submitter switched it off), `slip` (id of the
open detail panel), `new` (`1` opens the form; with `ref=<số tờ khai>` and `staff=<tên>` it is
pre-filled). `readPointSlipsUrlState(search)`, `writePointSlipsUrlState(patch)` as in
`team-roster/model/urlState.js`. The page listens to `popstate` and re-reads the state (the
shell dispatches it when the user clicks the active navigation item to reset the page).

Tests (`tests/pointSlipsUrlState.test.js`): defaults; each param round-trips; unknown status or
group falls back; other params of the URL (`tab`, `section`) are kept.

### 5.2 Month stepper and numbers (`SlipNumbersStrip.jsx`)

One strip with hairline dividers (kpi-ui-craft section 3; pattern `TeamNumbersStrip.jsx`):
`‹ Tháng 11/2026 ›` (two icon buttons, Lucide `ChevronLeft`/`ChevronRight`, `aria-label` from
copy; the next button is disabled on the current month), then "Phiếu trong tháng", "Chờ duyệt"
(a `<button>`; warning text colour; pressed state when the status filter is `pending`; clicking
toggles that filter), "Điểm cộng đã duyệt", "Điểm trừ đã duyệt" (destructive text colour),
"Cộng trừ ròng", and at the right end the link "Xem trong Báo cáo KPI"
(section 5.10). Numbers from `monthNumbers(items)`; points with `formatPoints`.

`formatPoints(n)`: sign `+` for positive, `−` (U+2212) for negative, none for zero;
`Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })` of the
absolute value. Examples: `1.5` gives `+1,5`; `-1.5` gives `−1,5`; `0` gives `0,0`;
`0.05` gives `+0,05`; `10` gives `+10,0`.

Below the strip, only when `autoApprove.enabled` and the viewer is not a guest: the auto-approve
line (warning surface, copy 6.2) with the button "Tắt duyệt tự động" for an approver.

### 5.3 Toolbar (`SlipToolbar.jsx`)

Left to right: search; three native `<select>` (status, team, group); the person chip when
`staff` is set (pattern: the chip in `mst-periods/MstToolbar.jsx`, `data-testid="slip-staff-chip"`);
"Chỉ phiếu của tôi" checkbox (submitter with `viewer.staffName` only; default on); spacer;
"Công cụ" (popover menu: "Nhập phiếu từ Excel" for writers, "Xuất Excel tháng này" for
everyone, "Mức điểm từng loại phiếu" for everyone, "Bật duyệt tự động"/"Tắt duyệt tự động" for
an approver); "Chấm điểm cả tổ" (approver; secondary); "Thêm phiếu" (writers; the only primary
button of the page). A submitter without `viewer.staffName` sees, instead of "Thêm phiếu", the
text of `no_linked_member` (copy 6.3) under the toolbar.

When rows are selected, a bulk bar appears between toolbar and table: "Đã chọn n phiếu chờ
duyệt", "Bỏ chọn", "Từ chối n phiếu", "Duyệt n phiếu".

### 5.4 Table (`SlipTable.jsx`)

`table-fixed` with a `<colgroup>`: checkbox 40 px (approver only), "Nhân viên" 190, "Loại phiếu"
230, "Tờ khai, công ty" flexible, "Điểm" 90 right-aligned `tabular-nums`, "Trạng thái" 110,
"Người tạo" 170. Rows 38 px, 13 to 14 px text, whole row clickable (opens the detail panel; the
first cell holds a real `<button>` with the person's name for keyboard users). Checkbox only on
rows with `can.decide`. Cells: person + team (muted, small); `fullLabel` (truncate, `title`);
first declaration number in monospace + "và n tờ khai khác" + company (muted), or, without a
declaration, for a grade slip "Mức {nhãn mức viết thường}" followed by the note, else the note
or "Không gắn tờ khai" (muted); points (`formatPoints`, destructive colour when negative);
status badge (text + colour: success, warning, destructive tokens); "{người tạo}, dd/mm/yyyy".
Sort: `updatedAt` newest first (as delivered). Paging with the existing `usePagination` hook and
`PageSizeControl` (25 rows default). Footer left: "n phiếu" or "n phiếu trong m phiếu của tháng".

States: first load without data: 6 skeleton rows of the final row height; error: the server
sentence + button "Tải lại"; empty month and filtered-empty: copy 6.2 (R1.4, R1.5). Guest: the
read-only line above the strip.

`filterSlips(items, state, viewer)`: month is already applied by the server; status, team, group
(via `types`), staff (exact canonical name), `mine` (`staffName === viewer.staffName`), `q`
(lower-case without accents, matched against staff name, `fullLabel`, references joined,
company, note).

### 5.5 Detail panel, approve, reject, delete (`SlipDetailPanel.jsx`, `RejectDialog.jsx`)

Right drawer (pattern `MemberPanel.jsx`, `hideClose`, one X). Content as the mockup: points and
status; how it was computed ("1 × −1,5 = −1,5 điểm"; grade: "Tốt (+5,0)"; with extra:
"1 × +2,0 + 3 × +0,5 = +3,5 điểm"); the reject reason (destructive surface) or the "not counted
yet" note for a waiting slip; fields; history, newest first, each line from copy 6.5. The
person's name is a button that sets the `staff` filter and closes the panel; each declaration
number is a link (section 5.10). Footer buttons follow `can`: `decide` gives "Duyệt phiếu"
(primary) and "Từ chối phiếu"; `edit` gives "Sửa phiếu" ("Sửa và gửi lại" for a submitter on a
rejected slip); `delete` gives "Xoá phiếu" (confirm through `useAppDialog().confirm` with
`variant: 'destructive'`, copy 6.4). Always send `expectedVersion: slip.version`. A 409 shows the
server's sentence and a "Tải lại" button.

`RejectDialog`: used for one slip and for the bulk bar; textarea required; the bulk action calls
`changeStatus` for each selected slip in sequence and reports "Đã từ chối n phiếu điểm." or, on
partial failure, "Đã từ chối n phiếu, m phiếu lỗi: {câu lỗi đầu tiên}". Bulk approve the same way.

### 5.6 Form panel (`SlipFormPanel.jsx`)

Right drawer, title "Thêm phiếu điểm" or "Sửa phiếu điểm". Fields in this order (mockup):

1. "Phiếu này về việc gì?": five toggle buttons (groups); then radio list of the group's
   options, each with its points text at the right ("−1,5 mỗi lần", "chấm mức").
2. "Tờ khai liên quan" (quantity options only; "(không bắt buộc)" when not `needsDeclaration`):
   search input, debounce 300 ms, at least 3 characters, calls `lookupDeclarations`; results
   list (number, date, company, "phụ trách {tên}"; a deleted declaration adds "đã xoá khỏi danh
   sách"); picked declarations as cards with an X. Picking the first declaration sets the person
   (approver only, when `staffName` is not empty) and the month (`month` of the hit, when not
   empty and not after the current month). No result: the line "Không tìm thấy tờ khai nào." and,
   when the query has 11 or 12 digits, the button "Dùng số này" (T14) that adds the number with
   the note "Chưa có trong hệ thống". A picked declaration whose `slips` has an entry with the
   same `optionKey` shows the duplicate warning (R3.6).
3. "Nhân viên": native `<select>` of `people` (active first; inactive with "(đã nghỉ)");
   disabled and fixed to `viewer.staffName` for a submitter. Under it the team line.
4. "Tháng tính điểm": `<input type="month">`, `max` = current month.
5. Grade option: "Mức đánh giá" select. Quantity option without a picked declaration: "Số lượng"
   number input (integer, min 1). `hasExtra`: "Số tờ khai bổ sung" number input (min 0).
6. `viewer.canOverridePoints` only: a text button "Nhập số điểm khác" that reveals a number
   input "Số điểm của phiếu"; when filled it is sent as `totalPoints`.
7. "Ghi chú" textarea; the label adds "(bắt buộc với phiếu trừ điểm và Hỗ trợ khác)" when the
   preview total is negative or the option is `noteAlways`.
8. Preview box: "n tờ khai × ±u" or "n lần × ±u" (not for grades), the total, and the change of
   the person's approved total of that month: `staffTotalChange(items, staffName, month, slipId, total)`
   gives `{ before, after }`; the sentence ends "sau khi phiếu được duyệt." when the slip will
   wait (submitter and auto-approve off). The preview uses `computeSlipPoints` with `types`
   (build a `settings`-like lookup from `types`, or pass `unit`/`extraUnit` directly through a
   small adapter in `slipView.js`); when the month in the form differs from the page's month the
   "before" total is unknown: show only the slip's points.
9. Footer: primary "Lưu phiếu" (approver, or submitter while auto-approve is on) or "Gửi duyệt";
   "Huỷ"; the hint of copy 6.3. Submit stays enabled; it shows "Đang lưu…" while the request
   runs; the server's sentence appears in the `role="alert"` box and focus moves to it. Client
   checks before the request (same sentences as 3.2): type chosen, person chosen, declaration
   when needed, note when needed.

Closing with unsaved input asks "Bỏ phiếu đang nhập?" through `useAppDialog().confirm`.
After a successful save: close, toast (copy 6.3), and when the slip's month differs from the
page's month, switch the page to that month.

### 5.7 "Công cụ": rates, auto-approve, Excel (`RatesDialog.jsx`, `AutoApproveDialog.jsx`, `ImportSlipsDialog.jsx`)

- `RatesDialog`: table of `types` (fullLabel, points: "±u mỗi lần", grades "Từ −10 đến +10",
  `tax_refund_customer` also "+0,5 mỗi tờ khai bổ sung"). For an approver each quantity row has
  a number input (step 0.05); "Lưu mức điểm" sends one `PUT /settings` patch of the changed rows
  (4.4), then reloads the page data. Sentence under the table: copy 6.6.
- `AutoApproveDialog`: confirm dialog for both directions (copy 6.6); saves `{ autoApprove: { enabled } }`.
- Export: `loadXlsx()`, one sheet "Phiếu điểm" from `buildExportRows(filtered items)` with the
  columns of copy 6.7; file name `phieu-diem-YYYY-MM.xlsx`. Pattern: `handleExportExcel` in
  `TeamRosterPage.jsx`.
- Import (`ImportSlipsDialog`, three steps as the mockup): step 1 explains, "Tải file mẫu"
  (`buildTemplateSheets(types)`: sheet "Phiếu điểm" with the header row of 6.7 and two example
  rows, sheet "Loại phiếu" listing every `fullLabel` with its points), "Chọn file Excel"
  (`<input type="file" accept=".xlsx,.xls">`); step 2 reads the first sheet with
  `XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' })`, maps columns by
  header text (accent- and case-insensitive; unknown columns ignored; missing "Loại phiếu" or
  "Nhân viên" column: error of 6.7), drops empty rows, numbers rows as in Excel (header is row
  1), calls `previewImport`, shows the table (row, person, type, declaration, points, result) and
  the counts; step 3 "Nhập n dòng hợp lệ" calls `commitImport` with the same rows and shows the
  toast of 6.7. With zero valid rows the button is disabled.

### 5.8 "Chấm điểm cả tổ" (`GradeTeamDialog.jsx`)

Wide dialog (max 900 px). Team select (default: the toolbar's team filter, else the first team);
the month is the page's month. Rows: `people` of that team with `active: true`, plus anyone who
already has a grade slip of that team in the month. Columns: the three criteria, each cell a
native select "Chưa chấm" + the grades ("Tốt (+5,0)"); last column the row total. A cell that
differs from the stored state gets the accent border. Button "Đặt mọi ô chưa chấm thành Tốt".
Footer: "x phiếu mới, y phiếu sửa, z phiếu xoá" and the save button "Lưu n thay đổi" (disabled
and "Chưa có thay đổi" at zero). Save sends only changed cells to `POST /grades`. After success:
toast, close, set the filters `group=attitude`, `team=<tổ>`.

### 5.9 The bell (`src/components/NotificationCenter.tsx`)

Smallest change that works; the component's redesign is task 3.8 of ui-refresh-2026.

- New hook `src/components/point-slips/usePointSlipInbox.js`: when a user is logged in, calls
  `getInbox()` on mount, on the window event `kpi:point-slips-changed`, and every 60 s while the
  document is visible; returns `{ pending, rejected, count }`; errors are swallowed (count 0).
- In `NotificationCenter`: add `count` to the unread badge; above the event list render a block
  titled "Điểm cộng trừ" when `count > 0`: for an approver one line per waiting slip (copy 6.8),
  for a creator one line per rejected slip with the reason; each line is a link
  `?tab=adjustments&month=<month>&slip=<id>` (plain `<a>`; the shell resolves the tab from the
  URL). More than 5 lines: show 5 and the link "Xem tất cả n phiếu chờ duyệt"
  (`?tab=adjustments&status=pending`). Use `--ds-*` token classes in the new block only; do not
  restyle the rest of the file.
- Find out how `NotificationCenter` knows the user (props or a hook) before wiring; do not call
  `/inbox` when nobody is logged in.

### 5.10 Links (R7)

- Declaration number on a slip: `?tab=import&importTab=list&q=<số tờ khai>`. The list has no
  search param today. Add a one-shot param: in
  `src/components/dataImporter/useDataImporterContainerProps.js` the state
  `const [query, setQuery] = useState("")` gets its initial value from the URL param `q`
  (pattern: `filterNoStaff` in `useDataImporterSessionController.js`), and a mount effect removes
  `q` from the URL with `history.replaceState` so that it does not come back on reload. First
  follow `query` to the search box of the declarations list to confirm it is the list's search
  text; if it is not, stop and ask (rule 5).
- "Xem trong Báo cáo KPI": `?tab=reports&view=adjustments`. The report keeps its period in the
  user's preferences (`useReportViewerPreferences`), not in the URL, so the link cannot set the
  month. Do not add that.
- `ReportAdjustmentsView.jsx` line "Mở trang Điểm cộng trừ": `href` becomes
  `?tab=adjustments&month=<YYYY-MM>` when the report period lies inside one month, else stays
  `?tab=adjustments`. The component needs the period: pass it as a prop from `ReportViewer.tsx`
  (`report.range`, which `ReportViewer.tsx` already passes to another view as `reportRange`).
- `team-roster/MemberPanel.jsx`: under the month lines add the link "Xem phiếu điểm"
  (`?tab=adjustments&staff=<tên chính>`), same class as the panel's other links.

## 6. Copy (exact; `{...}` are variables)

### 6.1 Names

Page: "Điểm cộng trừ". One row: "phiếu điểm". Statuses: "Chờ duyệt", "Đã duyệt", "Từ chối".
Group and option labels: section 2.1. Month label: "Tháng {m}/{yyyy}" (no leading zero).

### 6.2 Strip, toolbar, table

- Stepper `aria-label`: "Tháng trước", "Tháng sau".
- Numbers: "Phiếu trong tháng", "Chờ duyệt" (`aria-label`: "Lọc {n} phiếu chờ duyệt"),
  "Điểm cộng đã duyệt", "Điểm trừ đã duyệt", "Cộng trừ ròng".
- Link: "Xem trong Báo cáo KPI".
- Auto-approve line: "Duyệt tự động đang bật ({người bật}, {dd/mm/yyyy hh:mm}): phiếu nhân viên
  tự đề xuất có hiệu lực ngay, không qua bước duyệt." Button: "Tắt duyệt tự động".
- Read-only line (guest): "Bạn đang xem ở chế độ chỉ đọc. Đăng nhập để thêm hoặc duyệt phiếu điểm."
- Search placeholder and label: "Tìm nhân viên, số tờ khai, công ty…".
- Selects: "Mọi trạng thái", "Mọi tổ", "Mọi loại phiếu"; `aria-label`: "Lọc theo trạng thái",
  "Lọc theo tổ", "Lọc theo loại phiếu".
- Chip: "Nhân viên: {tên}"; X `aria-label`: "Bỏ lọc nhân viên {tên}".
- "Chỉ phiếu của tôi". "Công cụ". "Chấm điểm cả tổ". "Thêm phiếu".
- Menu: "Nhập phiếu từ Excel", "Xuất Excel tháng này", "Mức điểm từng loại phiếu",
  "Bật duyệt tự động", "Tắt duyệt tự động".
- Bulk bar: "Đã chọn {n} phiếu chờ duyệt", "Bỏ chọn", "Từ chối {n} phiếu", "Duyệt {n} phiếu".
  Toasts: "Đã duyệt {n} phiếu điểm.", "Đã từ chối {n} phiếu điểm.",
  "Đã duyệt {n} phiếu, {m} phiếu lỗi: {câu lỗi}", "Đã từ chối {n} phiếu, {m} phiếu lỗi: {câu lỗi}".
- Table headers: "Nhân viên", "Loại phiếu", "Tờ khai, công ty", "Điểm", "Trạng thái", "Người tạo".
  Select-all `aria-label`: "Chọn tất cả phiếu chờ duyệt đang hiện"; row: "Chọn phiếu của {tên}".
- Cells: "và {n} tờ khai khác", "Không gắn tờ khai", "Mức {nhãn mức viết thường}".
- Footer: "{n} phiếu", "{n} phiếu trong {m} phiếu của tháng".
- Empty month: "{Tháng m/yyyy} chưa có phiếu điểm nào." Buttons: "Thêm phiếu",
  "Xem {Tháng m/yyyy} ({n} phiếu)".
- Filtered empty: "Không có phiếu nào khớp bộ lọc." Button: "Xoá bộ lọc".
- Loading: "Đang tải…". Load error button: "Tải lại".

### 6.3 Form

- Titles: "Thêm phiếu điểm", "Sửa phiếu điểm".
- "Phiếu này về việc gì?"; before a type is chosen: "Chọn loại việc ở trên để tiếp tục."
- Option points: "{±u} mỗi lần"; grades: "chấm mức".
- "Tờ khai liên quan", "Tờ khai liên quan (không bắt buộc)"; placeholder "Gõ số tờ khai, MST
  hoặc tên công ty…"; result line 2: "{công ty}, phụ trách {tên}"; "đã xoá khỏi danh sách";
  "Không tìm thấy tờ khai nào."; "Dùng số này"; "Chưa có trong hệ thống";
  card: "{công ty} (MST {mst})", "Người phụ trách trên tờ khai: {tên trên tờ khai} = {tên chính}"
  (only the raw name when the roster does not know it); remove `aria-label`: "Bỏ tờ khai {số}".
- Duplicate warning: "Tờ khai này đã có phiếu cùng loại của {tên} ({đã duyệt | chờ duyệt}).
  Kiểm tra để không cộng trừ hai lần."
- "Nhân viên"; first option "Chọn nhân viên…"; suffix "(đã nghỉ)"; team line: "Tổ: {tổ}, lấy tự
  động từ trang Tổ đội theo tháng tính điểm."; without a team: "Chưa thuộc tổ nào trong tháng này."
- "Tháng tính điểm"; hint after picking a declaration: "Lấy theo ngày của tờ khai đầu tiên. Đổi
  được nếu cần."
- "Mức đánh giá"; grade option text: "{nhãn} ({±điểm})", labels "Rất tốt", "Tốt", "Trung bình",
  "Yếu", "Kém". "Số lượng". "Số tờ khai bổ sung". "Nhập số điểm khác". "Số điểm của phiếu".
- "Ghi chú"; "Ghi chú (bắt buộc với phiếu trừ điểm và Hỗ trợ khác)"; placeholder "Ví dụ: khai
  sai mã loại hình, phải huỷ khai lại…".
- Preview: "{n} tờ khai × {±u}", "{n} lần × {±u}", "+ {n} tờ khai bổ sung × {±u}", "{±tổng} điểm",
  "Điểm cộng trừ tháng {m}/{yyyy} của {tên}: {±trước} thành {±sau}." and the same sentence ending
  " thành {±sau} sau khi phiếu được duyệt."
- Buttons: "Lưu phiếu", "Gửi duyệt", "Huỷ", "Đang lưu…".
- Hints: "Phiếu do người duyệt nhập có hiệu lực ngay." / "Duyệt tự động đang bật: phiếu có hiệu
  lực ngay." / "Phiếu được tính vào KPI sau khi được duyệt."
- Client checks: the sentences of 3.2 rows 2 ("Chọn loại phiếu." in the form), 7, 11, 15.
- Not linked (submitter): the sentence of 3.2 row 5.
- Discard: "Bỏ phiếu đang nhập?" / "Nội dung đã nhập sẽ mất." / "Bỏ phiếu" / "Nhập tiếp".
- Toasts: "Đã lưu phiếu điểm, có hiệu lực ngay." / "Đã gửi phiếu điểm, chờ duyệt." /
  "Đã lưu chỉnh sửa phiếu điểm."

### 6.4 Detail panel

- Title "Phiếu điểm"; close `aria-label` "Đóng".
- Waiting note: "Phiếu chưa được tính vào KPI cho tới khi được duyệt."
- Reject box: "Lý do từ chối: {lý do}".
- Section titles: "Nội dung", "Lịch sử". Labels: "Loại phiếu", "Nhân viên", "Tổ", "Tháng tính
  điểm", "Tờ khai", "Ghi chú"; team hint "(theo trang Tổ đội, tại tháng tính điểm)"; empty note
  "Không có"; "Không gắn tờ khai".
- Buttons: "Duyệt phiếu", "Từ chối phiếu", "Sửa phiếu", "Sửa và gửi lại", "Xoá phiếu".
- Delete confirm: title "Xoá phiếu điểm này?"; body "{fullLabel} của {tên}, {±điểm} điểm. Phiếu
  đã xoá vẫn được lưu trong nhật ký." with, for an approved slip, the extra sentence "Điểm KPI
  tháng {m}/{yyyy} của {tên} sẽ thay đổi." before the last one; buttons "Xoá phiếu", "Không xoá".
- Toasts: "Đã duyệt phiếu điểm.", "Đã từ chối phiếu điểm.", "Đã xoá phiếu điểm."
- Reject dialog: title "Từ chối phiếu điểm" / "Từ chối {n} phiếu"; text "Người tạo sẽ nhận thông
  báo kèm lý do này và có thể sửa rồi gửi lại."; label "Lý do từ chối"; placeholder "Ví dụ: chưa
  ghi số tờ khai…"; error: the `reason_required` sentence; buttons "Từ chối phiếu", "Quay lại".

### 6.5 History lines (built from `action`, `actor`, `detail` of a history entry)

| action | Line |
|---|---|
| `create` | "{actor} tạo phiếu" |
| `update` | "{actor} sửa phiếu" |
| `status.approved` with detail starting "Duyệt tự động" | "{detail}" |
| `status.approved` with detail "Người duyệt nhập, có hiệu lực ngay", "Người duyệt sửa, có hiệu lực ngay" or "Chấm điểm cả tổ" | "{actor}: {detail viết thường chữ đầu}" |
| `status.approved` otherwise | "{actor} duyệt" |
| `status.rejected` | "{actor} từ chối: {detail}" |
| `status.pending` | "{actor} gửi lại" |
| anything else | "{actor}: {action}" |

Under each line the time "dd/mm/yyyy hh:mm" (`Intl.DateTimeFormat('vi-VN', ...)`, 24 h).
A `create` entry whose detail starts with "Nhập từ Excel" shows "{actor} nhập từ Excel".

### 6.6 Rates and auto-approve

- Rates title "Mức điểm từng loại phiếu"; text "Mức mặc định khi thêm phiếu. Thay đổi chỉ áp
  dụng cho phiếu tạo sau đó; phiếu đã có giữ nguyên điểm."; cells "{±u} mỗi lần", "Từ −10 đến
  +10", "{±u} mỗi tờ khai bổ sung"; buttons "Lưu mức điểm", "Đóng"; toast "Đã lưu mức điểm."
- Turn on: title "Bật duyệt tự động?"; text "Từ lúc bật, phiếu nhân viên tự đề xuất có hiệu lực
  ngay và được tính vào KPI mà không cần ai duyệt. Các phiếu đang chờ duyệt không đổi: vẫn cần
  duyệt từng phiếu."; buttons "Bật duyệt tự động", "Không bật"; toast "Đã bật duyệt tự động."
- Turn off: title "Tắt duyệt tự động?"; text "Từ lúc tắt, phiếu nhân viên tự đề xuất sẽ ở trạng
  thái chờ duyệt. Các phiếu đã được duyệt tự động trước đó giữ nguyên."; buttons "Tắt duyệt tự
  động", "Không tắt"; toast "Đã tắt duyệt tự động."

### 6.7 Excel

- Columns (template, import, export share the first eight): "Nhân viên", "Loại phiếu", "Tháng",
  "Số tờ khai", "Số lượng", "Mức đánh giá", "Số tờ khai bổ sung", "Ghi chú". Export adds:
  "Tổ", "Công ty", "Điểm", "Trạng thái", "Người tạo", "Ngày tạo".
- Dialog title "Nhập phiếu điểm từ Excel"; step 1: "Mỗi dòng trong file là một phiếu: nhân viên,
  loại phiếu, tháng, số tờ khai (nếu có), số lượng, ghi chú." / "Hệ thống kiểm tra từng dòng và
  cho xem trước. Chưa có gì được lưu cho tới khi bạn bấm nhập."; buttons "Tải file mẫu", "Chọn
  file Excel", "Đóng".
- Step 2 summary: "{tên file}: {n} dòng, {a} hợp lệ, {b} lỗi. Dòng lỗi sẽ bị bỏ qua; sửa trong
  file rồi nhập lại riêng các dòng đó."; headers "Dòng", "Nhân viên", "Loại phiếu", "Tờ khai",
  "Điểm", "Kết quả kiểm tra"; row results "Hợp lệ" or "Lỗi: {câu của máy chủ}"; buttons "Chọn
  file khác", "Nhập {a} dòng hợp lệ"; hints as 6.3 hints.
- File errors: "File không có cột "Nhân viên" hoặc "Loại phiếu". Tải file mẫu để xem đúng tên
  cột." / "File không có dòng dữ liệu nào." / "Không đọc được file. Chọn file Excel (.xlsx)."
- Toasts: "Đã nhập {a} phiếu điểm từ Excel, bỏ qua {b} dòng lỗi." (without the second part when
  `b` is 0); "Đã xuất {n} phiếu của {Tháng m/yyyy} ra Excel."

### 6.8 Grade dialog and bell

- Title "Chấm điểm thái độ cho cả tổ"; "Tổ"; "{Tháng m/yyyy}, {n} nhân viên đang thuộc tổ trong
  tháng"; "Đặt mọi ô chưa chấm thành Tốt"; headers "Nhân viên", the three criteria, "Tổng";
  "Chưa chấm"; hint "Ô có viền vàng là ô vừa đổi. Ô đã chấm từ trước hiện sẵn mức cũ; đổi mức sẽ
  sửa phiếu cũ, không tạo phiếu trùng."; summary "{x} phiếu mới, {y} phiếu sửa, {z} phiếu xoá";
  buttons "Lưu {n} thay đổi", "Chưa có thay đổi", "Huỷ"; toast "Đã lưu {n} thay đổi cho {tổ}."
- Bell block title "Điểm cộng trừ"; waiting: "{người tạo} gửi phiếu {fullLabel} cho {tên}
  ({±điểm} điểm), chờ bạn duyệt."; rejected: "Phiếu {fullLabel} của bạn bị từ chối: {lý do}";
  link text "Mở phiếu"; "Xem tất cả {n} phiếu chờ duyệt".
- Member panel link (Tổ đội): "Xem phiếu điểm".

## 7. Acceptance and speed scripts (tasks B1, D1)

### 7.1 `.cutover/accept-point-slips-api.mjs` (pattern: `.cutover/accept-team-roster-api.mjs`, helpers in `.cutover/accept-save-paths-lib.mjs`)

Runs against the test stack (API 5001). Prints one line per check and at the end
`{ ok: true|false, pass, fail }`; counts rows of `kpi_adjustments` (with and without
`deleted_at`) before and after and requires the live count to be equal; every slip it creates
has a note starting with `ACCEPT` and is deleted at the end (deleted rows stay as soft-deleted
rows: print how many). It needs two accounts: the admin (password from `.env.cutover.local`,
never printed) and one account of role Nhân viên linked to a roster person; create that account
through the auth API at the start and delete it at the end if the test stack has none (look at
how `accept-team-roster-api.mjs` logs in; if an account cannot be created by script, stop and
ask Lan, rule 5). Restore the auto-approve setting to its starting value.

Phases: (1) guards: list and page without session per public-viewer switch; (2) page payload
shape and `viewer.kind` for both accounts; (3) approver create per group, statuses and points of
2.3; (4) staff create for self pending, for another person 403, body `status`/`unitPoints`
ignored; (5) auto-approve on and off; (6) reject needs reason, edit and resend, approve; (7)
duplicate grade 409; (8) `/grades` create, update, delete, unchanged; (9) import preview and
commit with a mixed file; (10) lookup and inbox; (11) cleanup and counts. Run it twice in a row.

### 7.2 `.cutover/measure-point-slips.mjs`

Playwright, 1 worker, production build served as in `.cutover/run-ui.ps1`, logged in as admin.
Five runs: open `/?tab=reports`, wait for network idle, click the navigation item "Điểm cộng
trừ", measure the time until the first `tbody tr` of the slip table is visible, and record every
`/api/` request made after the click. Print the five times, the median, the size of the
`/page` response, and fail when: median over 1 000 ms; a request to
`/shared-sync/storage/decl_rows_v1`, `mst_rows_v2` or `team_roster_v1` was made; more than one
`/kpi-adjustments/page` request per open. The shell's own requests (session, notifications,
bootstrap) are listed but do not fail the run.

## 8. Go-live notes (for `progress.md` at D3)

No migration. Behaviour that changes for people the day it ships: a slip entered by a Trưởng
nhóm, Quản lý or Quản trị viên is approved at once; Nhân viên can only propose for themselves
and need their account linked to a person on page "Tổ đội" (check every Nhân viên account before
go-live: `Tài khoản` page, column of the linked person); a rejection needs a reason; the old
address `?tab=adjustments` still opens the page.
