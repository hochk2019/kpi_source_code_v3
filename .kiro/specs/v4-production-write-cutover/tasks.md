# Kế hoạch triển khai — Cutover ghi production v4 sang PostgreSQL

## Phạm vi và nguyên tắc thực hiện

Kế hoạch này dùng TypeScript/JavaScript, xây dựng tuần tự từ control plane đến data plane rồi mới wiring/release gate. Các mục **[CODE]** là việc của coding agent. Các mục **[OPERATOR — chặn]** là hành động production bên ngoài; coding agent **không được thực hiện**, phải chờ operator cung cấp định danh đích đã redaction, bằng chứng và phê duyệt. Không task nào trong tài liệu này được phép triển khai, tạo commit hoặc push ngay trong pha lập kế hoạch.

## Điều kiện vận hành ngoài phạm vi code (cổng chặn)

1. **[OPERATOR — chặn trước mọi thao tác môi trường] Baseline worktree và commit có phạm vi.** Lập Cutover Commit Inventory cho mọi thay đổi hiện có: path, Git status, functional scope, owner, disposition (`include`/`exclude`/`defer`), lý do, gate và commit đích. Tách tuần tự các commit scoped: (a) baseline/gate docs-verifier, (b) control plane, (c) PostgreSQL readiness, (d) data migration/reconciliation, (e) dual-write/route/guard/rollback, (f) tests/release gates. Mỗi commit chỉ stage path/hunk tường minh, lưu staged manifest, chạy `git diff --check` và pre-commit; lỗi whitespace phải được resolved/excluded trước commit. **Loại trừ tuyệt đối** `data/storage.sqlite` và `backend-v4-start.log` khỏi tất cả functional commit. **Không push** bất kỳ commit nào trong chuỗi này.
   - Xác minh: inventory, staged-file list, `git diff --check`, pre-commit và hash commit scoped được lưu; hai tệp loại trừ không có trong staged diff.
   - Rủi ro: stage rộng làm lẫn artifact/dữ liệu; whitespace che lỗi review; push sớm làm mất điểm dừng rollback.
   - Phụ thuộc/phê duyệt: release owner review inventory trước từng commit; không cần, và không được thực hiện, production target.
2. **[OPERATOR — chặn trước promotion] Audit bằng chứng trạng thái hiện tại.** Thu thập evidence mới, đã redaction, về runtime/source v4 đang chạy, persistence mode hiện hành, PostgreSQL environment/target/config reference (không secret, URL đầy đủ hoặc token), và V3 identity/config/dataset. Đối chiếu các tuyên bố rollout lịch sử với runtime hiện tại; đánh dấu từng claim là verified, contradicted hoặc unverified — tài liệu/lần test cũ không thay thế fresh evidence.
   - Xác minh: evidence có `planId`, `targetEnvironmentId`, `collectedAt`, correlation ID, fingerprint/ref; V3 khác target ở endpoint/resource, secret ref/fingerprint, dataset identity và access identity đã redaction (principal/service account, role/permission set, network scope).
   - Rủi ro: dùng claim lịch sử để promote sai, kết luận isolated khi V3/target dùng chung access subdimension, hoặc lộ bí mật trong artifact/log.
   - Phụ thuộc/phê duyệt: operator và security owner ký evidence; conflict ở bất kỳ V3 identity dimension hay access subdimension nào, hoặc evidence thiếu, đặt environment `blocked`.
3. **[OPERATOR — chặn, chờ target details] Provision PostgreSQL đích.** Chỉ sau khi operator cung cấp target details đã redaction: identity endpoint/resource, version, region, owner, capacity, backup retention/RPO/RTO, TLS, network allowlist và connection outcome. Tạo secret reference managed và principal tách biệt (migration/runtime/reconciliation/break-glass) theo least privilege; không đưa credential vào source control.
   - Xác minh: TLS, secret injection, network restriction, quyền runtime/schema và backup policy được probe bằng evidence mới.
   - Rủi ro: target sai, quyền quá mức, connectivity không mã hóa hoặc secret leak.
   - Phụ thuộc/phê duyệt: operator + security phê duyệt; failure giữ route hiện tại và `blocked` toàn environment.
4. **[OPERATOR — chặn, sau code readiness] Chạy migration/schema và backfill.** Trong maintenance authorization, chạy migration bằng migration principal, lưu output redacted; snapshot SQLite read-only hoặc quiesce theo plan; chạy backfill theo manifest. Không dùng generic drop/recreate hoặc destructive rollback lên production target nếu không có phê duyệt riêng.
   - Xác minh: version/checksum/schema probe khớp, batch evidence đầy đủ, reconciliation sạch từng dataset.
   - Rủi ro: schema mismatch, write vào snapshot không nhất quán, ghi đè target production, divergence.
   - Phụ thuộc/phê duyệt: provisioning pass, manifest approved, data owner + operator phê duyệt; mismatch/failure là `blocked`.
5. **[OPERATOR — chặn, sau bake] Promotion, rollback rehearsal và final retirement.** Chọn rollout group/threshold/bake duration; bật flags theo group, quan sát bake, phê duyệt transition hoặc rollback. Chỉ xét final postgres-only sau retention, queue sạch, fresh gate pass, backup/restore drill và decision retirement. SQLite chỉ retire sau evidence retention/legal/audit/restore đầy đủ; final outage xử lý qua incident recovery, không fallback SQLite tự động.
   - Xác minh: transition/rollback audit, alert receipt, bake evidence, restore drill và final gate artifact mới.
   - Rủi ro: promotion vượt gate, fallback ngầm, xóa SQLite trước khi recovery evidence đủ.
   - Phụ thuộc/phê duyệt: authorized operator/release approver; declaration cần policy + guard; không tiếp tục nếu health `blocked`/`degraded`.

## Tasks

- [x] 1. Xây dựng baseline safety và control-plane contracts
  - Các thay đổi chỉ tạo contract/verifier; chưa thay route runtime hay target production.
  - _Requirements: 1.1–1.4, 8.1, 10.1–10.4_

  - [x] 1.1 **[CODE]** Tạo contract CutoverPlan, EvidenceLedger, rollout group, route transition, health và redacted evidence; thêm persistence abstraction để lưu immutable audit/evidence theo `planId` và `targetEnvironmentId`.
    - Đặt module control plane gần runtime v4, export kiểu TypeScript/JavaScript ổn định; payload chỉ giữ secret ref/version/fingerprint một chiều.
    - **Xác minh:** typecheck và unit test cho serialization/redaction/audit immutability.
    - **Rủi ro:** lộ secret hoặc evidence thuộc plan/target khác bị dùng chéo.
    - **Phụ thuộc/cổng:** không có; là nền cho 2.1, 2.2, 5.1, 7.1 và 8.1.
    - _Requirements: 8.1, 10.1, 10.2, 10.4_

  - [x] 1.2 **[CODE]** Viết verifier inventory/staging nhận manifest thay đổi, staged path/hunk và kết quả whitespace; enforce một entry hợp lệ mỗi thay đổi và hard-exclude `data/storage.sqlite`, `backend-v4-start.log`.
    - Verifier chỉ tạo artifact/gate cục bộ, không stage/commit/push thay người dùng.
    - **Xác minh:** fixture chứa include/exclude/defer, hunk ngoài manifest và whitespace failure đều bị xử lý đúng.
    - **Rủi ro:** coi staged subset là inventory hoàn chỉnh hoặc bỏ lọt binary/log/data file.
    - **Phụ thuộc/cổng:** 1.1; operator thực hiện inventory/commit ở cổng vận hành 1.
    - _Requirements: 1.1–1.4_

  - [x] 1.3 **[CODE — PBT]** Viết property test cho **Property 1: Inventory và staging an toàn**, tối thiểu 100 iterations.
    - Sinh tập thay đổi/disposition/whitespace; khẳng định inventory đầy đủ-duy nhất, stage chỉ approved và không bao giờ chứa hai excluded files.
    - **Xác minh:** property pass với seed được lưu khi fail.
    - **Rủi ro:** generator không sinh hunk/whitespace/disposition biên.
    - **Phụ thuộc/cổng:** 1.2.
    - _Property 1; Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 2. Hiện thực PostgreSQL readiness, schema gate và evidence audit
  - Mọi probe fail-closed; không hard-code target hoặc secret.
  - _Requirements: 2.1–2.4, 3.1–3.3, 9.1–9.3, 10.1–10.4_

  - [x] 2.1 **[CODE]** Mở rộng `apps/api/src/apiRuntimeConfig.js` và startup/readiness gần `apps/api/src/startApiServer.js` để nhận secret reference/config identity đã redaction, validate mode PostgreSQL/TLS và tạo provisioning evidence fail-closed.
    - Dùng managed injection tại runtime; thiếu URL/ref, TLS, connectivity hay least-privilege phải `blocked`, không log connection string.
    - **Xác minh:** test config valid/invalid, redaction và startup refusal; probe mock ghi evidence/correlation ID.
    - **Rủi ro:** vô tình log secret hoặc mở PostgreSQL route khi probe chưa pass.
    - **Phụ thuộc/cổng:** 1.1; cổng vận hành 2–3 phải cung cấp target details đã redaction.
    - _Requirements: 2.1–2.4_

  - [x] 2.2 **[CODE]** Bổ sung runtime schema manifest, migration evidence adapter và read-only schema-version probe quanh `server-v4/src/migration/migrationEngine.ts`.
    - So sánh required/actual version/checksum; chỉ cho `applyPending` theo version qua migration principal; mismatch/checksum failure ghi evidence và chặn backfill/promotion.
    - **Xác minh:** fake PostgreSQL adapter chứng minh ordered apply, metadata mỗi migration, mismatch `blocked`.
    - **Rủi ro:** migration metadata không atomic hoặc schema legacy được coi tương thích sai.
    - **Phụ thuộc/cổng:** 1.1, 2.1 và provisioning operator pass.
    - _Requirements: 3.1–3.3_

  - [x] 2.3 **[CODE]** Tạo collector/auditor evidence trạng thái v4 hiện tại và comparator V3 isolation, chỉ xuất runtime source, persistence identity, secret fingerprint/ref, dataset identity và access identity đã redaction cho **cả V3 lẫn target**.
    - Access identity phải gồm principal, role và network-scope identity đã redaction; reconcile historical rollout claims với fresh evidence, tạo conflict evidence và environment `blocked` khi bất kỳ persistence, secret, dataset hoặc access identity nào bị dùng chung.
    - **Xác minh:** fixtures verified/contradicted/unverified và shared endpoint, secret, dataset, principal, role hoặc network scope đều bị phân loại đúng; mỗi conflict giữ evidence redacted của cả V3 và target.
    - **Rủi ro:** thu thập secret/access identity thô hoặc kết luận isolated từ một dimension duy nhất.
    - **Phụ thuộc/cổng:** 1.1; operator cung cấp target/V3 identity đã redaction ở cổng 2.
    - _Requirements: 9.1–9.3, 10.2_

  - [x] 2.4 **[CODE — PBT]** Viết property test cho **Property 2: Provisioning failure fail-closed**.
    - Sinh bộ kết quả provisioning/security có ít nhất một failure; xác nhận environment `blocked`, evidence failure được giữ và promotion bị từ chối.
    - **Xác minh:** tối thiểu 100 iterations, gồm TLS, secret, network, privilege và connectivity failures.
    - **Rủi ro:** bỏ sót tổ hợp nhiều failure hoặc mất evidence sau retry.
    - **Phụ thuộc/cổng:** 2.1.
    - _Property 2; Requirements: 2.3_

  - [x] 2.5 **[CODE — PBT]** Viết property test cho **Property 3: Migration có thứ tự, metadata và schema gate**.
    - Sinh migration version/checksum hợp lệ và actual schema variants; kiểm tra thứ tự, metadata và mismatch luôn chặn data migration.
    - **Xác minh:** tối thiểu 100 iterations trên fake adapter/clock.
    - **Rủi ro:** generator không bao phủ version gap/checksum duplicate.
    - **Phụ thuộc/cổng:** 2.2.
    - _Property 3; Requirements: 3.1, 3.2, 3.3_

  - [x] 2.6 **[CODE — PBT]** Viết property test cho **Property 13: V3 isolation yêu cầu khác biệt bốn chiều (FOUR-dimensional)**.
    - Sinh identity redacted V3/target; pass chỉ khi endpoint/resource, secret ref/fingerprint, dataset identity và access identity đều khác nhau; access identity gồm redacted principal/service account, role/permission set và network scope.
    - **Xác minh:** tối thiểu 100 iterations; kiểm tra từng dimension và từng access subdimension. Endpoint/resource, secret ref/fingerprint hoặc dataset identity dùng chung, hay bất kỳ principal/service account, role/permission set hoặc network scope dùng chung, đều phải tạo conflict evidence redacted cho V3/target và đặt environment `blocked`.
    - **Rủi ro:** canonicalization fingerprint hoặc access identity khác format gây false pass; aggregate access identity có thể che shared subdimension.
    - **Phụ thuộc/cổng:** 2.3.
    - _Property 13; Requirements: 9.2, 9.3_

- [x] 3. Thêm manifest, backfill an toàn và reconciliation có thể truy vết
  - Không dùng trực tiếp generic destructive flow của DataMigrator trên production target.
  - _Requirements: 4.1–4.5_

  - [x] 3.1 **[CODE]** Định nghĩa `DataMigrationManifest` versioned: plan/snapshot/schema versions, allowlisted dataset, keys, business fields, mapping, transformation/version, expected count, ownership và classification.
    - Reject unknown/internal table, source snapshot không read-only/quiesced hoặc manifest không khớp plan/schema.
    - **Xác minh:** schema validation kiểm tra mapping/keys/fields bắt buộc và redacts source location.
    - **Rủi ro:** discovery vô tình mở rộng scope hoặc manifest không gắn snapshot nhất quán.
    - **Phụ thuộc/cổng:** 1.1, 2.2; data owner phê duyệt manifest trước operator backfill.
    - _Requirements: 4.1_

  - [x] 3.2 **[CODE]** Bọc `server-v4/src/migration/dataMigrator.ts` bằng production cutover runner có plan/dataset lock, allowlist mapping, batch idempotency, checkpoint binding và evidence counters.
    - Resume chỉ cùng `planId` + source snapshot + destination schema; bounded retry, preserve failure/difference; cấm drop/recreate và destructive target rollback trong wrapper.
    - **Xác minh:** fake stores chứng minh concurrent lock reject, retry exhaustion `blocked`, resume mismatch reject, batch count/audit chính xác.
    - **Rủi ro:** duplicate write sau resume, cross-plan checkpoint reuse hoặc rollback phá dữ liệu group khác.
    - **Phụ thuộc/cổng:** 3.1, 2.2; operator cổng 4 chỉ chạy runner sau manifest approved.
    - _Requirements: 4.1, 4.2_

  - [x] 3.3 **[CODE]** Hiện thực reconciliation reporter theo dataset/partition so sánh count, missing/extra/duplicate keys, canonical business fields và checksum; lưu discrepancy redacted, report mới và health outcome.
    - Bất kỳ mismatch tạo `blocked`; report sạch mới trở thành fresh reconciliation evidence.
    - **Xác minh:** fixtures missing, extra, duplicate, key mismatch, canonical field mismatch và clean dataset.
    - **Rủi ro:** chỉ so total count hoặc tái dùng report cũ sau rerun.
    - **Phụ thuộc/cổng:** 3.1, 3.2.
    - _Requirements: 4.3–4.5_

  - [x] 3.4 **[CODE — PBT]** Viết property test cho **Property 4: Manifest backfill bảo toàn scope**.
    - Sinh scope/snapshot/schema hợp lệ; kiểm tra manifest gắn đúng plan/timestamp/scope/schema và mọi batch có ID/count kiểm chứng được.
    - **Xác minh:** tối thiểu 100 iterations.
    - **Rủi ro:** bỏ sót empty dataset hoặc multi-batch scope.
    - **Phụ thuộc/cổng:** 3.1, 3.2.
    - _Property 4; Requirements: 4.1, 4.2_

  - [x] 3.5 **[CODE — PBT]** Viết property test cho **Property 5: Reconciliation phát hiện mọi sai khác trong scope**.
    - Sinh source/destination canonical có mutation count/key/field; mọi mismatch phải `blocked` và clean scope tạo evidence mới.
    - **Xác minh:** tối thiểu 100 iterations, assert discrepancy traceability.
    - **Rủi ro:** canonicalizer làm mất sai khác hoặc generator chỉ đổi count.
    - **Phụ thuộc/cổng:** 3.3.
    - _Property 5; Requirements: 4.3, 4.4, 4.5_

- [ ] 4. Hiện thực routing theo group, dual-write bake và staged PostgreSQL primary
  - Không thay composition toàn cục bằng fallback ngầm; mọi coverage chưa biết phải `blocked`.
  - _Requirements: 5.1–5.5, 6.1–6.4_

  - [x] 4.1 **[CODE]** Xây dựng `RolloutStateMachine` và `WriteRouter` dùng route table versioned trong plan để resolve operation/module sang group, không tin group từ user input.
    - Tích hợp dần quanh `server-v4/src/persistence/runtimePersistence.ts`; PostgreSQL primary gọi Postgres store và không retry ẩn sang SQLite; transition phải audit previous/new route, approver và time.
    - **Xác minh:** unit test operation-to-group, invalid transition, unknown coverage `blocked`, postgres-primary write và route audit.
    - **Rủi ro:** hard-code group, route cross-group hoặc SQLite fallback im lặng.
    - **Phụ thuộc/cổng:** 1.1, 2.1, 2.2, 3.3; promotion thật chờ fresh gate/operator.
    - _Requirements: 6.1–6.4_

  - [x] 4.2 **[CODE]** Thêm `DualWriteCoordinator` cho state `dual-write-baking`: SQLite primary + PostgreSQL shadow, correlation/idempotency, timeout/retry provenance và explicit partial-failure policy.
    - Không coi partial PostgreSQL failure là success; gửi repair-queue state, outcome và latency từng đích vào journal.
    - **Xác minh:** fake adapters cho success/success, SQLite/PostgreSQL partial failure, timeout/retry và queue enqueue.
    - **Rủi ro:** duplicate side effect, non-convergent outcome bị che giấu, queue tăng vô hạn.
    - **Phụ thuộc/cổng:** 4.1, 3.3; không bật production dual-write trước cổng 5.
    - _Requirements: 5.1, 5.2_

  - [x] 4.3 **[CODE]** Tạo journal/metric aggregation và bake evaluator theo group/environment: error ratio, p50/p95/p99 latency, mismatch, queue depth/age, telemetry missing, sample size và duration/threshold policy.
    - Bake breach đặt `degraded`, alert intent và chặn expansion; pass chỉ tạo fresh evidence, không tự promote.
    - **Xác minh:** deterministic fake clock/telemetry kiểm tra threshold boundary, insufficient samples/duration, queue convergence và stale metrics.
    - **Rủi ro:** percentile sai, missing telemetry bị bỏ qua hoặc evaluator tự đổi route.
    - **Phụ thuộc/cổng:** 4.2, 1.1.
    - _Requirements: 5.2–5.5_

  - [x] 4.4 **[CODE — PBT]** Viết property test cho **Property 6: Dual-write journal đầy đủ theo request**.
    - Sinh request/group/outcome/latency; event phải giữ correlation, cả hai outcome, comparison, queue state và đúng group.
    - **Xác minh:** tối thiểu 100 iterations.
    - **Rủi ro:** generator không mô phỏng partial failure/retry provenance.
    - **Phụ thuộc/cổng:** 4.2.
    - _Property 6; Requirements: 5.1, 5.2_

  - [x] 4.5 **[CODE — PBT]** Viết property test cho **Property 7: Bake chỉ pass khi toàn bộ ngưỡng đạt**.
    - Sinh metrics/threshold/minimum sample/duration; chỉ pass khi mọi điều kiện đạt, breach luôn `degraded` và block promotion.
    - **Xác minh:** tối thiểu 100 iterations gồm boundary equality và missing telemetry.
    - **Rủi ro:** thử không đủ metrics hoặc không kiểm tra queue age.
    - **Phụ thuộc/cổng:** 4.3.
    - _Property 7; Requirements: 5.3, 5.4_

  - [x] 4.6 **[CODE — PBT]** Viết property test cho **Property 8: Transition route có audit và PostgreSQL primary**.
    - Sinh approved transition/write requests; audit phải đủ fields, request ở `postgres-primary` chỉ gửi PostgreSQL.
    - **Xác minh:** tối thiểu 100 iterations; assert SQLite store không được gọi trong primary state.
    - **Rủi ro:** fake store che fallback ngoài router.
    - **Phụ thuộc/cổng:** 4.1.
    - _Property 8; Requirements: 6.1, 6.2_

- [ ] 5. Thêm declaration/importer policy và block-migrated guard
  - Declaration/importer là rollout group riêng, chỉ mở sau cùng.
  - _Requirements: 7.1–7.4_

  - [x] 5.1 **[CODE]** Tạo `DeclarationCutoverPolicy` versioned/approved và `DeclarationMigrationGuard` trước mọi SQLite importer write; lookup migrated marker thuộc scope đã duyệt.
    - Guard inactive/policy thiếu phải `blocked`; rejection audit chứa group, operation, correlation ID, marker reference, policy/guard version và reason code; không bypass qua fallback.
    - **Xác minh:** positive/negative importer fixtures chứng minh migrated record bị từ chối trước SQLite store call.
    - **Rủi ro:** guard đặt sau write, marker false-negative hoặc policy scope quá rộng.
    - **Phụ thuộc/cổng:** 4.1, 3.3, operator phê duyệt declaration policy trước promotion.
    - _Requirements: 7.1–7.4_

  - [x] 5.2 **[CODE — PBT]** Viết property test cho **Property 10: Declaration chỉ route khi guard đầy đủ**.
    - Sinh policy/guard/readiness/importer requests; readiness iff cả policy approved và guard active; migrated request luôn bị chặn trước SQLite write với audit.
    - **Xác minh:** tối thiểu 100 iterations.
    - **Rủi ro:** generator thiếu policy version/effective scope khác nhau.
    - **Phụ thuộc/cổng:** 5.1.
    - _Property 10; Requirements: 7.1, 7.2, 7.3_

- [x] 6. Hoàn thiện health, alert, rollback và fresh approval gate
  - Control plane quyết định readiness; data plane không tự promote/rollback.
  - _Requirements: 6.3, 8.1–8.5, 10.1–10.4_

  - [x] 6.1 **[CODE]** Hiện thực health projection/dashboard API theo group/environment và alert adapter cho transition `blocked`/`degraded`.
    - Expose persistence source, state, guard, provisioning/schema/reconciliation/gate status, bake metrics, evidence IDs, transition và rollback availability; alerts chỉ dùng ref/fingerprint và runbook link.
    - **Xác minh:** unit tests health policy (non-relational source không `ready`) và alert payload redaction/correlation.
    - **Rủi ro:** health suy diễn từ flag đơn hoặc alert chứa secret.
    - **Phụ thuộc/cổng:** 1.1, 2.1–2.3, 3.3, 4.3, 5.1.
    - _Requirements: 8.1–8.3_

  - [x] 6.2 **[CODE]** Thêm rollback command/audit chọn confirmed route mới nhất của đúng group, yêu cầu actor/approver/reason/incident/correlation và atomically chuyển route rồi giữ `degraded`.
    - Từ chối history/auth thiếu; không backfill ngược, không overwrite PostgreSQL và không tự re-promote khi chưa có fresh evidence.
    - **Xác minh:** route history đa group, auth failure, audit before/after và post-rollback hold.
    - **Rủi ro:** rollback nhầm group/route hoặc vô tình khôi phục bằng SQLite fallback global.
    - **Phụ thuộc/cổng:** 4.1, 6.1; operator rehearsal ở cổng 5.
    - _Requirements: 8.4, 8.5_

  - [x] 6.3 **[CODE]** Hiện thực `FreshGateEvaluator` kiểm completeness/freshness/plan-target match/status của provisioning, schema, manifest/backfill/reconciliation, bake, declaration guard, V3 isolation và rollback evidence; ghi unmet-condition list/approval audit/authorized groups.
    - Invalidate approval khi có state-changing adverse evidence; approval không cấp group ngoài scope.
    - **Xác minh:** unit tests missing, stale, cross-plan, cross-target, blocked/degraded và all-pass evidence sets.
    - **Rủi ro:** cache approval stale hoặc promote group chưa được ủy quyền.
    - **Phụ thuộc/cổng:** 1.1, 2.1–2.3, 3.3, 4.3, 5.1, 6.2.
    - _Requirements: 6.3, 10.1–10.4_

  - [x] 6.4 **[CODE — PBT]** Viết property test cho **Property 11: Health projection không báo ready sai**.
    - Sinh group/environment states; health phải có các field bắt buộc và non-relational source luôn `blocked` hoặc `degraded`.
    - **Xác minh:** tối thiểu 100 iterations theo configured policy.
    - **Rủi ro:** generator không phủ overlays blocked/degraded.
    - **Phụ thuộc/cổng:** 6.1.
    - _Property 11; Requirements: 8.1, 8.2_

  - [x] 6.5 **[CODE — PBT]** Viết property test cho **Property 12: Rollback dùng confirmed route và giữ degraded**.
    - Sinh histories có confirmed routes; rollback chọn latest đúng group, audit đủ fields và health hold `degraded` đến fresh gate pass.
    - **Xác minh:** tối thiểu 100 iterations gồm transition xen kẽ nhiều group.
    - **Rủi ro:** history generator không phân biệt confirmed/unconfirmed route.
    - **Phụ thuộc/cổng:** 6.2.
    - _Property 12; Requirements: 8.4, 8.5_

  - [x] 6.6 **[CODE — PBT]** Viết property test cho **Property 9: Fresh gate là complete, fresh và fail-closed**.
    - Sinh evidence set; promotion chỉ được phép khi đủ kind, cùng plan/target, fresh và pass; nếu không phải trả unmet conditions cho mọi group.
    - **Xác minh:** tối thiểu 100 iterations, gồm adverse evidence invalidate approval.
    - **Rủi ro:** không phủ stale timestamp/cross-target set.
    - **Phụ thuộc/cổng:** 6.3.
    - _Property 9; Requirements: 6.3, 10.1, 10.2, 10.3_

- [ ] 7. Wiring final postgres-only, integration tests và release gates
  - Final mode là gate code + operator decision, không phải một migration tự động.
  - _Requirements: 2.4, 5.1–5.5, 6.4, 7.4, 8.3, 9.1–9.3, 10.1–10.4_

  - [x] 7.1 **[CODE]** Wire control plane, router, coordinator, health và startup thành một runtime path có feature/config gates; thêm final no-fallback validator.
    - Trong final mode enforce `postgres`, fallback SQLite false/unset, secret ref hợp lệ, không mở/đòi `dbFile` cho primary và startup fail-closed khi PostgreSQL probe lỗi. SQLite retirement checker chỉ phát `retirement-ready`, không xóa file/data.
    - **Xác minh:** integration harness chứng minh all-group postgres primary, final config reject fallback/dbFile/missing probe, và retention/restore/fresh gate thiếu thì không `final-postgres-only`.
    - **Rủi ro:** final mode vẫn đạt SQLite path hoặc retirement checker xóa artifact sớm.
    - **Phụ thuộc/cổng:** 4.1–4.3, 5.1, 6.1–6.3; operator cổng 5 quyết định final activation/retirement.
    - _Requirements: 2.4, 6.4, 8.3, 10.1–10.4_

  - [x] 7.2 **[CODE — Integration]** Viết isolated PostgreSQL integration/smoke suite cho provision/TLS/least privilege, ordered migrations, representative manifest backfill/reconciliation, dual-write bake, alert delivery mock, V3 evidence và rollback route-switch rehearsal.
    - Mỗi test tạo target isolated; không dùng production target/secret/data và không tự thực thi external operator actions.
    - **Xác minh:** suite chạy non-interactive, teardown sạch, evidence redacted và no secret in logs.
    - **Rủi ro:** test phụ thuộc shared DB hoặc không mô phỏng failure path quan trọng.
    - **Phụ thuộc/cổng:** 2.1–2.3, 3.1–3.3, 4.1–4.3, 5.1, 6.1–6.3, 7.1.
    - _Requirements: 2.1–2.4, 3.1–3.3, 4.1–4.5, 5.1–5.5, 7.1–7.4, 8.3–8.5, 9.1–9.3_

  - [x] 7.3 **[CODE — Release gates]** Thêm automated release gate tập hợp inventory verifier, targeted `tests/server-v4/runtimePersistence.test.js`, test mới cho từng module, typecheck, lint, build, fresh-gate artifact schema validation và mandatory-safety-test policy.
    - Gate phải phân biệt code checks với operator evidence; historical docs/tests không thể pass production approval; không chứa lệnh push. Gate phải fail nếu thiếu kết quả pass của bất kỳ Property 1–13 safety PBT, hoặc deterministic equivalent được ghi nhận và phê duyệt theo release policy.
    - **Xác minh:** CI fixture all-pass và từng failing gate đều fail với reason cụ thể, bao gồm missing/stale evidence, thiếu mandatory property result và no-push assertion ở automation scripts.
    - **Rủi ro:** release gate green giả vì skip target test, dùng evidence cũ hoặc coi PBT optional là đủ cho production.
    - **Phụ thuộc/cổng:** 1.2, 2.1–7.2; release approver review outputs trước operator promotion.
    - _Requirements: 1.1–1.4, 5.3–5.5, 6.3, 8.1–8.5, 10.1–10.4_

  - [x] 7.4 **[CODE — R6.4 completion record]** Hiện thực production-cutover completion recorder và acceptance test, chỉ tạo immutable completion record khi **mọi** rollout group được khai báo trong `CutoverPlan` đang ở `postgres-primary` và health cấp environment là `ready`.
    - Recorder phải đối chiếu tập group thực tế với tập declared group (không thiếu, không dư), liên kết `planId`, `targetEnvironmentId`, final fresh-gate evidence, group-route evidence, environment-health evidence, effective timestamp và authorized release approver; mọi điều kiện không đạt phải từ chối ghi record với unmet-condition audit.
    - **Xác minh:** acceptance test pass cho tập declared groups đầy đủ đều `postgres-primary` + environment `ready`; test phải từ chối record khi thiếu group, group còn SQLite/dual-write/rollback, group không khai báo, environment `blocked`/`degraded`, hoặc final gate evidence thiếu/stale/cross-target.
    - **Rủi ro:** đánh dấu completed khi chỉ một subset group được promote hoặc health environment chưa sẵn sàng.
    - **Phụ thuộc/cổng:** 4.1, 6.1, 6.3, 7.1, 7.3; operator promotion vẫn bị chặn bởi cổng vận hành 5.
    - _Requirements: 6.1–6.4, 8.1, 10.1–10.4_

- [ ] 8. Final release checkpoint — chỉ sau 7.3 và 7.4
  - **Dependency:** Task 8 không được chạy cho đến khi **cả 7.3 và 7.4** hoàn tất; đây là final wave duy nhất sau hai task đó.
  - **Owner:** release owner; security/data/operator owner phải ký phần evidence thuộc trách nhiệm của mình. Coding agent không được thực hiện operator action, commit hoặc push.
  - **Required test/gate list:** inventory/staging verifier + `git diff --check`; all mandatory Property 1–13 PBT hoặc deterministic equivalent đã được phê duyệt; targeted `tests/server-v4/runtimePersistence.test.js`; test mới của mọi module cutover; isolated PostgreSQL integration/smoke suite; typecheck, lint, build; release gate 7.3; fresh-gate, V3 isolation, rollback/restore, retention và final no-fallback evidence.
  - **Output artifacts:** immutable release-gate result, manifest test results/seeds hoặc documented deterministic-equivalence justifications, redacted evidence ledger, approver audit, no-push assertion, và production-cutover completion record từ 7.4 liên kết đúng `planId` + `targetEnvironmentId`.
  - **Fail conditions:** bất kỳ test/gate fail hoặc bị skip; evidence thiếu/stale/cross-plan/cross-target/`blocked`/`degraded`; một rollout group declared không `postgres-primary`; environment health không `ready`; completion record thiếu hoặc không khớp evidence. Khi fail phải giữ promotion/completion `blocked`, nêu unmet conditions và không suy đoán target details.
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- **Release policy cho production promotion:** Property 1–13 là mandatory safety PBT và các task tương ứng (1.3, 2.4–2.6, 3.4–3.5, 4.4–4.6, 5.2, 6.4–6.6) không được skip để xin phê duyệt production. Nếu một property không thể chạy PBT, deterministic equivalent chỉ được chấp nhận khi release artifact ghi property number, lý do kỹ thuật, test matrix/fixtures/seed tương đương, phạm vi bao phủ và approval của release owner; 7.3 và checkpoint 8 phải fail nếu thiếu record này hoặc test equivalent không pass.
- Các item **[OPERATOR — chặn]** là điều kiện external production, không phải lệnh cho coding agent và phải chờ target details/phê duyệt do operator cung cấp.
- Không có task nào cho phép commit/push trong pha tạo kế hoạch; riêng chuỗi commit ở cổng vận hành 1 dùng commit scoped và **cấm push**.
- Mọi artifact/evidence/log phải redaction secret; chỉ `secretRef`, version/rotation timestamp hoặc fingerprint không đảo ngược được phép.
- Tất cả transition production phải dùng fresh evidence cùng `planId` + `targetEnvironmentId`, được thu thập sau `plan.startedAt`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "2.3"] },
    { "id": 2, "tasks": ["1.3", "2.2", "2.4", "2.6"] },
    { "id": 3, "tasks": ["2.5", "3.1"] },
    { "id": 4, "tasks": ["3.2"] },
    { "id": 5, "tasks": ["3.3", "3.4"] },
    { "id": 6, "tasks": ["3.5", "4.1"] },
    { "id": 7, "tasks": ["4.2", "4.6"] },
    { "id": 8, "tasks": ["4.3", "4.4", "5.1"] },
    { "id": 9, "tasks": ["4.5", "5.2", "6.1"] },
    { "id": 10, "tasks": ["6.2"] },
    { "id": 11, "tasks": ["6.3", "6.4", "6.5"] },
    { "id": 12, "tasks": ["6.6", "7.1"] },
    { "id": 13, "tasks": ["7.2"] },
    { "id": 14, "tasks": ["7.3"] },
    { "id": 15, "tasks": ["7.4"] },
    { "id": 16, "tasks": ["8"] }
  ]
}
```