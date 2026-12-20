# Bản chạy chính thức KPI v4 trên Docker (máy này)

Dựng 21/12/2026. Thay cho bản v3 (`E:\GPT\kpi_source_code_v3`). Không đụng stack `congno-*` và kho thử `kpi-cutover-*`.

## Địa chỉ

- Máy này: http://127.0.0.1:5000 — máy khác trong mạng LAN: http://192.168.1.114:5000
- Tài khoản: giữ nguyên tài khoản và mật khẩu của v3 (đã chuyển nguyên mã băm mật khẩu).
- Người chưa đăng nhập xem được Báo cáo KPI ở chế độ khách (giống máy thử).

## Thành phần

| Container | Việc | Cổng |
|---|---|---|
| `kpi-app` | nginx: giao diện + chuyển `/api` | 5000 (mọi máy LAN) |
| `kpi-api` | máy chủ v4 | chỉ trong mạng Docker |
| `kpi-prod-db` | PostgreSQL 16 (ổ dữ liệu `kpi_prod_pg_data`) | 127.0.0.1:25434 (chỉ máy này) |

- Bí mật: `.env.prod.local` (mật khẩu PG, khoá ký file xuất…) và `.prod/secrets/config-encryption.key` (khoá mã hoá mật khẩu ECUS). Cả hai nằm ngoài git. **Mất khoá mã hoá thì phải nhập lại mật khẩu ECUS.**
- Sao lưu tự động 03:00 hằng đêm, giữ 14 bản, ghi ra `E:\GPT\kpi_prod_backups` (Quản trị → Sao lưu).
- ECUS: kết nối SQL Server `Server` (192.168.1.37) — container được ánh xạ tên này. Máy SQL đổi IP thì sửa `KPI_PROD_ECUS_SERVER_IP` trong `.env.prod.local` rồi `up -d`.
- Container tự chạy lại khi Docker Desktop khởi động (`restart: unless-stopped`). Docker Desktop cần bật "Start when you sign in".

## Lệnh thường dùng (PowerShell, tại `E:\GPT\kpi_source_code_v4`)

```powershell
docker compose --env-file .env.prod.local ps                 # xem trạng thái
docker compose --env-file .env.prod.local logs -f kpi-api    # xem nhật ký máy chủ
docker compose --env-file .env.prod.local up -d --build      # cập nhật mã mới (build lại 2 image)
docker compose --env-file .env.prod.local stop               # tạm dừng
docker compose --env-file .env.prod.local start              # chạy lại
```

Cập nhật mã có migration mới: build lại, rồi `node scripts/prod/run-schema-migrations.mjs` (cần `pnpm run build:server-v4` trên máy) trước khi `up -d`.

Máy khác trong LAN không mở được trang: mở cổng 5000 trên tường lửa Windows (PowerShell quản trị):
`netsh advfirewall firewall add rule name="KPI v4 5000" dir=in action=allow protocol=TCP localport=5000`

## Dựng lại từ đầu + chuyển dữ liệu v3 (khi cần làm lại)

Chỉ làm khi chắc chắn muốn bỏ dữ liệu đang có trong bản chính thức (sao lưu trước).

1. Dừng v3 để dữ liệu không đổi nữa, chép 3 file `storage.sqlite`, `storage.sqlite-wal`, `storage.sqlite-shm` của `E:\GPT\kpi_source_code_v3\server\data` sang `.tmp\v3-data\` (chép cùng lúc cả 3 file).
2. `pnpm run build:server-v4`
3. Xoá kho cũ: `docker compose --env-file .env.prod.local rm -sf kpi-api kpi-app kpi-prod-db` rồi `docker volume rm kpi_prod_pg_data`.
4. `docker compose --env-file .env.prod.local up -d kpi-prod-db` — chờ "healthy".
5. `node scripts/prod/run-schema-migrations.mjs` (áp migration + giao bảng cho tài khoản ứng dụng).
6. `node scripts/migrate-v3/run.mjs --source .tmp/v3-data/storage.sqlite` (chạy thử, đọc báo cáo) rồi thêm `--apply`.
7. `node scripts/migrate-v3/copy-ecus-machines.mjs` và `node scripts/migrate-v3/apply-ecus-password.mjs`.
8. `docker compose --env-file .env.prod.local up -d` — ECUS tự đồng bộ; muốn có ngay dữ liệu sau ngày cuối của v3 thì vào Tờ khai → Đồng bộ ngay.

## Công cụ chuyển dữ liệu làm gì

`scripts/migrate-v3/` đọc bản sao kho v3 (chỉ đọc) và danh sách Tổ đội thật trên máy thử (chỉ đọc), ghi qua chính các kho ghi của v4:

- Tổ đội: theo danh sách Lan dựng trên máy thử, **bỏ 5 nhân viên giả** (Vũ Đức Thắng, Đỗ Thị Lan, Phạm Quốc Bảo, Lê Thị Mai, Trần Văn Minh); thêm "Hà My" (có ở v3, đã nghỉ) như người đã nghỉ từ 01/06/2026.
- Tên tắt v3 ("Học", "Hà Bé"…) đổi sang họ tên đầy đủ và giữ làm tên gọi khác; "Team 1/2/3" → "Tổ 1/2/3", nhóm "Thúy Hà" → "Quản lý". Bảng đối chiếu: `scripts/migrate-v3/mapping.mjs`.
- Tờ khai (giữ trạng thái đã rà soát, đã xoá, lịch sử sửa tay), phân công MST (+ lịch sử), phiếu điểm, tài khoản, quy tắc KPI v3 (áp cho mọi ngày như v3), cài đặt điểm cộng trừ, cấu hình C/O và cảnh báo, đại lý hải quan.
- Từ máy thử: kết nối ECUS (dạng v4), danh mục đại lý, máy ECUS → nhân viên.
- Không chuyển: nhật ký xuất file, nhật ký thao tác, lịch sử nhập, cấu hình AI và bố cục giao diện của v3 (vẫn còn trong bản sao v3).
