# Thiết kế — Cutover ghi production v4 sang PostgreSQL

## Mục tiêu và ranh giới

Thiết kế này xác định cơ chế và bằng chứng để chuyển **ghi production v4** từ SQLite sang PostgreSQL theo từng nhóm rollout, có thể dừng và hoàn nguyên có kiểm soát. PostgreSQL production **chưa được giả định là đã tồn tại, đã được provision, có schema, có dữ liệu, hoặc đã được runtime v4 sử dụng**. Mọi quyết định promotion chỉ dựa trên bằng chứng mới được thu thập tại Môi trường đích sau khi kế hoạch hiện tại bắt đầu.

Phạm vi bao gồm inventory/commit baseline, provisioning PostgreSQL, migration/schema, backfill và đối soát, dual-write bake, chuyển route, guard declaration/importer, quan sát, rollback, cô lập V3 và fresh approval gate. Không bao gồm tự động tạo hạ tầng cloud, sao chép bí mật, hay retirement SQLite ngay khi promotion đầu tiên thành công.

## Nguyên tắc an toàn

- **Evidence trước route:** một nhóm không thể chuyển sang PostgreSQL nếu fresh gate không đủ và không `ready`.
- **Phân tách control plane/data plane:** control plane lưu plan, bằng chứng, policy, route transition và health; data plane xử lý request ghi thực tế.
- **Một source chính cho mỗi group:** dual-write chỉ là pha quan sát. Khi group được promote, PostgreSQL là đích ghi chính; sau cutover cuối, không có fallback SQLite âm thầm.
- **Rollback là route có audit, không phải copy ngược:** rollback chỉ đưa traffic về route đã xác nhận gần nhất khi SQLite còn được duy trì như một recovery source. Không ghi đè PostgreSQL hoặc thực hiện backfill ngược tự động.
- **Declaration là nhóm đặc biệt:** chỉ promotion khi cả policy đã phê duyệt và importer `block-migrated` đã được chứng minh hoạt động.
- **Không log secret:** artifact chỉ lưu secret reference/secret version hoặc fingerprint một chiều; không lưu URL có password, token hay chuỗi kết nối đầy đủ.

## Inventory commit và chiến lược tách commit trước cutover

### Quy trình baseline

Trước bất kỳ thao tác môi trường nào, tạo `Cutover Commit Inventory` từ worktree hiện tại. Mỗi mục có: path, Git status, functional scope, owner, quyết định `include`/`exclude`/`defer`, lý do, test/gate liên quan và commit mục tiêu. Hai file bị loại trừ tuyệt đối khỏi functional commits là `data/storage.sqlite` và `backend-v4-start.log`.

Tách commit theo scope có thể rollback độc lập, theo thứ tự:

1. **Baseline/gate documentation:** inventory, policy, runbook và verifier không đổi runtime.
2. **Cutover control plane:** contracts cho plan, evidence, group routing, health và audit.
3. **PostgreSQL readiness:** secret-bound config, probes, schema/migration integration.
4. **Data migration/reconciliation:** manifest, backfill adapter và reconciliation evidence.
5. **Dual-write/rollout:** router, telemetry, threshold evaluator, declaration guard và rollback path.
6. **Tests/gates:** unit, property, integration smoke và release verification.

Mỗi commit chỉ stage bằng path hoặc hunk tường minh; manifest stage phải được lưu cùng evidence. Trước commit, chạy `git diff --check` trên tập được stage. Lỗi whitespace chặn commit cho đến khi inventory đánh dấu đã xử lý hoặc file/hunk lỗi bị loại trừ. Không dùng staging diện rộng.

### Hành động code so với hành động operator

| Loại | Thay đổi code | Hành động môi trường/operator |
|---|---|---|
| Commit baseline | Verifier/manifest (nếu chưa có) | Lập inventory, stage theo path/hunk, review và phê duyệt commit |
| PostgreSQL | Probe config, secret-reference contract | Chọn provider/region, tạo database, TLS, network allowlist, backup/restore policy, roles |
| Schema | Wiring migration engine, schema-version reader | Chạy migration với account migration, lưu output và xác nhận version |
| Data | Manifest/backfill/reconciliation adapters | Freeze/offline window nếu cần, snapshot SQLite read-only, chạy backfill và review differences |
| Rollout | Group router, dual-write journal, health evaluator, guard | Chọn group/threshold/bake duration, bật flags, quan sát, phê duyệt promotion/rollback |
| V3 isolation | Evidence collector/comparator | Cung cấp identifiers đã redaction của endpoint, secret and data set của V3 và target |

Không thực hiện code change, commit, provisioning hay thao tác production trong design phase này.

## Kiến trúc đề xuất

### Các lớp

1. **Cutover control plane**
   - `CutoverPlan`: `planId`, `targetEnvironmentId`, `startedAt`, operator owner, rollback policy version và danh sách rollout group.
   - `EvidenceLedger`: evidence bất biến, có `evidenceId`, `planId`, `kind`, `targetEnvironmentId`, `collectedAt`, `status`, redacted payload/fingerprint và correlation ID.
   - `FreshGateEvaluator`: kiểm tra completeness, target match, freshness (`collectedAt > plan.startedAt`) và không có evidence `blocked`/`degraded`.
   - `RolloutStateMachine`: nguồn sự thật duy nhất cho route/health mỗi group.

2. **Data plane runtime**
   - `WriteRouter`: nhận request đã có correlation ID, resolve group và route, gọi adapter đích; không tự đổi route.
   - `DualWriteCoordinator`: chỉ hoạt động trong pha bake, gửi kết quả từng đích vào journal/metric pipeline; không tự promotion.
   - Store adapters: implementations SQLite/PostgreSQL hiện hữu, được inject theo route.
   - `DeclarationMigrationGuard`: chặn importer có marker `migrated` trước khi SQLite store bị gọi.

3. **Operations plane**
   - Provision/schema/migration probes.
   - Data manifest, backfill runner và reconciliation reporter.
   - Dashboard/alerts/read-only audit export.
   - Runbook promotion, rollback và retirement.

### State machine và rollout groups

Mỗi rollout group có state độc lập. Nhóm ban đầu phải nhỏ, ít phụ thuộc, dễ quan sát; declaration/importer là group riêng và chỉ được mở sau cùng. Ví dụ group phải do plan khai báo, không hard-code: `auth`, `teams`, `hq-agencies`, `kpi-rules`, `kpi-adjustments`, `reporting-projections`, `declarations`, `declaration-importer`.

| State | Điều kiện vào | Route ghi chính | Điều kiện ra / hành động |
|---|---|---|---|
| `planned` | Plan tạo, chưa có evidence | SQLite hiện hành | Hoàn thành provisioning/schema/backfill/reconciliation |
| `backfill-verified` | Data scope sạch | SQLite hiện hành | Bật dual-write cho group đủ điều kiện |
| `dual-write-baking` | Fresh gate nền hợp lệ | SQLite primary + PostgreSQL shadow | Thu thập journal/metric trong toàn bộ bake window |
| `promotion-ready` | Bake pass; declaration có guard/policy nếu áp dụng | SQLite primary | Operator có thẩm quyền phê duyệt route transition |
| `postgres-primary` | Transition được audit | PostgreSQL | Theo dõi health; promotion group tiếp theo hoặc rollback |
| `rollback-active` | Operator rollback | Route confirmed gần nhất | Giữ `degraded`; tạo fresh evidence mới trước mở lại |
| `retirement-ready` | Tất cả group Postgres primary, ổn định đủ retention window | PostgreSQL | Review final no-fallback gate |
| `final-postgres-only` | Final gate pass | PostgreSQL duy nhất | Không có SQLite fallback runtime |

`blocked` và `degraded` là health overlays có thể áp lên state. `blocked` ngăn migration/promotion; `degraded` ngăn mở rộng nhưng cho phép vận hành rollback theo runbook.

### Quy tắc transition

- `planned → backfill-verified`: provisioning, schema và reconciliation evidence đều pass.
- `backfill-verified → dual-write-baking`: group có data scope đã backfill; request correlation và telemetry pipeline đã smoke-test.
- `dual-write-baking → promotion-ready`: full bake duration hoàn tất và error rate, latency, mismatch, queue length đều trong ngưỡng.
- `promotion-ready → postgres-primary`: fresh gate toàn môi trường pass; transition audit có old/new route, approver, time và group.
- Với declaration/importer, transition trên còn yêu cầu policy version approved và guard `block-migrated` active được chứng minh.
- `postgres-primary → rollback-active`: chỉ qua operator command có reason và target là route `confirmed` mới nhất; transition ghi audit trước/sau.
- `postgres-primary → final-postgres-only`: chỉ sau final no-fallback gate, backup/restore drill và rollback-retention policy được phê duyệt.

## Thành phần hiện có để tái sử dụng và gap cần lấp

| Thành phần hiện có | Vai trò tái sử dụng | Giới hạn/gap cần thiết kế bổ sung |
|---|---|---|
| `apps/api/src/apiRuntimeConfig.js` | Đã parse `KPI_API_PERSISTENCE_MODE`, `KPI_API_POSTGRES_URL`, `KPI_API_POSTGRES_LEGACY_SQLITE_FALLBACK`, `KPI_API_IMPORTER_COMPAT_GUARD_MODE`; mode hợp lệ là `sqlite-dual-write` và `postgres`. | Cần source-of-truth group route, safe config validation, config identity redaction và evidence collector; tên `sqlite-dual-write` không tự chứng minh dual-write thực tế cho mọi write path. |
| `apps/api/src/startApiServer.js` | Đã tạo runtime persistence và chặn `postgres` khi thiếu URL. | Cần startup/readiness probe và expose health/evidence thay vì chỉ dựa config parse. |
| `server-v4/src/persistence/runtimePersistence.ts` | Đã ghép `PostgresAuthStore`, `PostgresKpiAdjustmentsStore`, `PostgresDeclarationsStore`, `PostgresDeclarationsImportJobStore`, `PostgresHqAgenciesStore`, `PostgresKpiRulesStore`, `PostgresTeamsStore`, readers và PostgreSQL reporting projection persistence. | Hiện chọn một composition runtime theo mode toàn cục; cần group-aware router/coordinator để dual-write, staged promotion và audit per group. Không giả định mọi store/write operation đã được dual-write coverage. |
| `server-v4/src/migration/migrationEngine.ts` | `createMigrationEngine` và `createPostgresMigrationAdapter` đã có validate checksum/duplicate, version order, transaction, metadata `_migrations`, rollback migration gần nhất. | Cần runtime-required schema inventory, schema-version comparison, migration evidence persistence và operator integration. |
| `server-v4/src/migration/dataMigrator.ts` | `createDataMigrator` có SQLite read-only dependency, checkpoint PostgreSQL, transaction, table-level count/checksum verification và rollback bảng đã migrate trong run. | Chỉ dùng như nền tảng có kiểm soát: generic migration hiện drop/recreate destination table và yêu cầu offline. Cutover cần manifest allowlist, mapping schema nghiệp vụ, idempotency/locking, batch evidence và reconciliation theo key/field; không dùng generic drop-table flow trực tiếp trên database target production mà không có phê duyệt. |
| PostgreSQL stores/readers/projections | Reuse tại data plane khi group dùng PostgreSQL primary. | Cần inventory coverage theo write operation; path chưa có PostgreSQL parity phải `blocked`, không route qua fallback ngầm. |

## PostgreSQL provisioning và secret boundary

### Operator-owned provisioning

Operator chọn Môi trường đích và cung cấp một record provisioning đã redaction: endpoint identity (host/port/db name hoặc provider resource ID), PostgreSQL version, region, owner, capacity, backup retention/RPO/RTO, encrypted-in-transit status, network restriction và connection test result. Không ghi endpoint secret vào source control.

Tạo tối thiểu các principal tách biệt:

- **migration principal:** chỉ quyền schema cần thiết trong maintenance window;
- **runtime principal:** chỉ CRUD/execute cần cho v4 schema, không tạo role/database;
- **read-only reconciliation principal** (nếu policy yêu cầu): chỉ đọc tables/schemas trong scope;
- **break-glass principal:** ngoài runtime config, có audit riêng.

Chuỗi kết nối chỉ được runtime đọc từ secret manager/managed environment injection. Code và evidence sử dụng `secretRef`, version/rotation timestamp và fingerprint không đảo ngược. TLS là bắt buộc; CA/mode verification và network policy là outcome của readiness probe.

### Contract readiness

Provisioning probe tạo evidence với: `targetEnvironmentId`, persistence mode dự kiến, PostgreSQL identity redacted, server version, TLS verification, secret reference/version, least-privilege outcome, schema access outcome, connectivity latency, collected timestamp và correlation ID. Bất kỳ failure nào đặt health environment `blocked`, giữ route hiện tại và ngăn migration/promotion.

## Schema và migration

1. Build một **runtime schema manifest**: ordered migration versions/checksums mà release v4 yêu cầu cùng minimum schema version của mỗi PostgreSQL store.
2. Chạy `MigrationEngine.validate`, sau đó `applyPending` qua PostgreSQL adapter với migration principal trong maintenance authorization.
3. Lưu Migration Evidence cho từng migration: version, name, checksum, started/completed time, executor identity, result, schema version after apply và link log.
4. Read-only runtime schema probe so sánh `requiredSchema` và `actualSchema`. Mismatch là `blocked`: không được backfill, dual-write hay promote.
5. Rollback schema chỉ dùng migration `down` đã được review và theo runbook. Data rollback tách riêng; không giả định rollback schema khôi phục dữ liệu nghiệp vụ.

## Data inventory, backfill và reconciliation

### Data inventory và manifest

Trước backfill, tạo `DataMigrationManifest` versioned cho từng dataset: source SQLite location fingerprint, source snapshot timestamp, table/entity, primary/business keys, ordered fields cần so sánh, transformation/version, expected source count, PostgreSQL destination mapping, ownership, classification và `inScope`. Scope chỉ gồm dataset đã phê duyệt; internal metadata và unknown tables không tự động được đưa vào production migration.

Chụp SQLite snapshot read-only hoặc vận hành offline/quiesce theo plan. Snapshot identity, source/destination schema versions và plan ID phải được ghi ngay khi backfill bắt đầu.

### Backfill

`DataMigrator` là foundation cho checkpoint, transaction và checksum; wrapper cutover phải:

- lock một plan/dataset để chống hai backfill song song;
- backfill theo batches idempotent có `batchId`, source count, destination count, success count, failure count, retries và correlation ID;
- dùng explicit allowlist/map thay vì discovery rồi drop/recreate table ở target;
- không chạy destructive table rollback trên target đã chứa dữ liệu production của plan khác;
- resume chỉ từ checkpoint thuộc cùng `planId`, source snapshot và destination schema;
- chuyển failure thành `blocked` và bảo toàn evidence/difference, không che giấu bằng retry vô hạn.

### Reconciliation

Mỗi dataset có `ReconciliationReport` gồm count source/destination, missing/extra keys, duplicate keys, canonicalized business-field mismatches, sample/reference của discrepancies (đã redaction khi cần), checksum/hash theo partition và status. So sánh ưu tiên theo khóa xác định trong manifest và field nghiệp vụ đã phê duyệt, không chỉ count tổng. Bất kỳ mismatch nào `blocked`; reconciliation sạch mới tạo fresh evidence. Sau mỗi backfill/re-run phải tạo report mới, không tái dùng report cũ.

## Dual-write bake và metrics

### Journal event

Mỗi request trong group đang bake ghi một event: `planId`, `groupId`, `correlationId`, operation type, idempotency key (nếu có), SQLite outcome/latency, PostgreSQL outcome/latency, normalized result comparison, mismatch class, queue state, timestamp và retry provenance. Payload nghiệp vụ nhạy cảm không nằm trong metric event; chỉ dùng fingerprints/redacted references.

### Chính sách lỗi nhất quán

Dual-write không được xem là một atomic distributed transaction. Chính sách phải khai báo rõ primary write trong bake (SQLite), ordering, timeout, retry/idempotency, xử lý một đích success/một đích failure, cách repair queue được vận hành và giới hạn queue. Bất cứ non-convergent outcome nào phải observable và tính vào threshold; không được silently treat PostgreSQL failure là success.

### Bake evaluator

Evaluator tính per group và per target environment:

- elapsed bake duration;
- request count và error ratio mỗi destination;
- p50/p95/p99 latency mỗi destination;
- normalized result mismatch ratio/count;
- repair queue depth/age và retry exhaustion;
- missing telemetry count.

Bake pass chỉ khi đủ duration, đủ minimum sample size do policy xác định, tất cả metric không vượt ngưỡng và queue converged. Vi phạm ngưỡng tạo `degraded`, alert và block promotion/expansion. Bake pass tạo evidence mới, không trực tiếp chuyển route.

## Staged writes và declaration/importer guard

`WriteRouter` resolve request sang group từ operation/module, không từ user input. Table route được versioned trong plan. Trong `postgres-primary`, primary write đi PostgreSQL; SQLite không phải implicit retry target. Trong `dual-write-baking`, SQLite vẫn primary theo policy và PostgreSQL là shadow outcome ghi journal.

### Declaration policy

Declaration chỉ được đưa vào `promotion-ready` khi evidence chứng minh:

1. `DeclarationCutoverPolicy` có version, approver, effective scope/operations;
2. importer compat guard mode là `block-migrated`;
3. migrated marker lookup làm việc cho phạm vi declaration;
4. negative test chứng minh importer request nhắm record migrated bị từ chối trước mọi SQLite write.

Khi guard từ chối, audit event phải chứa group, operation, correlation ID, migrated-marker reference, policy/guard version và reason code. Policy thiếu hoặc guard inactive luôn là `blocked`; không có bypass qua fallback SQLite.

## Health, observability và alerts

Health là projection từ control plane, không tự suy đoán từ một flag. Endpoint/dashboard phải hiển thị per group và environment: persistence source hiện hành, state, guard status, provisioning/schema/reconciliation/fresh-gate status, dual-write error/latency/mismatch/queue metrics, last evidence IDs, last route transition và rollback availability.

- `ready`: PostgreSQL primary hoặc state đủ điều kiện theo policy, mọi evidence hiện hành pass.
- `degraded`: bake breach, rollback vừa hoàn tất, queue bất thường hoặc policy status yêu cầu hold; không mở rộng rollout.
- `blocked`: provisioning/schema/reconciliation/gate/V3 isolation/declaration guard fail hoặc coverage unknown; không migrate/promote.

Alert phát sinh cho mọi `blocked`/`degraded` transition, bao gồm `groupId`, target environment, trigger, severity, correlation/evidence ID, runbook link và owner. Alerts chỉ tham chiếu secret fingerprint/ref, không chứa secret.

## Rollback và safe final no-fallback mode

### Rollback trước retirement

Mỗi promotion lưu `previousConfirmedRoute` và `newRoute`. Operator rollback chỉ chọn route confirmed mới nhất của chính group; command yêu cầu approver/actor, reason, incident/reference và correlation ID. Sau rollback:

1. router atomically chuyển group về route confirmed;
2. journal/audit ghi before/after route và time;
3. group health là `degraded` bất kể route đích;
4. promotion lại bị khóa cho đến fresh provisioning/schema/reconciliation (nếu affected), bake và gate evidence mới pass;
5. divergence được điều tra/reconcile theo runbook, không automatic bidirectional sync.

Rollback design phải được test trong staging-like target và lưu restore/route-switch evidence **trước** khi SQLite retirement được xét.

### Final mode không fallback

Final mode chỉ bắt đầu sau retention window mà toàn bộ group PostgreSQL primary, no outstanding repair queue, reconciliation/final gate pass, backup/restore drill pass và rollback/retirement decision được phê duyệt. Khi đó runtime config phải dùng:

- persistence mode `postgres`;
- `KPI_API_POSTGRES_LEGACY_SQLITE_FALLBACK=false` (hoặc unset, theo parser hiện tại);
- PostgreSQL secret reference hợp lệ;
- không yêu cầu/không mở `dbFile` cho runtime primary;
- startup fail-closed nếu PostgreSQL URL/probe không hợp lệ.

Đây là mode an toàn vì không có route SQLite ẩn. Kế hoạch rollback hậu-retirement không phải tự động fallback: đó là incident recovery qua database backup/restore hoặc deployment rollback đã được phê duyệt, với đánh giá data-loss/RPO rõ ràng. SQLite không được xóa cho đến khi retention, legal/audit, restore drill và final retirement checklist hoàn tất.

## Cô lập V3

Fresh gate chứa hai `EnvironmentIsolationEvidence` đã redaction, một cho V3 và một cho target. Mỗi evidence **bắt buộc** gắn cùng `planId`, có `environmentKind` (`v3-test` hoặc `target-production`), `collectedAt`, correlation ID và các trường sau:

- `runtimeConfigurationIdentity`: fingerprint/version của cấu hình runtime persistence;
- `persistenceEndpointOrResourceIdentity`: định danh endpoint hoặc provider resource đã redaction;
- `secretReferenceOrFingerprint`: secret reference/version hoặc fingerprint một chiều;
- `dataSetIdentity`: dataset/snapshot/tenant identity đã redaction;
- `accessIdentity`: principal/service-account identity, role/permission-set identity và network-scope identity (VPC/project/allowlist/boundary) đều đã redaction.

Comparator phải kiểm tra **cả V3 và target** và đánh giá từng dimension độc lập. Isolation chỉ pass khi endpoint/resource, secret, dataset **và access identity** đều khác nhau; access identity được xem là trùng nếu bất kỳ principal, role/permission-set hoặc network scope nào trùng. Trùng ở bất kỳ dimension nào tạo conflict evidence chứa dimension, hai identity fingerprints và correlation IDs, đặt health của toàn Môi trường đích thành `blocked`, và chặn migration/promotion. V3 không được nhận `targetEnvironmentId`, secret reference hay network role của target thông qua runtime config, CI secret scope hoặc operational identity.

## Fresh approval gate

`FreshGateEvaluator` yêu cầu, cho cùng `planId` và `targetEnvironmentId`, evidence mới hơn `plan.startedAt` cho:

1. PostgreSQL provisioning + secret/TLS/least-privilege;
2. schema/migration version;
3. source snapshot + backfill report;
4. reconciliation sạch từng dataset trong scope;
5. dual-write telemetry và bake pass từng group được promote;
6. declaration policy/guard evidence cho declaration groups;
7. V3 isolation bao gồm hai identity bundles và comparator result;
8. rollback route-switch/recovery plan evidence.

Evaluator từ chối nếu evidence thiếu, environment/plan không khớp, stale, blocked hoặc degraded. Approval audit lưu approver, time, target, policy version và authorized groups. Approval không cấp quyền cho group ngoài danh sách và bị invalidated bởi state-changing evidence mới (ví dụ reconciliation fail hoặc rollback).

## Chính sách phát hành và checkpoint cuối

### Chính sách promotion bắt buộc

**Properties 1–13 là safety PBT bắt buộc cho mọi production promotion.** Release owner chỉ được phép promotion khi release record tham chiếu kết quả xanh của **từng** Property 1 đến Property 13, mỗi property chạy tối thiểu 100 iterations với fake stores/clock/telemetry và seed/configuration được lưu. Phạm vi bắt buộc này bao gồm rõ ràng Property 3 (migration order, metadata và schema gate) và Property 8 (transition route có audit và PostgreSQL primary).

| Safety control bắt buộc | Property/kiểm tra bắt buộc |
|---|---|
| Inventory/staging commit an toàn | Property 1 |
| Provisioning fail-closed | Property 2 |
| Migration order, metadata và schema gate | Property 3 |
| Manifest backfill và reconciliation fail-closed | Properties 4–5 |
| Dual-write journal và bake decision | Properties 6–7 |
| Transition route audit và PostgreSQL primary | Property 8 |
| Fresh gate completeness/freshness/deny | Property 9 |
| Declaration guard | Property 10 |
| Health projection | Property 11 |
| Rollback confirmed-route/degraded invariant | Property 12 |
| V3 isolation | Property 13 |

Một deterministic equivalent được phê duyệt tường minh chỉ có thể thay thế Property 1–13 tương ứng khi release owner ghi rõ property được thay thế, lý do PBT không phù hợp, implementation/test command/commit SHA, input coverage, kết quả pass, reviewer phê duyệt và residual risk. Thiếu kết quả PBT hoặc deterministic-equivalent justification được phê duyệt cho bất kỳ Property 1–13 nào là fail condition, không phải waiver ngầm.

### Final checkpoint và release contract

Final checkpoint chỉ được bắt đầu bởi **release owner** sau khi rollout state machine cho thấy mọi group được khai báo trong `CutoverPlan` ở `postgres-primary` và health toàn Môi trường đích là `ready`. **Data owner** xác nhận reconciliation/repair queue; **runtime owner** xác nhận source và health; **security owner** xác nhận provisioning/V3 isolation; **release approver** chấp thuận hoặc từ chối contract. Một người có thể giữ nhiều vai trò chỉ khi policy release ghi nhận tách biệt trách nhiệm/phê duyệt.

Release owner phải lập `FinalCutoverCheckpoint` với ít nhất:

- plan ID, target environment, toàn bộ group IDs, snapshot trạng thái/health và evaluation timestamp;
- kết quả mandatory safety PBT hoặc deterministic-equivalent justifications;
- test/gate commands và kết quả: commit inventory + `git diff --check`, targeted runtime/control-plane tests, tests mới cho module thay đổi, typecheck, lint, build, provisioning/schema/reconciliation/bake/V3 integration evidence, rollback rehearsal và fresh-gate evaluation;
- artifact IDs/URIs và hashes cho evidence ledger, rollout transition audits, dual-write bake reports, V3 comparator, health snapshot, rollback/recovery plan và owner/approver attestations;
- owner từng artifact, policy versions, correlation IDs và danh sách exceptions (phải rỗng để pass).

Checkpoint fail khi thiếu group, có group không `postgres-primary`, health environment không `ready`, safety PBT/equivalent thiếu hoặc fail, fresh gate stale/invalid, repair queue còn mở, required artifact/attestation thiếu, hoặc bất kỳ evidence `blocked`/`degraded` còn hiệu lực. Khi fail, hệ thống không ghi completion, không chuyển sang `retirement-ready`, giữ expansion/retirement bị chặn và lưu unmet-condition list.

Khi checkpoint pass, control plane ghi một `CutoverCompletionRecord` bất biến gồm `completionId`, plan/target IDs, **production completion timestamp**, danh sách mọi group và route `postgres-primary`, health snapshot `ready`, final checkpoint/evidence IDs + hashes, policy versions, release owner, data/runtime/security owner attestations, release approver và correlation ID. Record là completion evidence chính thức theo Requirement 6.4; chỉ một record pass tồn tại cho một plan/target và record phải được audit/exportable. Sau khi record được ghi, state machine mới được phép chuyển sang `retirement-ready`; record không tự cho phép SQLite retirement hay xóa rollback evidence.

## Xử lý lỗi

| Lỗi/điều kiện | Hành vi |
|---|---|
| Thiếu PostgreSQL URL/secret/TLS/connectivity | Fail closed lúc startup/probe; environment `blocked`; không route PostgreSQL |
| Schema mismatch/migration checksum fail | `blocked`; không backfill hoặc promotion; giữ evidence |
| Backfill batch fail hoặc reconcile mismatch | Stop scope bị ảnh hưởng, `blocked`, lưu discrepancies; repair/rerun có plan evidence mới |
| Dual-write partial failure/mismatch/queue breach | Journal + alert, `degraded`, block expansion; không coi là success im lặng |
| Declaration policy/guard unavailable | `blocked` riêng declaration; SQLite importer write đã-marked bị từ chối |
| Rollback command thiếu auth/history | Từ chối command, không đổi route |
| V3 shared endpoint/secret/data-set/access identity | Environment `blocked`, audit conflict evidence với dimension/fingerprints đã redaction |
| Final checkpoint thiếu test/gate/artifact/owner hoặc không phải all-groups-ready | Không ghi completion record, không `retirement-ready`, lưu unmet-condition list |
| PostgreSQL final-mode outage | Runtime fail-closed; incident runbook, không fallback SQLite tự động |

## Testing strategy

- **Unit tests:** resolver config, route state transitions, policy/gate evaluator, health projection, redaction, schema comparison, declaration guard, metric aggregation, rollback target selection, V3 access-identity comparator, final-checkpoint/completion-record evaluator.
- **Property-based tests:** Properties 1–13 là mandatory safety PBTs cho production promotion; mỗi property chạy tối thiểu 100 iterations/property với fake stores/clock/telemetry, không kết nối PostgreSQL thật. Một property chỉ có thể được thay thế bằng deterministic equivalent được phê duyệt tường minh và ghi nhận theo release policy.
- **Integration/smoke:** provisioning/TLS/least-privilege probe, PostgreSQL migration adapter trên isolated test DB, a representative backfill/reconciliation, dual-write staging bake, alert delivery mock, V3 evidence collection cho **cả hai** environment bundles và rollback route-switch rehearsal.
- **Release gates:** explicit commit inventory + `git diff --check`; targeted existing tests such as `tests/server-v4/runtimePersistence.test.js`; new tests for every changed runtime/control-plane module; build/typecheck/lint; environment fresh-gate artifact review; final checkpoint contract review. Không được coi historical tests hoặc documents là evidence production mới.

## Property reflection

Các property được gộp để tránh lặp:

- 1.1–1.4 thành một bất biến inventory/staging/whitespace.
- 3.1–3.3 thành migration order + metadata + schema-block property.
- 4.2–4.5 thành backfill/reconciliation result property; 4.1 giữ riêng vì snapshot manifest.
- 5.3–5.5 thành một bake decision property.
- 6.3 và 10.1–10.3 thành fresh-gate completeness/freshness/deny property.
- 7.1–7.2 thành declaration readiness property; 7.3–7.4 được cover bởi guard/audit transition assertions.
- 8.1–8.2 thành health projection property; 8.4–8.5 thành rollback invariant property.
- 9.2–9.3 thành V3 isolation property; 9.1 là integration evidence-collection contract cho cả hai environment bundles.
- 6.4 giữ riêng vì completion record là aggregate terminal transition, không được suy ra từ từng group transition.

Các acceptance criteria provision thực tế, fresh evidence artifact, alert delivery, V3 identity collection và final approval/attestation là integration/example tests vì phụ thuộc environment hoặc side effects; chúng vẫn có test strategy ở trên, nhưng không được biểu diễn như PBT giả tạo.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties bridge the requirements and machine-verifiable guarantees.*

### Property 1: Inventory và staging an toàn

For all tập thay đổi sẵn có và quyết định inventory hợp lệ, mỗi thay đổi có đúng một entry chứa path, Git status, phạm vi và disposition; manifest stage chỉ chứa paths/hunks được phê duyệt, không bao giờ chứa `data/storage.sqlite` hoặc `backend-v4-start.log`, và commit bị từ chối khi một whitespace error chưa được resolved hoặc excluded.

**Validates: Requirements 1.1, 1.2, 1.3, 1.4**

### Property 2: Provisioning failure fail-closed

For any tập kết quả provisioning hoặc security có ít nhất một check thất bại, health của Môi trường đích SHALL là `blocked` và evidence failure SHALL được giữ lại; route promotion không được phép.

**Validates: Requirements 2.3**

### Property 3: Migration có thứ tự, metadata và schema gate

For all danh sách migration có version duy nhất và checksum hợp lệ, engine SHALL apply chúng theo version tăng dần và lưu metadata thành công cho mỗi migration; for any actual schema version khác required schema version, data migration SHALL bị chặn và health SHALL là `blocked`.

**Validates: Requirements 3.1, 3.2, 3.3**

### Property 4: Manifest backfill bảo toàn scope

For any migration scope, source snapshot và cặp schema source/destination hợp lệ, việc bắt đầu backfill SHALL tạo một manifest gắn đúng plan, timestamp, scope và cả hai schema versions; mọi batch result SHALL có batch ID và các count có thể kiểm tra được.

**Validates: Requirements 4.1, 4.2**

### Property 5: Reconciliation phát hiện mọi sai khác trong scope

For all cặp dữ liệu source/destination canonical trong một migration scope, reconciliation SHALL kiểm tra count, tập khóa định danh và business values đã khai báo; for any missing row, key mismatch hoặc business-value mismatch, health SHALL là `blocked` với discrepancy traceable, còn dataset sạch SHALL đủ điều kiện tạo reconciliation evidence mới.

**Validates: Requirements 4.3, 4.4, 4.5**

### Property 6: Dual-write journal đầy đủ theo request

For any request ghi v4 hợp lệ trong group đang bake, journal SHALL lưu cùng correlation ID, outcome và latency của cả SQLite lẫn PostgreSQL, cùng normalized comparison và queue state; không event nào được gán sang group khác.

**Validates: Requirements 5.1, 5.2**

### Property 7: Bake chỉ pass khi toàn bộ ngưỡng đạt

For all bộ metric, threshold, minimum sample size và bake duration, bake SHALL pass chỉ khi duration/sample size đạt yêu cầu, error rate, latency, mismatch và queue metrics đều trong ngưỡng; for any metric vượt ngưỡng, group SHALL là `degraded` và promotion SHALL bị chặn; for any passing full-window evaluation, bake evidence SHALL được tạo mới.

**Validates: Requirements 5.3, 5.4, 5.5**

### Property 8: Transition route có audit và PostgreSQL primary

For any approved transition của một rollout group có fresh gate pass, audit SHALL ghi group, effective time, previous/new route và approver; for all write requests của group đang ở `postgres-primary`, primary write SHALL được gửi đến PostgreSQL store và không được silently fallback sang SQLite.

**Validates: Requirements 6.1, 6.2**

### Property 9: Fresh gate là complete, fresh và fail-closed

For all approval evidence sets, promotion SHALL được phép only if every required evidence kind tồn tại cho cùng plan và target environment, được thu thập sau plan start, và không có status `blocked` hoặc `degraded`; otherwise every rollout group SHALL bị từ chối promotion với unmet-condition list.

**Validates: Requirements 6.3, 10.1, 10.2, 10.3**

### Property 10: Declaration chỉ route khi guard đầy đủ

For any declaration rollout state, readiness SHALL đúng khi và chỉ khi approved declaration policy và active `block-migrated` importer guard đều hiện diện; for any importer request nhắm bản ghi marked migrated, guard SHALL từ chối trước SQLite write và lưu correlation ID/reason; for any allowed declaration promotion, audit SHALL tham chiếu guard evidence, policy version và group.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4**

### Property 11: Health projection không báo ready sai

For all group/environment states, health projection SHALL chứa persistence source, guard status, error/latency, reconciliation và fresh-gate status; for any non-relational current source, group health SHALL không là `ready` và SHALL là `blocked` hoặc `degraded` theo policy.

**Validates: Requirements 8.1, 8.2**

### Property 12: Rollback dùng confirmed route và giữ degraded

For any rollout history có ít nhất một confirmed route, rollback SHALL chọn confirmed route mới nhất, lưu audit before/after, actor, reason và time; after completion group SHALL giữ `degraded` cho đến khi fresh gate mới pass.

**Validates: Requirements 8.4, 8.5**

### Property 13: V3 isolation yêu cầu khác biệt bốn chiều

For any pair of redacted V3 and target environment identity bundles containing runtime configuration, endpoint/resource, secret, dataset, principal, role/permission-set, and network-scope identities, isolation SHALL pass only if the endpoint/resource, secret, dataset, and access identity dimensions are all distinct; for any shared endpoint/resource, secret, dataset, principal, role/permission-set, or network scope, environment health SHALL be `blocked` with traceable redacted conflict evidence.

**Validates: Requirements 9.2, 9.3**

### Property 14: Completion chỉ sau all-groups-ready final checkpoint

For any cutover plan, a `CutoverCompletionRecord` with a production completion timestamp SHALL be created exactly when every declared rollout group is `postgres-primary`, environment health is `ready`, the required final checkpoint tests/gates/artifacts/attestations pass, and no active blocked/degraded evidence remains; for any other state, no completion record or `retirement-ready` transition SHALL be created and the unmet conditions SHALL be retained.

**Validates: Requirements 6.4**
