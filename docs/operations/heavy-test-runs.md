# Chạy test nặng an toàn

Mục đích: chạy toàn bộ vitest, build và Playwright trên máy dev mà không làm đơ máy hoặc làm Kiro thoát đột ngột. Bối cảnh: vitest mặc định mở CPU-1 tiến trình con jsdom (máy 8 CPU là 7 tiến trình, mỗi tiến trình 0,5–1,5 GB); chạy song song với `vite build` (~4 GB) hoặc Playwright 2 worker từng làm máy hết bộ nhớ ("Committing semi space failed").

## Lệnh

| Lệnh | Làm gì |
|------|--------|
| `pnpm test:safe` | vitest frontend (`vitest.frontend.config.mjs`), chia 4 lô `--shard=i/4` chạy lần lượt |
| `pnpm test:safe:server` | `tests/server-v4 --environment node`, 2 lô |
| `pnpm test:safe:rest` | các file còn lại của config mặc định `vite.config.js` (không thuộc server/frontend: `tests/**/*.test.ts` ngoài server-v4, `tests/apps*`, `tests/server.*`, `tests/e2e.*`, `tests/scripts/**`, `tests/*.test.mjs`...), chạy bằng `vite.config.js` nên môi trường theo `environmentMatchGlobs` như `pnpm test:all`; 2 lô |
| `pnpm test:safe:all` | server → frontend → rest, lần lượt (không song song); tổng file 3 nhóm phải bằng số file của config mặc định |
| `pnpm build:safe` | `build:server-v4` → `vite build` (`NODE_OPTIONS=--max-old-space-size=4096`) → `build:server-v4` lại (vì `vite build` xóa `dist/server-v4`). Không chạy hook `prebuild` (`check-server`, `healthcheck`) |

Tham số: `--shards N`, `--forks N`, bộ lọc file sau `--`, ví dụ `pnpm test:safe -- tests/importWorkspace` hoặc `pnpm test:safe:server -- tests/server-v4/declarations --shards 1`. Bộ lọc của chế độ server thay cho thư mục mặc định `tests/server-v4`; bộ lọc của rest chọn trong danh sách rest (chuỗi con, như vitest).

Cách chia nhóm (chế độ `rest` và `all`): trước khi chạy, script gọi `vitest list --filesOnly` cho `vite.config.js` và `vitest.frontend.config.mjs` (log + JSON ở `list-*.log`/`list-*.json` trong thư mục log). Server = file có `tests/server-v4`, frontend = danh sách của config frontend, rest = phần còn lại. Dòng `Phân nhóm ...` in số file từng nhóm; nếu frontend trùng server hoặc có file config mặc định không thấy thì in file lệch và dừng (mã 1). Rest tự chia lô theo danh sách file (không dùng `--shard`); file khác có tên chứa tên file của lô (vd. `a.test.ts` và `a.test.tsx`, vì vitest lọc theo chuỗi con) được `--exclude`. Cuối lượt `all` không bộ lọc, tổng file đã chạy phải bằng số file của config mặc định, khác thì mã 1.

Mỗi lô in đúng một dòng tóm tắt (số file/test pass/fail/skip, thời gian, số fork, RAM trống thấp nhất). Log đầy đủ ở `.tmp/test-runs/<thời điểm>-<chế độ>/<nhóm>-shard-<i>.log` (build: `build-step-<i>.log`), tổng hợp ở `summary.json` cùng thư mục (có số file từng nhóm ở `partition`). Cuối lượt in tổng và danh sách file fail. Mã thoát: 0 pass, 1 có fail (hoặc không có file test nào khớp bộ lọc), 2 đang có lượt nặng khác, 130 khi Ctrl+C.

## Cơ chế bảo vệ

- Khóa `.tmp/heavy-run.lock` (JSON: `pid`, `label`, `startedAt`), dùng chung cho `test:safe*` và `build:safe`. Khóa của PID còn sống → in "Đang có lượt test nặng khác chạy (PID …)" và thoát mã 2. Khóa của PID đã chết hoặc file hỏng → tự xóa. Khóa được xóa khi kết thúc, khi lỗi và khi Ctrl+C (cây tiến trình con bị dừng bằng `taskkill /T`).
- Trước mỗi lô/bước kiểm `os.freemem()`. Dưới ngưỡng (mặc định 3072 MB, env `TEST_SAFE_MIN_FREE_MB`) thì chờ tối đa 60 giây; vẫn thấp thì chạy lô đó với 1 fork và in cảnh báo. RAM trống được lấy mẫu mỗi 5 giây.
- `os.freemem()` là RAM vật lý trống, không phải commit charge của Windows. Lỗi "Committing semi space failed" có thể xảy ra khi pagefile nhỏ dù RAM trống còn nhiều; khi đó giảm `--forks`.

## Giới hạn mặc định trong cấu hình

- `vite.config.js` khối `test` (frontend config kế thừa qua `mergeConfig`): `maxWorkers = max(1, min(4, floor(CPU/2)))`, `minWorkers: 1`, `poolOptions.forks.execArgv: ['--max-old-space-size=2048']`. Logic ở `scripts/lib/vitestPoolOptions.mjs`.
- Ghi đè: `VITEST_MAX_FORKS=N` (vitest tự map vào `poolOptions.forks.maxForks`, ưu tiên cao nhất), CLI `--maxWorkers=N` (chạy được vì `minWorkers` là 1), `VITEST_FORK_HEAP_MB=N` (`0` = bỏ giới hạn heap).
- Khi có `CI` và không đặt env ghi đè: giữ mặc định của vitest (không giới hạn fork, không giới hạn heap).
- Lý do không đặt `poolOptions.forks.maxForks` trong config: vitest 2.1 ưu tiên `maxForks` hơn `maxWorkers`, nên CLI `--maxWorkers` sẽ bị bỏ qua mà không báo.
- Playwright (`playwright.config.mjs`, `playwright.runtime.config.mjs`): `workers: 1` khi chạy cục bộ, CI giữ mặc định; `--workers=N` trên CLI vẫn ghi đè.

## Quy tắc cho agent

1. Test/build nặng chỉ chạy qua `pnpm test:safe`, `pnpm test:safe:server`, `pnpm test:safe:rest`, `pnpm test:safe:all`, `pnpm build:safe`. Xác nhận "toàn bộ test xanh" phải dùng `test:safe:all` (đủ 3 nhóm). Một hai file test thì vẫn dùng `pnpm exec vitest run <file>`.
2. Không chạy hai lượt test/build nặng cùng lúc, kể cả ở hai terminal hoặc hai sub-agent. Gặp mã thoát 2 thì chờ, không xóa khóa của PID còn sống.
3. Playwright chạy `--workers=1` (mặc định cục bộ), không chạy cùng lúc với `test:safe*` hoặc `build:safe`.
4. Không giao song song cho nhiều sub-agent các bước có test nặng; xếp chúng tuần tự.

## Kết quả đo (2026-11-23, 8 CPU, RAM 31,8 GB, lúc bắt đầu còn ~12 GB trống)

| Lượt | Lô | Thời gian | RAM trống thấp nhất | Kết quả |
|------|----|-----------|---------------------|---------|
| `test:safe:server` | 2 × 4 fork | 30,9 s + 26,3 s = 57,3 s | 11,5 GB | 111 file, 882 pass, 1 skip |
| `test:safe` | 4 × 4 fork | 63,8 + 69,3 + 68,9 + 67,7 = 269,8 s | 11,4 GB | 398 file, 2055 pass, 9 skip, 1 fail chập chờn (`cng-04x`) |
| `build:safe` | 3 bước | 4,3 s + 9,0 s + 4,5 s | 11,6 GB | pass |

Lệnh `pnpm test:safe` chạy khi `test:safe:server` đang giữ khóa thoát mã 2 sau 1,7 s.
