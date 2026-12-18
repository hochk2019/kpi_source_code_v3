# perf-read-speedup — design

Hợp đồng kỹ thuật. Người thực thi KHÔNG thiết kế lại, không đổi ngữ nghĩa số liệu.
Mọi đoạn SQL/kỹ thuật dưới đây đã được chứng minh trên dữ liệu thật (probe trong `.cutover/`).

## 1. Task A1 — đẩy bộ lọc id vào view ở trang Tờ khai (server)

File: `server-v4/src/modules/declarations/postgresDeclarationPageStore.ts`.

### A1a. readRowsByIds (hiện ~440ms → mục tiêu < 60ms)

Trong `READ_PAGE_ROWS_BY_IDS_SQL`, đoạn join:

```
LEFT JOIN declaration_operator_view v ON v.declaration_id = d.id
```

đổi thành (thêm điều kiện dư thừa về mặt ngữ nghĩa nhưng giúp planner lọc view sớm):

```
LEFT JOIN declaration_operator_view v ON v.declaration_id = d.id AND v.declaration_id = ANY($1::text[])
```

ĐÃ CHỨNG MINH (`.cutover/probe-perf-fix.tmp.mjs`): 448ms → 24ms, hash kết quả giống hệt.
Không được đổi gì khác trong câu SQL. Không sửa view trong migration (view đã áp dụng —
AGENTS.md cấm sửa migration đã chạy; và không cần thiết).

### A1b. readStrip (hiện ~180ms → mục tiêu < 80ms)

Câu strip join cùng view nhưng lọc theo KỲ, không có sẵn danh sách id. Đã chứng minh
biến thể đạt 43ms: thêm vào điều kiện join:

```
AND v.declaration_id = ANY(ARRAY(SELECT dd.id FROM declarations dd
  WHERE dd.deleted_at IS NULL AND dd.declared_at >= $<tuNgay>::date AND dd.declared_at <= $<denNgay>::date))
```

trong đó các tham số ngày dùng đúng tham số sẵn có của câu strip (đọc code hiện tại để biết
chỉ số $n — KHÔNG hardcode sai). LATERAL đã thử và KHÔNG giúp (180ms) — không dùng.

Test: file test hiện có của page store phải xanh; thêm test SQL-level (mock pool) khẳng định
câu rows chứa `v.declaration_id = ANY($1::text[])` và câu strip chứa `ANY(ARRAY(SELECT dd.id`.

## 2. Task A2 — chi tiết tờ khai không quét toàn bảng (server)

`DeclarationsRepository.readDeclarationByIdentifier`
(server-v4/src/modules/declarations/DeclarationsRepository.ts:150) hiện gọi
`this.reader.readDeclarationRows()` (toàn bảng) rồi tìm. Reader PostgreSQL đã có sẵn
`readDeclarationRowsByKeys` và `readDeclarationRowsBySoTk` (postgresDeclarationAsyncReader.ts:154,208).

Cách sửa:
1. Chuẩn hoá identifier như hiện tại. Nếu identifier có dạng key (`<so>_<branch>`):
   gọi `readDeclarationRowsByKeys([key])` khi reader hỗ trợ; tìm exact trong kết quả.
   Không thấy thì thử tiếp nhánh so_tk như dưới (hành vi hiện tại cũng thử nhiều dạng).
2. Nếu không phải key / không thấy: gọi `readDeclarationRowsBySoTk([identifier])` khi reader hỗ trợ.
3. Reader không hỗ trợ (SQLite/noop): fallback đọc toàn bảng như cũ — hành vi giữ nguyên.
4. Ngữ nghĩa khớp (exact key trước, so_tk sau, thứ tự ưu tiên, xử lý xoá mềm) phải GIỮ NGUYÊN
   như code hiện tại — đọc kỹ thân hàm trước khi sửa. Bản ghi trả về phải qua `sanitizeDeclaration`
   giống hệt hiện tại.

Lưu ý bẫy trong `readDeclarationRowsByKeys`/`BySoTk` hiện có: khi `conditions.length === 0`
hoặc query lỗi, chúng fallback `readDeclarationRows()` TOÀN BẢNG — với mục đích của A2 thì
không sao (đúng ngữ nghĩa, chỉ chậm trong trường hợp hiếm), nhưng phải ghi chú trong code.

Inventory caller bắt buộc (`git grep readDeclarationByIdentifier`):
- declarationsRoutes.ts:320 (findByKey → màn chi tiết)
- declarationsService.ts:163 (listDeclarationEvents — lịch sử tờ khai)
- các nơi khác nếu grep thấy — tất cả đều hưởng lợi cùng một sửa.

Test: test hiện có của repository/service phải xanh. Thêm test với fake reader đếm số lần
`readDeclarationRows` được gọi: với key hợp lệ phải là 0 lần.

## 3. Task B1 — ghi nhớ normalizeKey (domain, dùng chung server+client)

File: `packages/domain/src/co.js` (~dòng 151, 225).

`normalizeKey` bỏ dấu/gấp khoảng trắng của TÊN CỘT — giá trị đầu vào chỉ có vài chục biến thể
nhưng bị gọi hàng trăm nghìn lần (mỗi dòng tờ khai × mỗi cột). Thêm memo theo chuỗi đầu vào:

```js
const normalizeKeyMemo = new Map();
// trong normalizeKey: tra Map trước; miss thì tính rồi set. Map tối đa 2000 entries —
// đầy thì clear() (đơn giản, đủ an toàn vì tập tên cột nhỏ).
```

Phải thuần hàm: cùng input → cùng output, không phụ thuộc thứ tự gọi. Đầu ra hàm không đổi.
Test: test co.js hiện có phải xanh; thêm test gọi 2 lần cùng input cho output identical.

## 4. Task B2 — lọc trước khi tính trong buildReportData (domain)

File: `packages/domain/src/reportingLegacyMath.js`, hàm build report (~dòng 950-1100).

Bằng chứng an toàn (F2 trong requirements): `comparisonRows` chỉ nuôi `computeStatsInRange`
được gọi đúng một lần với khoảng kỳ trước [prevFromISO, prevToISO]; mọi tiêu thụ khác
(typeCodeItems, officeAcc, staff/teams) đều nằm SAU lệnh `continue` lọc ngày.

Sửa: ngay ĐẦU vòng lặp duyệt rows, trước mọi tính toán KPI/license/C-O:

```
// chi khi CA start va end deu co:
//   rangeMs = end - start + 1 ngay (dung cong thuc y het khoi comparison hien tai)
//   prevStart = start - rangeMs  (theo cong thuc hien tai: prevEnd = start - 1 ngay;
//                                 prevStart = prevEnd - rangeMs + 1 ngay)
//   neu date hop le va (date < prevStart hoac date > end) → continue (bo qua hoan toan)
//   dong khong co date hop le: giu lai nhu hien tai (an toan hon: de qua nhu cu —
//   vi hien tai chung duoc push vao comparisonRows nhung computeStatsInRange bo qua NaN;
//   giu nguyen chung ton it chi phi nhung dam bao khong doi ngau nhien nao khac)
```

CẢNH BÁO then chốt: phải dùng ĐÚNG công thức prevStart/prevEnd như khối comparison hiện tại
(sao chép nguyên văn cách tính tại reportingLegacyMath.js ~dòng 1853-1856:
`rangeMs = end-start+1 ngày; prevEnd = start-1 ngày; prevStart = prevEnd-rangeMs+1 ngày`,
so sánh cùng kiểu toán tử/kiểu dữ liệu như vòng lặp hiện tại).
Sai một ngày = lệch số liệu so sánh kỳ trước. Khi thiếu start hoặc end: không lọc gì (như cũ).
NGUYÊN TẮC AN TOÀN: thừa một dòng trong tập tính toán KHÔNG bao giờ đổi kết quả (dòng thừa
bị lọc lại y như cũ ở các bước sau); thiếu một dòng là sai số liệu. Nếu không chắc về múi giờ
hay biên ngày, hãy nới biên RA (lùi prevStart thêm 1 ngày) — chi phí nhỏ, an toàn tuyệt đối.
Đã kiểm chứng (lead, 18/12): mọi tính toán trong vòng lặp là row-local — sanitizeRow,
resolveRuleEntry(timeline, date), computeKPI, resolveTeamMember(timeline,…), computeLicenseSnapshot
đều chỉ phụ thuộc chính dòng đó và các timeline đầu vào; không có đọc state luỹ kế giữa các dòng,
không có dedupe theo khoá tờ khai trong vòng lặp. comparisonRows chỉ được tiêu thụ bởi
computeStatsInRange (một lần, khoảng kỳ trước).

Test bắt buộc (golden, viết TRƯỚC khi sửa — xem tasks.md):
test golden-master trong `tests/` dựng dataset synthetic nhỏ có tờ khai ở NHIỀU tháng,
gọi pipeline report cho kỳ 1 tháng; kỳ vọng payload byte-identical trước/sau sửa.
Chạy test này xanh TRƯỚC khi sửa, vẫn xanh SAU khi sửa — đó là bằng chứng R6 ở mức unit.

## 5. Task D — cache read-model báo cáo, vô hiệu theo ghi (server)

### 5.1. Bộ đếm phiên bản dữ liệu (choke-point)

Module mới `server-v4/src/modules/reporting/pgWriteVersion.ts` (hoặc tên tương đương):

- Biến đếm trong tiến trình `dataVersion` khởi đầu 0; `getDataVersion()`, `bumpDataVersion()`.
- Patch điểm nghẽn `pg`: một lần duy nhất khi server khởi động (import sớm trong build-v4-app
  hoặc entry), wrap `Pool.prototype.query` và `Client.prototype.query` của package `pg`:
  sau khi query THÀNH CÔNG, nếu động từ đầu của câu SQL (bỏ khoảng trắng/comment `--`/`/* */`
  đầu câu, lấy từ đầu tiên, uppercase) thuộc tập WRITE_VERBS thì bump.
  - WRITE_VERBS = INSERT, UPDATE, DELETE, MERGE, CREATE, ALTER, DROP, TRUNCATE, WITH, COPY,
    DO, GRANT, REVOKE, LOCK.
  - KHÔNG bump: SELECT, SHOW, SET, BEGIN, COMMIT, ROLLBACK, SAVEPOINT, RELEASE, START, END,
    ABORT, DISCARD, EXPLAIN, LISTEN, UNLISTEN, NOTIFY, VALUES, và mọi từ khác không thuộc
    WRITE_VERBS.
  - WITH có thể là đọc nhưng cũng có thể ghi (CTE ghi) — bump (false positive vô hại:
    chỉ tính lại cache; false negative = sai số liệu, không được phép).
  - Query lỗi không bump cũng được (ghi thất bại không đổi dữ liệu); bump thừa không sao.
  - Patch phải idempotent (gắn cờ symbol trên prototype — import hai lần không wrap chồng).
  - object query ({text}) và text query đều phải xử lý.

Vì sao đúng toàn hệ thống: MỌI ghi vào kho PostgreSQL trong hệ thống đều đi qua pg Pool/Client
trong cùng một tiến trình API (kiến trúc hiện tại: một tiến trình API duy nhất — SQLite chỉ
là fallback dev/test). Ghi qua psql tay không được cover — ghi rõ trong comment là giới hạn
đã biết, không phải đường dùng thật.

### 5.2. Cache read-model

Trong `reportingService.ts` (getView) và đường detail (cng-j9pl):

- Khoá cache: `JSON.stringify([from ?? '', to ?? '', ruleId ?? ''])` — ruleId đã resolve
  hiệu lực (sau khi quy về bộ áp dụng như hiện tại), không phụ thuộc tham số rows
  (cache lưu read model ĐẦY ĐỦ trước khi strip rows; rows=0 chỉ cắt lúc trả).
- Entry: `{ version, payload, createdAt }`. Hit khi `version === getDataVersion()`.
- LRU tối đa 12 entries (xoá entry cũ nhất khi đầy). Không TTL — version là điều kiện duy nhất.
- Chỉ bật khi persistenceMode postgres; SQLite/noop: bỏ qua cache hoàn toàn (R9).
- `readReportingSnapshot` vẫn chạy như cũ khi miss — không đổi đường tính.
- Endpoint `/api/v4/reporting/detail` phải dùng chung cache này thay vì build lại toàn bộ
  (đóng cng-j9pl): cùng khoá (from,to,ruleId) — hit thì lấy rows chi tiết từ read model đã cache.
- Log một dòng mức info khi hit/miss? KHÔNG — log spam. Chỉ expose counter nội bộ cho test.

### 5.3. Test bắt buộc cho D

1. Write-bump test: gọi trực tiếp một Pool mới tới DB test, chạy INSERT → version tăng;
   SELECT → không tăng; BEGIN/COMMIT → không tăng; UPDATE qua client checkout
   (pool.connect) → tăng.
2. Cache behavioural test (service level, store giả): cùng tham số gọi 2 lần → snapshot
   builder chỉ chạy 1 lần; sau bump → chạy lại.
3. KHÔNG được cache khi SQLite mode.

## 6. Task C — một request /reporting/view mỗi lần mở trang (client)

Bằng chứng E2: xem `.cutover/p0-baseline-perf.tmp.log` — mục "Bao cao thang 12/2026" liệt kê
mọi request kèm URL đầy đủ. HAI request view xuất hiện; so sánh query string của chúng để biết
chính xác khác nhau tham số nào (ruleId rỗng vs explicit, hoặc trùng hệt).

Khung phân tích đã biết (src/components/reporting/useReportViewerReadModel.js):
- Dedupe inflight theo khoá `[from,to,ruleId,rows]` tồn tại nhưng CHỈ chặn trùng khi cùng khoá.
- Comment cng-vz4r: transition ""→rule đã tải được xử lý bằng effectiveRuleId quy về "" —
  nhưng guard `lastSettledRef` chỉ cập nhật SAU KHI settle, nên effect chạy lại TRONG LÚC
  request đầu còn đang bay vẫn phát sinh fetch mới nếu khoá query đổi.
- ReportViewer.tsx:618 có đường fetch rows:true RIÊNG cho xuất báo cáo (lazy, chỉ khi bấm) —
  không phải nguồn gọi kép lúc mở trang, đừng động vào.

Sửa theo hướng: nguồn sự thật duy nhất — effectiveRuleId phải ổn định xuyên suốt quá trình
tải bộ quy tắc (không đổi ""↔explicit cho cùng một bộ), và/hoặc dedupe phải nhận ra hai khoá
tương đương (ruleId rỗng == bộ đang áp dụng). KHÔNG được làm mất tính năng so sánh với bộ
quy tắc khác (shouldLoadBaseline vẫn đúng khi xem bộ không phải bộ áp dụng).

Test: cập nhật/viết test hook — giả lập rules resolve chậm; khẳng định chỉ một lần gọi
fetchReportingViewModel với cùng tham số hiệu lực. Test hiện có của hook phải xanh.

## 7. Bằng chứng nghiệm thu (lead session làm, không phải agent)

- Golden master thật: `.cutover/perf-golden/manifest.json` (chụp trên bản cũ trước khi sửa).
  Sau khi sửa: chụp lại đúng 4+1 kịch bản — hash phải trùng từng cái một.
- Kịch bản nhất quán cache: tạo phiếu ACCEPT → hash view đổi → xoá phiếu → hash về đúng gốc.
- Đo lại `.cutover/probe-perf.tmp.mjs` và `.cutover/probe-perf-prof.tmp.mjs`: so sánh trước/sau.
