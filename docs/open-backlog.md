# Open Backlog

## Trợ lý KPI

Đã phát hành cng-8eb6 và cng-rhb9 trên Docker. BGE-M3 tìm trong hướng dẫn tích hợp. [Kết quả và giới hạn](../.kiro/specs/ai-assistant/progress.md).

## Nhập tờ khai

Đã phát hành cng-0452 trên Docker cùng commit `ed61f418`. Đã đối chiếu và lưu phạm vi năm 2026 được duyệt. [Kết quả kiểm tra và hướng xử lý](../task.md#handoff).

Đã đóng `cng-t7rm`. Excel nhận đúng bản xóa mềm khi một bên thiếu nhánh và chỉ có một ứng viên. Đã kiểm tra chặn nhánh mâu thuẫn, chặn khác MST và ghi nhật ký khôi phục trên PostgreSQL thử.
- cng-5bos — Giữ quyền xem khi nhiều người nhập cùng một tờ chờ từ Excel.
- cng-f76k — Đối chiếu hàng chờ ECUS với bản lịch sử đang tính KPI và xác minh nguồn cho các tờ thiếu luồng.

## Rà soát hệ thống ngày 31/12/2026

[Kết quả theo trang, luồng nghiệp vụ và PostgreSQL](ra-soat-he-thong-2026-12-31.md).

- cng-wc1i — Kiểm tra lại tín hiệu báo thiếu đường dẫn từ công cụ đối chiếu API.
- cng-lbyz — Thống nhất cảnh báo sức khỏe API và trạng thái trên trang Quản trị.

## Quy tắc KPI

Đã cập nhật Docker cho cng-tjjz. Tờ mới nhận bốn nhãn cũ theo MST và ngày khai. Danh sách và chi tiết tờ khai hiện tên ngắn theo MST bên thuê. Xem kết quả đối chiếu Phoenix trong [Handoff](../task.md#handoff).

Đã nghiệm thu cng-xjbr trên kho thử. [Ngoại lệ giấy phép theo khách hàng, cách thử và ba tờ cần xác nhận trước khi hồi tố](../.kiro/specs/license-exceptions/progress.md).

Đã nghiệm thu bố cục Bộ quy tắc và xuất Excel một sheet cng-hpcd trên kho thử. [Cách dùng và đối chiếu KPI](../.kiro/specs/kpi-reconcile-and-rules/progress.md).

## Trợ lý AI

Đã nghiệm thu cng-sgaz, cng-ge4k và cng-2k05. [Cách dùng và giới hạn của gợi ý](../.kiro/specs/ai-assistant/progress.md).

Đã nghiệm thu cng-9ktz và cng-4amg trên kho thử. Trợ lý tra cứu theo quyền, tách sổ tay cá nhân và dùng chung, giải thích trong bốn hồ sơ. [Kết quả và giới hạn](../.kiro/specs/ai-assistant/progress.md).

Đợt 3 và 4 gồm bản tin vận hành cng-0tgf và cảnh báo trên chuông cng-qpst. Đã kiểm tra 5 đích điều hướng trên kho thử. [Cách dùng](../.kiro/specs/ai-assistant/progress.md).

## Khách dịch vụ và thực hiện tờ khai

Đã làm gọn khung chi tiết MST cng-0n3q trên kho thử. [Bố cục và cách mở từng tab](../.kiro/specs/mst-assignment-periods/progress.md).

Đã đưa khung chi tiết tờ khai mới lên kho thử cng-kv8r. [Bố cục và kết quả kiểm tra](../.kiro/specs/declarations-page-upgrade/progress.md).

Đã nghiệm thu danh mục chọn đại lý chung và xem trước KPI cng-3nrc trên kho thử. [Luồng sửa từng tờ, gán hàng loạt và kết quả](../.kiro/specs/declarations-page-upgrade/progress.md).

cng-1idv · [Đối chiếu bên thuê theo ngày và xem trước điểm trên kho thử](../.kiro/specs/mst-commercial-roles/progress.md). Dữ liệu thật giữ nguyên đến khi có yêu cầu phát hành và xác nhận riêng trên từng nhóm tờ.

Đã nghiệm thu mở hồ sơ trực tiếp từ danh sách cng-q90s. [Phạm vi và kết quả thử](../.kiro/specs/mst-commercial-roles/progress.md).

Hồ sơ đối tác mẫu A kèm nút chuyển nhanh cng-gqhw đã nghiệm thu trên môi trường thử. [Phạm vi kiểm tra](../.kiro/specs/mst-commercial-roles/progress.md).

Hồ sơ theo MST, tên viết tắt và đối chiếu quan hệ cng-0yvx được kiểm tra riêng trên kho thử. [Phạm vi, kết quả và giới hạn](../.kiro/specs/mst-commercial-roles/progress.md).

Đã nghiệm thu cng-easi trên kho thử. Hợp nhất Đối tác dịch vụ theo MST, liên thông phiếu và Excel theo ngày, giữ riêng công cụ tên và liên kết HQ. [Đối chiếu dữ liệu](../.kiro/specs/mst-commercial-roles/progress.md).

Đã nghiệm thu cng-tcxa trên kho thử. MST chỉ dịch vụ có bộ lọc Không cần gán và Cần kiểm tra khi có tờ khai. [Kết quả nghiệm thu](../.kiro/specs/mst-commercial-roles/progress.md).

Đã nghiệm thu cng-324k trên kho thử. Một MST có thể làm trực tiếp và qua nhiều đại lý. Tờ thiếu căn cứ cần người dùng xác nhận bên thuê. [Kết quả](../.kiro/specs/mst-commercial-roles/progress.md).

Sửa vai trò MST đã có trên kho thử. [Thiết kế và nghiệm thu](../.kiro/specs/mst-commercial-roles/progress.md).

Đã nghiệm thu cng-qvmc trên kho thử. Ba tab mở chung hồ sơ, Đại lý HQ chặn đổi hoặc xóa MST còn khách, phiếu dịch vụ lưu hai bên. [Chi tiết nghiệm thu](../.kiro/specs/mst-commercial-roles/progress.md).

Đã nghiệm thu cng-ssp6, cng-4lyl và cng-c9u9 trên môi trường thử. [Kết quả và điều kiện áp dụng](../.kiro/specs/service-and-operator-review/progress.md).

Xử lý lệch ECUS cng-9vu9 tách hàng chờ khỏi lịch sử. [Đối chiếu theo từng số tờ](../.kiro/specs/service-and-operator-review/progress.md).

- cng-xrx3 (P2) — Kiểm tra việc giữ người đã chốt theo cách cũ khi áp dụng lại MST. Cần thống nhất có giữ cố định người đã chốt hay theo phân công mới. Kiểm tra thêm trường hợp đồng bộ và chốt cùng lúc. Chưa đổi quy tắc hoặc dữ liệu.

## Hiệu năng Báo cáo KPI 25/12/2026

Ba bản sửa cho nút Tải lại, phần chi tiết lồng và kỳ rỗng đã qua nghiệm thu theo phiếu `cng-utkz`. Phương án tổng hợp theo tháng còn để sau. [Số đo trên kho thử](report-performance-2026-12-25.md).

## Rà soát KPI 25/12/2026

Đã nghiệm thu mã cục bộ cho 26 mục còn lại ngày 26/12/2026. Bộ kiểm thử cuối đạt 768 tệp, 8.462 ca đạt và 2 ca bỏ qua theo cấu hình. [Bằng chứng và điều kiện nghiệm thu](review-kpi-2026-12-25.md).

Đã nghiệm thu trên trình duyệt và PostgreSQL thử, gồm rà soát tờ khai, tải lại báo cáo, sao lưu, khôi phục và hoàn tác. Đồng bộ ECUS dùng nguồn giả. Gửi thử qua SMTP cục bộ và lưu nhật ký đều đạt. Lịch gửi KPI mặc định tắt. Kiểm tra kết nối ECUS và SMTP nội bộ thực tế còn chờ trước khi triển khai.

> Cap nhat 20/12/2026 (khuya 2): cng-5ajv hq-view-upgrade XONG phan xay — tab Theo hai quan lam lai theo y tuong B (dai 4 so, nhan dinh trong ky, danh sach chi cuc trai + chi tiet phai). Spec .kiro/specs/hq-view-upgrade. Lan bao commit, DA COMMIT cuc bo 21380e3, bead DONG, KHONG PUSH.

> Cap nhat 20/12/2026 (khuya): cng-h0te XONG phan sua — view Theo doanh nghiep dong bo giao dien (goc: token --ds-surface/--ds-text khong ton tai), sua cung goc --ds-primary/--ds-text-disabled/--ds-accent-text, them test chan token khong khai bao. Lan duyet, DA COMMIT cuc bo 3749009, bead DONG, KHONG PUSH.

> Cap nhat 20/12/2026 (toi): cng-7ws1 staff-hq-tab XONG phan xay + kiem tra — tab "Hai quan" trong dialog chi tiet nhan vien (Lan chon y tuong C: danh sach chi cuc trai, chi tiet phai, loai hinh co ten, lien ket sang To khai loc san). Spec .kiro/specs/staff-hq-tab. Lan duyet, DA COMMIT cuc bo (4b38519), bead DONG, KHONG PUSH.

> Cap nhat 20/12/2026: commit cuc bo 4df9ef5 (Lan bao commit, KHONG PUSH). cng-f90v trang To doi — bang va dai so chi hien thang hien tai, mui ten compact, tooltip 3 dong, cot Tai khoan 144px, net doc mo giua cac cot. Bao cao KPI hien mui ten so to so voi ky truoc. Dang cho Lan thu tren 4180.

> Cap nhat 18/12/2026 (chieu): cng-5vp7 perf-read-speedup A+B+C+D XONG phan xay + nghiem thu theo spec .kiro/specs/perf-read-speedup — bao cao 1 thang cold 3834ms warm cache 21ms (x182), trang to khai 70ms, chi tiet 1 to 18ms, /reporting/detail 5-6ms. A/B domain cu-moi byte-identical 0 vi pham 3 cua so tren cung snapshot that; nhat quan cache 7/7; test:safe:all PASS 719/719 file 8093 test 0 fail; lint 0 loi; typecheck 2 phia exit 0. Fix them registry pollution + dynamic ordering (TDD). DONG cng-j9pl (detail da dung cache read model chung). Bead cng-5vp7 CON MO cho Lan thu tren 4180 roi commit — CHUA COMMIT gi cua spec nay, KHONG PUSH.

> Cap nhat 18/12/2026: cng-uiyo slip-type-catalog XONG phan xay + nghiem thu (lo S may chu/domain, lo U giao dien, lo N noi bao cao; test:safe:all 711/712 file — file loi duy nhat test pin dem quyen da cap nhat theo spec S29, chay lai 11/11; API accept 28/28; anh khung truot da xem). DA COMMIT theo 3 nhom (c4d7d9c may chu+domain, 165c493 giao dien, 750c01e spec+so sach) sau khi Lan bao commit — KHONG PUSH. Trien khai that can ap migration 031.

> Ra soat 17/12/2026 (theo yeu cau Lan — ra soat bead voi ma nguon hien tai, giao viec cho Cursor + Antigravity, nghiem thu doc lap): DONG 15 bead — lo A nhap lieu server: cng-zpvg (khop dung nhanh <so>_<nhanh>), cng-uiz (nhap file khong dung preferMonthFirst ECUS), cng-q2t (loi ngay kem gia tri goc), cng-310 (canh bao trung trong cung file), cng-618 (canh bao so to 11 so khong bat dau 10/30), cng-gtdy.13 (overview chi dem snapshot active), cng-1osi (giu 500 import_jobs), cng-whxh (go route alerts notifications chet); lo B frontend/tai lieu: cng-844i (token mau loi destructive), cng-fle (mojibake importer.js), cng-p9sw (go block backup-health chet), cng-874 (tai lieu van hanh doc ngay Excel), cng-0jr.11 (danh dau docs lich su); rieng: cng-kxqh (quyen tai khoan luu dang thua) + cng-hkb (go 21 dependency khong con import). MO 3 bead moi: cng-8shb (khoang 14 lop mau ds-* don gian khong co token trong @theme — cung loai loi destructive), cng-s2as (script api-contract nhieu false positive), cng-vkt7 (tham so pushNotification chet trong backend-shared). cng-onyk: phan mock endpoint chet DA XOA; con cau hoi co mock /api/v4/admin/* cho demo khong — cho Lan quyet. DOT 2 cung ngay: DONG them 4 bead — cng-8shb (34 cho lop ds-* don gian doi ve ten kep chuan + 2 token shadow, Antigravity lam main nghiem thu), cng-s2as (scanner api-contract: sua regex template literal + trich alias legacy /api/v4/rules, Cursor lam main nghiem thu), cng-vkt7 (xoa module chet ecusBridgeMutations — lon hon mo ta bead, khong chi pushNotification), cng-onyk (Lan quyet KHONG can mock demo admin). MO 1 bead moi: cng-649l (noise scanner con lai: suy method GET + dau cau tu noi chuoi — uu tien thap, cong cu noi bo). DOT 3 cung ngay: DONG cng-649l (scanner: inferHttpMethod UNKNOWN thay vi mac dinh GET, khop UNKNOWN moi method, normalize cat query/:param/dau cau cuoi — missing 43->17, unused 118->90; Cursor lam, main nghiem thu 41/41 test xanh). cng-qiy9 TIEN TRIEN: mock /api/v4/admin/* + seedVisualAdmin xong (Antigravity viet, het credits giua chung nhung phan chinh da du, main nghiem thu 27/27), 5 anh baseline admin LAN DUYET CHOT, visual spec 8/8 xanh (phat hien + tai lap baseline import loi thoi sau doi bo cuc ECUS tu dot truoc). DOT 3 tiep (chieu 17/12): DONG cng-qiy9 — Cursor viet mock mutation auth/accounts khop server that (mat khau tam, 409 conflict, xoa mem + restore, dong bo hai kho state.accounts/adminSeed) + spec account-management 5 test hanh vi, main nghiem thu doc lap 5/5 playwright xanh, test pin 27->34, full suite 7727 xanh 0 fail. Muc (3) spec hanh vi status/log/access/backup tach thanh cng-bpq8 (P3). MO 1 bead moi: cng-bpq8.

> Ra soat 10/12/2026 dot 2 (theo yeu cau Lan — loi con dung thi sua, loi thoi thi dong): DA SUA + DONG 6 bead — cng-oeqt (regex so to khai), cng-2d6 (timestamp Date), cng-kf1r (ruleId chi tiet), cng-54iw (chu d ten file), cng-ksb7 (tuong phan onAccent), cng-n9j (kiem chung da bao ve san). Dong cng-4gc — AI chuyen sang chatbot RAG theo quyet dinh Lan. Dot 2 tiep (chieu 10/12): THEM 2 bead dong — cng-9gl (ten file export/ngay input theo gio local, khong phai UTC), cng-c4cq (Diem cong tru tai lai sau dang nhap); sua hoi quy thu tu uu tien resolveIsExport (loai hinh thang khi co, prefix so chi fallback khi thieu loai hinh). cng-i59 danh gia la viec pipeline can spec, cho Lan quyet. Dot 3 (toi 10/12): THEM 2 bead dong — cng-dezs (server tra nguyen trang status MST, khong lowercase/fallback nua), cng-zba1 (popup nhan vien co trang thai tai/loi + Thu lai). Dot 4 (toi 10/12): THEM 2 bead dong — cng-h328 (export Excel truyen ruleTimeline khi bo quy tac active co nhieu giai doan), cng-3tx (server nhan ghi/doc audit_logs_v1 qua projections — trang Nhat ky khong con trong). Dong cng-i59 theo quyet dinh Lan — he thong cu cung khong hien thi; tinh nang thong ke theo ma hai quan se co spec rieng khi Lan chon phuong an. Con lai nhom 3/4/5: cx71, agoy, nmdd, f2o5, 45mu, 2nc6+babv, 3oxr, k62d, 696w, cd7p, deiw, 6um — chi tiet trong task.md handoff 20h.
Last reconciled: 2026-12-08 (epic cng-l10g team-roster-manager-dates DONG 10/10: nhom Quan ly chi dem so to khong tinh diem, sua ngay chuyen to admin-only, nghiem thu API 29/29 hai lan lien tiep; gates xanh het: lint 0 loi, 2 typecheck, test:safe:all 6490 xanh 0 fail, build:safe PASS; bead countOnly edge-case cng-5md3 da dong cung ngay: quan ly 0 to khai trong ky van countOnly, khong lot xep hang nhan vien). Truoc do cung ngay: epic cng-ubvz ecus-operator-attribution DONG sau nghiem thu doc lap E2/E3: trinh duyet 18/18 PASS, ECUS that chi-doc tren DB nhap PASS — 25 to MST 2300861878 ve dung Ha 14/Hanh 11; sua 2 loi nho kem test hoi quy; mo cng-ujs6 + cng-nzkl; gates xanh het: lint 0 loi, 2 typecheck, test:safe:all 6333 xanh 0 fail, build:safe PASS)

This file is the canonical source of truth for unfinished work in this repo.

Reconciliation note:
- Reconciled 2026-12-11 (chieu, loi sau nghiem thu hq-office-stats): dong `cng-neps` (P1, bug) — thieu dau phay trong chuoi SQL cua cot ma_hq khien moi preview/sync ECUS loi 500 tren server test; da sua + probe read-only len ECUS that chung minh 7 to ngay 09/12 tra ve mang ma chi cuc dung (18A3/HQBACNINH, 18B1/HQTNGUYEN, 01PJ/HQVIETTRI). Mo `cng-beh6` (P3) cho van de timeout khoang ngay rong CO SAN tu truoc.
- Reconciled 2026-12-11 (dot UI nho): dong 11 bead — `cng-agoy` (deep-link quyen sau hydration), `cng-nmdd` (rail manual activation), `cng-f2o5` (nut X dialog 32/44px), `cng-2nc6`+`cng-babv` (scroll ngang 390px qua SegmentedControl flex-wrap), `cng-45mu` (loi thoi — SlipTable da co khung cuon rieng), `cng-k62d` (limit cat sau khi tinh tong), `cng-696w` (cua so tuoi chi cho boot echo), `cng-cd7p` (prompt() design-system thay window.prompt), `cng-deiw` (e2e da xanh), `cng-cx71` (staff khong goi /auth/accounts). GHI NHAN: `cng-ksb7` Lan da duyet mau chu toi tren nut brand. CHO LAN QUYET: `cng-3oxr` (mat page-size sau F5 la thiet ke co chu dich 2026-12-07 — test dang pin), `cng-6um` (khong biet cot nguon ECUS nao chua nhanh — can dau moi ky thuat).
- Reconciled again on 2026-12-10 (ra soat toan bo theo yeu cau Lan): dong 6 bead thua/trung/loi thoi — `cng-0if` (epic UX Review 5/2026: ca 8 slice da xong tu thang 5, epic bi bo quen), `cng-jal` (HQAgencyManager da bi xoa o spec mst-assignment-periods F6), `cng-ly62` + `cng-fisz` + `cng-3vgi` (bead mo hong tieu de bi cat, khong noi dung), `cng-1v67` (trung cng-cx71), `cng-e13` (trung cng-oeqt), `cng-c25` (quyen teamsEdit tren PUT team_roster_v1 da co san trong sharedSyncRoutes.ts), `cng-50qi` (task A5 team-roster-upgrade da xong), `cng-i16w` (xong trong commit df87f98), `cng-zoxx` (test contrast da xanh). Sua tieu de hong `cng-54iw` (slugify bo chu đ). Xac nhan CON THAT bang kiem chung code: cng-kf1r (caller chua truyen ruleId), cng-zba1 (StaffDetailDialog 0 dong loading/error), cng-oeqt (regex 12 so vs to khai 11 so), cng-i59 (khong co mapping ma_hq/van_don), cng-6um (khong co cot nhanh), cng-1v2 (storeRuntime 1777 dong), cng-ojm6.19 (SlipFormPanel 576 dong). Luu y: cng-7ft6.1 den .5 da dong tu truoc trong BD nhung file nay ghi nham OPEN. Con 64 bead mo (4 P1, 23 P2, 35 P3, 2 P4).
- Reconciled again on 2026-12-01 (khuya) sau khi dong cng-i2du (P1, bug, CLOSED): computeLicenseSnapshot khong con lay lai con so giay phep goc khi moi ma cua to khai deu bi loai tru; bao cao het dem thua so giay phep (diem KPI von da dung); test hoi quy tests/licenseSnapshotAllExcluded.test.js.
-  (P2, bug, OPEN, xac nhan lai F2 buoc 10 ngay 2026-12-09) - Shell: focus ban phim bi reset ve body khi widget panel unmount; Tab ket vong trong cac panel an cua tab shell khac, 120 nhip khong toi tablist bao cao. Bang chung .tmp/f2-shots/buoc-10-keyboard.png.
- Reconciled again on 2026-12-01 (phien toi) sau khi dong `cng-elb1` (P1, bug, CLOSED: "Luu chinh sua" hang loat tra 413 vi gui 105 KB kem ca dong to khai; nay chi gui key+updates, chia lo <= 60 KB va <= 200 dong, cache chi nhan to may chu xac nhan, luu do dang bao X/Y; cau bao gioi han ghi dung 100 KB thay vi 8 MB; nghiem thu trinh duyet that `.cutover/probe-reconcile-save.mjs`: PATCH 200, 12.965 byte, 94 to, tai lai trang van con) va mo 2 epic spec moi `cng-6y3v`, `cng-ubvz` (xem "Current open epics"). Khao sat ECUS that (chi doc) ghi o `task.md`.
- Reconciled again on 2026-12-02 after closing cng-flxh + cng-7ft6.7 (3 test do Quy tac KPI — goc storageClient xoa cache khi server chua co du lieu), cng-bud4 (ngay Excel khong ton tai bi tu choi, goi y kieu My, loi tung dong tieng Viet) va cng-bsed (link 'chua co nhan vien' sang To khai ap filter qua noStaff=1). Chua commit.
- - `cng-bsed` (P3, enhancement, CLOSED 2026-12-02, nghiem thu trinh duyet that) - trang To khai doc tham so noStaff=1 tu URL khi khoi tao filterNoStaff; deep-link thang preset tu ap cho rieng loc nay; href trong MstNumbersStrip.jsx. Goc loi thuc te (unit test khong bat duoc): useDataImporterSavedSession.loadSavedRows reset moi filter ve mac dinh va ImportListTab tu goi load luc mount/refreshToken — da them tuy chon preserveFilters (giu filter khi mode saved, van reset khi quay lai tu preview import). Probe .cutover/probe-nostaff-link.mjs xac nhan chip 'Chua gan nhan vien' active=true ca 2 duong (click tu strip + mo URL truc tiep). Test 41/41 (6 file).
Reconciled again on 2026-11-30 after completing `cng-itgs.6` (A6 `GET /detail` of spec `.kiro/specs/mst-assignment-periods/`, left uncommitted by request); duplicate in-progress bead `cng-sl63` was closed as a duplicate, and the next implementation slice is A7 checkpoint on the real test database.
- Reconciled again on 2026-11-29 after opening epic `cng-itgs` for spec `.kiro/specs/mst-assignment-periods/` (spec authoring complete, awaiting Lan approval; supersedes ui-refresh-2026 task 3.3 scope for MST).
- Reconciled after completing `cng-7z0.29`, `cng-7z0.1`, `cng-7z0.2`, `cng-7z0.3`, `cng-7z0.4`, and `cng-7z0.5`.
- Reconciled again on 2026-03-29 after closing stale beads `cng-7z0.1`, `cng-7z0.2`, `cng-7z0.3`, `cng-7z0.4`, `cng-7z0.5`, `cng-7z0.29`, `cng-2k4.19`, and `cng-2k4.20`, and removing stale open-list entries already reflected in code and `task.md`.
- Reconciled again on 2026-03-29 after completing `cng-7z0.6` and promoting `cng-7z0.7` as the next ready UX slice.
- Reconciled again on 2026-03-29 after shipping the ECUS preflight/retry/resume UX lane: `cng-7z0.9` and `cng-7z0.10` are complete, while `cng-7z0.7` remains open only for true backend-detached queue orchestration.
- Reconciled again on 2026-03-29 after completing `cng-7z0.11`; recent sync history is now persisted in the ECUS sync queue state and surfaced in-panel, while notification/dashboard consumers remain deferred to later slices.
- Reconciled again on 2026-03-29 after closing `cng-7z0.12`, `cng-7z0.13`, stale wizard bead `cng-7z0.15`, and preset-sharing slice `cng-7z0.14`; DataImporter now has worker-backed parsing, stage-level lazy loading, a shipped multi-step workflow guide, and shared filter/column presets, so the next UX-ready item in this lane is actionable failure recovery hints.
- Reconciled again on 2026-03-29 after completing `cng-7z0.16`; DataImporter sync failures now surface actionable recovery hints in the real sync panel, and the remaining open UX work returns to backend-detached ECUS queue orchestration plus MST/navigation slices.
- Reconciled again on 2026-03-30 after completing `cng-7z0.21`; MST assignment exports now ship CSV/XLSX outputs with latest assignee metadata derived from history, so the remaining UX backlog in this lane moves on to navigation/help work.
- Reconciled again on 2026-03-30 after closing stale bead `cng-2k4.18`; the repo already lazy-loads `xlsx` via `src/lib/loadXlsx.js`, so the technical backlog now focuses on the remaining server-v4, module-size, and hygiene items.
- Reconciled again on 2026-03-30 after completing `cng-7z0.24`; Notification Center now keeps unread state until the operator explicitly bulk-marks all items as read, so the navigation backlog narrows to backend-synced pins, global search, and contextual help.
- Reconciled again on 2026-03-30 after completing `cng-7z0.22`; Command Center pin state now persists through the backend compat storage path and shared client cache, so the remaining navigation backlog narrows to permission-aware search plus contextual help.
- Reconciled again on 2026-03-30 after completing `cng-7z0.23`; Command Center search now suggests report workflow shortcuts and account-aware user entries without widening app-shell blast radius, so the remaining navigation backlog is contextual quick-help only.
- Reconciled again on 2026-03-30 after completing `cng-7z0.25` and `cng-2k4.22`; Support Center now surfaces per-tab FAQ/docs guidance with copyable repo references, while repository text normalization now relies on `.gitattributes` plus a clean `pnpm lint`, so the remaining ready work returns to backend cutover and ECUS queue orchestration.
- Reconciled again on 2026-03-30 after advancing `cng-7z0.7` with phase-aware resume semantics and closing stale shipped beads `cng-7z0.26`, `cng-7z0.27`, `cng-7z0.28`, and `cng-7z0.34` that were already reflected as completed in `docs/ux-improvement-backlog.md`.
- Reconciled again on 2026-03-31 after closing `cng-2k4.7`; numbered SQLite migrations are now tracked as completed in `task.md`, and this item is removed from the open technical backlog list.
- Reconciled again on 2026-03-31 after closing `cng-7z0.7`; ECUS sync now supports backend-detached async commit jobs with resume polling, so this item is removed from open UX backlog.
- Reconciled again on 2026-03-31 after closing `cng-2k4.5`; AI assistant backend routes/constants/chat-history are extracted into `server-v4/src/modules/ai/*`, and `cng-2k4.6` is now the active backend-cutover slice.
- Reconciled again on 2026-03-31 after completing `cng-2k4.6`; alert/notification legacy routes and declaration-alert domain logic are now extracted into `server-v4/src/modules/alerts/*`, so backend cutover focus returns to `cng-2k4.2` and `cng-2k4.3`.
- Reconciled again on 2026-03-31 after completing `cng-7z0.31`; frontend performance telemetry and slow-screen dashboard are shipped, and epic `cng-7z0` is closed.
- Reconciled again on 2026-03-31 after completing `cng-2k4.23`; source checklist drift is cleared, and next technical slice `cng-2k4.24` is opened.
- Reconciled again on 2026-03-31 after completing `cng-2k4.24`; skip-to-content keyboard navigation is shipped with regression tests, and epic `cng-2k4` is now closed with no remaining open child beads.
- Reconciled again on 2026-03-31 after importing PLAN.md big-bang execution lanes: opened epic `cng-mbu` with week-mapped child beads and dependency graph, plus single status board `docs/big-bang-execution-status.md`.
- Reconciled again on 2026-03-31 after W1 sign-off (`cng-mbu.1`): ownership matrix da lock trong contract plan, bead `cng-mbu.1` closed, va `cng-mbu.2` duoc mo in-progress.
- Reconciled again on 2026-03-31 after completing `cng-mbu.2`; backend modularization lanes (data-health, duplicate-policy, filter-presets, feedback-training, rules-history, reports-export, notifications parity) da hoan tat va next ready item chuyen sang `cng-mbu.3`.
- Reconciled again on 2026-03-31 after completing `cng-mbu.3`; frontend canonical client migration da dat `api:contract:gate` (legacy usage = 0), `cng-mbu.3` closed, va `cng-mbu.4` duoc chuyen in-progress.
- Reconciled again on 2026-04-01 after completing `cng-mbu.4`; W5-6 parity/rehearsal da dat gate xanh, evidence rehearsal da duoc luu, va next ready item chuyen sang `cng-mbu.5`.
- Reconciled again on 2026-04-01 after completing `cng-mbu.5`; hardening smoke + UAT da dat gate xanh (smoke core, parity, a11y/perf/security/auth, Playwright UAT 19/19), va next ready item chuyen sang `cng-mbu.6`.
- Reconciled again on 2026-04-01 after closing `cng-mbu.6`; release gates da duoc khoa, va bo tai lieu `cng-mbu.7` (runbook, owner matrix, comms plan, hypercare checkpoint log, completion template) da duoc tao de bao phu phase cutover/hypercare.
- Reconciled again on 2026-04-01 after closing `cng-mbu.7`; engineering cutover package and local verification gates are complete, and all child beads under epic `cng-mbu` are now closed.
- Reconciled again on 2026-04-01 after validating full Big-bang engineering gates (`api:contract:gate`, `verify:v4:parity`, `verify:v4:cutover-preflight --dry-run`) and closing epic `cng-mbu`; repository had no open beads before hard-gate execution epic `cng-m2r` was opened.
- Reconciled again on 2026-04-01 after opening hard-gate execution epic `cng-m2r` with phase chain `cng-m2r.1..cng-m2r.6`, plus canonical board `docs/operations/v4-cutover-execution-board.md` and automation gate `pnpm run cutover:check`.
- Reconciled again on 2026-04-01 after closing `cng-m2r.6` and epic `cng-m2r`; UAT smoke + cutover preflight with `--with-uat-smoke` are green, repository cutover board is fully closed, and there are no open beads.
- Reconciled again on 2026-04-02 after opening sync refactor epic `cng-yn6` with child slices `cng-yn6.1..cng-yn6.6`; `cng-yn6.1` is in progress and `task.md` now carries the canonical session notebook for this lane.
- Reconciled again on 2026-04-02 after completing `cng-yn6.1`, `cng-yn6.2`, and `cng-yn6.3`; canonical `/api/v4/shared-sync/*` routes plus storage-client migration are shipped, and next ready work moves to failure isolation + persistence hot path.
- Reconciled again on 2026-04-02 after closing late cleanup bead `cng-yn6.7`; SQLite declarations now persist through canonical live rows with targeted regression tests, so sync lane `cng-yn6` is fully closed again and there are no open beads.
- Reconciled again on 2026-04-02 after opening frontend modernization epic `cng-1wj`; phase chain `cng-1wj.1..cng-1wj.11` now tracks the full shell/state modernization plan.
- Reconciled again on 2026-04-02 after completing phase-0 freeze/design (`cng-1wj.1`, `cng-1wj.2`); source brief `docs/opus-review-v2-modernization-brief-2026-04-02.md` is now the shell/state phase-0 reference, and `cng-1wj.3` is the active shell navigation slice.
- Reconciled again on 2026-04-02 after shipping shell/dashboard/command-center/workflow-guide/async primitives plus wave A state extraction; `cng-1wj.3..cng-1wj.9` are closed, and next ready slice is `cng-1wj.10`.
- Reconciled again on 2026-04-02 after completing `cng-1wj.10`; wave B now extracts report schedules, import column config, and KPI adjustments into dedicated modules, and `cng-1wj.11` is the next ready hardening slice.
- Reconciled again on 2026-04-02 after completing `cng-1wj.11` and closing epic `cng-1wj`; shell/state modernization hardening is green, and the only remaining note in this lane is an explicit deferred follow-up to split `src/lib/kpiAdjustments.js` further when a future KPI-adjustments slice already touches that domain.
- Reconciled again on 2026-04-02 after creating `cng-1se`; the deferred KPI-adjustments follow-up is now tracked as an active standalone bead for internal module decomposition behind the existing facade.
- Reconciled again on 2026-04-03 after landing commit `a54be12` and closing `cng-1se`; KPI adjustments internals are now decomposed behind the same facade/API, and next focused slice `cng-vtn` is opened to continue shrinking `src/lib/store.js` via MST assignment/history extraction.
- Reconciled again on 2026-04-03 after closing `cng-vtn`; MST assignment/history is now extracted behind `src/lib/store.js`, and next ready slice `cng-y29` continues the same decomposition lane for HQ agency/history helpers.
- Reconciled again on 2026-04-03 after closing `cng-y29`; HQ agency/history is now extracted behind `src/lib/store.js`, and next ready slice `cng-gti` continues the decomposition lane for deleted declaration log helpers.
- Reconciled again on 2026-04-03 after closing `cng-gti`; deleted declaration log helpers are now extracted behind `src/lib/store.js`, and next ready slice `cng-d51` continues the decomposition lane for declaration history helpers.
- Reconciled again on 2026-04-03 after closing `cng-d51`; declaration history helpers are now extracted behind `src/lib/store.js`, and next ready slice `cng-bl9` continues the decomposition lane for audit log helpers.
- Reconciled again on 2026-04-03 after opening epic `cng-ro9`; the store decomposition lane now uses canonical board `docs/store-decomposition-execution-board.md`, active bootstrap slice `cng-ro9.1`, and child-bead execution order so another agent can resume safely after context loss or power interruption.
- Reconciled again on 2026-04-03 after closing `cng-ro9.1`; wave-0 bootstrap is complete, `cng-bl9` is now the active wave-1 code slice, and the execution board remains the canonical resume surface for the lane.
- Reconciled again on 2026-04-03 after closing `cng-bl9`; audit log helpers are extracted into `src/lib/auditLog.js` with dedicated tests, and next ready slice is `cng-ro9.2` for rules persistence extraction.
- Reconciled again on 2026-04-03 after closing `cng-ro9.2`; rules persistence is extracted into `src/lib/rulesPersistence.js` with dedicated tests, and next active slice is `cng-ro9.3` for team roster domain extraction.
- Reconciled again on 2026-04-03 after closing `cng-ro9.3`; team roster domain is extracted into `src/lib/teamRoster.js` with dedicated tests, and next active slice is `cng-ro9.4` for declaration read/query extraction.
- Reconciled again on 2026-04-03 after closing `cng-ro9.4`; declaration read/query helpers are extracted into `src/lib/declReadStore.js` with dedicated tests, and next active slice is `cng-ro9.5` for declaration save pipeline extraction.
- Reconciled again on 2026-04-03 after closing `cng-ro9.5`; declaration save/import pipeline is extracted into `src/lib/declWriteStore.js` with dedicated tests, and next active slice is `cng-ro9.6` for declaration lifecycle mutations.
- Reconciled again on 2026-04-07 after closing `cng-ro9.6`; declaration lifecycle mutations are extracted into `src/lib/declMutationStore.js` with dedicated tests, and next active slice is `cng-ro9.7` for shared core helper extraction.
- Reconciled again on 2026-04-07 after closing `cng-ro9.7`; shared core helpers now live in `src/lib/storeCoreHelpers.js` and `src/lib/declMutationHelpers.js`, `store.js` remains a facade/re-export, and next active slice is `cng-ro9.8` for caller migration.
- Reconciled again on 2026-04-07 after landing batch-1 of `cng-ro9.8`; 8 low-risk normalize/helper callers now import `src/lib/storeCoreHelpers.js` directly, while `dataImporterRowUtils` remains in the same open bead because `gitnexus_impact(buildRosterTeams)` is `HIGH`.
- Reconciled again on 2026-04-07 after closing `cng-ro9.8`; batch-2 moved additional low-risk callers to `src/lib/storeCoreHelpers.js`, `src/lib/importColumnConfig.js`, `src/lib/mstAssignments.js`, and `shared/kpiAdjustments.js`, direct `@/lib/store.js` consumers in `src` dropped to 24 files, and next active slice is `cng-ro9.9` for shim lockdown/runtime extraction.
- Reconciled again on 2026-04-08 after closing `cng-ro9.9` and epic `cng-ro9`; `src/lib/store.js` is now a thin deprecated shim that re-exports `src/lib/storeRuntime.js`, the `.8` caller migration/fix batch landed in commit `2111f22`, and the store decomposition program is complete.
- Reconciled again on 2026-04-08 after opening server retirement epic `cng-sr1`; canonical lane surfaces now exist in `docs/server-retirement-execution-board.md`, `docs/server-retirement-inventory.json`, and `task.md`, while `pnpm verify:server-retirement` enforces the frozen direct-import matrix.
- Reconciled again on 2026-04-08 after landing server-retirement waves `cng-sr1.3..cng-sr1.5`; direct-import gate is now `0 runtime / 0 test / 0 mapped target`, and the only remaining open slice is `cng-sr1.6` to replace the temporary testing quarantine that still forwards to `server/index.js`.
- Reconciled again on 2026-09-24 after opening ECUS sync write-fix lane spec `ecus-sync-declaration-write-fix` (requirements+design done) and filing beads: `cng-bp1` (P0 UI-404: backend stale, thieu dist/server-v4 nen route v4 /api/v4/declarations/imports/ecus-* khong mount — fix bang rebuild + restart, xac minh preview fetched=17 tren build moi), `cng-jan` (P2 co_count=0 vi mapper bo qua co_count_num), `cng-6um` (P2 query mac dinh thieu cot nhanh). Spec version-dedup (giu duoi so_tk lon nhat) van la trong tam rieng.
- Reconciled again on 2026-11-19 after completing spec `import-area-redesign` muc 1 (sua job ECUS ket `queued` + import Excel 404 bang `POST /api/v4/declarations/imports/file-commit`) va muc 2 (requirements/design); opened epic `cng-0jr` with children `cng-0jr.1..cng-0jr.5` and follow-ups `cng-2d6`, `cng-on4`, `cng-y5s`, `cng-6va`, `cng-i59`, `cng-3tx`, `cng-wmn`, `cng-lr2` (see section Import Area Redesign).
- Reconciled again on 2026-11-20 after completing spec `import-area-redesign` tasks 1-13; closed `cng-0jr.1..cng-0jr.5`, `cng-on4`, `cng-6va`; opened `cng-0jr.6..cng-0jr.11`.
- Reconciled again on 2026-11-21 after task 14.8 of `import-area-redesign` (Playwright 27/27 mock + 2/2 runtime xanh); closed `cng-0jr.6`, `cng-0jr.8`, `cng-0jr.9`, `cng-yj3`; opened `cng-p37`, `cng-6u2`, `cng-ebm`.
- Reconciled again on 2026-11-21 after task 16.4 (don code chet); closed `cng-ebm`; follow-up ghi deferred trong muc `cng-ebm` (chua mo bead).
- Reconciled again on 2026-11-21 after task 6.1 `import-dates-and-dedup` (nghiem thu thuc te 8/8 kich ban pass, sua 5 loi kem test); opened `cng-9d3`, `cng-i5p`, `cng-2bc`, `cng-uj0` (see section Import Area Redesign).
- Reconciled again on 2026-11-26 after spec `v4-save-paths-data-loss-fix` (task 1-11): closed `cng-b19`, `cng-g72`, `cng-stx`, `cng-il0` (bon duong luu qua khoa shared-sync v4 khong nhan da chuyen sang API mien, migration 013-015 ap o DB test); opened `cng-9tac`, `cng-fxz`, `cng-c25`, `cng-40z3`, `cng-1v2`, `cng-jal`, `cng-rdm`, `cng-rda` (see section khoa shared-sync).
- Reconciled again on 2026-11-26 after lai cat hydrate duong doc + nghiem thu trinh duyet cung lane: closed `cng-fxz` (bootstrap `/api/v4/shared-sync/bootstrap` luc dang nhap + refresh theo trang, bon trang hien du lieu may chu thay vi mac dinh/rong) va `cng-40z3` (Playwright headless 24/24 kiem tra dat: bon luong luu chi bao thanh cong sau 2xx, loi mang bao tieng Viet va giu nhap, du lieu con sau reload, 0 PUT khoa bi chan; script `.tmp/browser-accept.mjs`).
- Reconciled again on 2026-11-26 (kiem tra moi truong migration, quyet dinh cua Lan): moi truong duy nhat cua repo la DB test `kpi_cutover` trong container Docker `kpi-cutover-db` @127.0.0.1:5433; bang `_migrations` da ap v1-15, khong rollback. `docker-compose.yml` (`kpi-app`, SQLite `server/data`) khong chay; `data/storage.sqlite` nam im do stack test tat fallback. Giu `cng-9tac` va `cng-0jr.7` OPEN lam cong deploy: khi nao co moi truong moi (staging/prod) chay ban v4 nay thi ap migration 012-015 truoc khi bat tinh nang lien quan.
- Reconciled again on 2026-11-26 after lại cat tai cau truc UI tab "Danh sach to khai" (theo quyet dinh A x3 cua Lan): toolbar 1 hang + popovers (Thoi gian/Bo loc/Bo loc da luu/Hien thi/Cong cu), chips loc + "Xoa tat ca", footer phan trang + chon kich thuoc trang + "Chon tat ca ket qua loc", BulkActionBar chi hien khi co chon, SummaryCards bam loc, SummaryCards loai bo statCard importOption cu; lỗi console gia khi reload da chan bang `src/lib/pageUnload.js`. Nghiem thu: 98/98 test vung cham, typecheck 0 loi, lint 0 loi, build:safe PASS; Playwright do lai ctrlHeight 114/158/354px (truoc 602/738/1540), khong hScroll; `ui-review-errors.mjs` khong con "Khong the tai" + Failed to fetch khi reload giua chung. Opened `cng-0jr.12` (P2, runtime filter-presets 503 that, can port luu tru tu v3) va `cng-0jr.13` (P4, DEFERRED che do xem khong dang nhap).
- Reconciled again on 2026-11-26 after filter-presets runtime + public viewer mode: closed `cng-0jr.12` (runtime `/api/v4/filter-presets` per-user Postgres/SQLite port tu v3, het 503; test 14/14 + accept stack song 14/14) va `cng-0jr.13` (che do xem khong dang nhap `KPI_V4_PUBLIC_VIEWER`, env-gated chi-doc: 6 GET mo cho khach, moi mutation/cau hinh/ECUS/schedules van 401; test `publicViewerMode` 18/18 + `accept-public-viewer-api.mjs` 17/17; da bat tren stack test qua `.cutover/start-api.ps1`).
- Reconciled again on 2026-11-25 after task 9.2 `import-dates-and-dedup` (don file rac + code chet; muc hoan `cng-ebm` (1)-(4) xu ly xong); opened `cng-cdr`, `cng-hkb`, `cng-6nq` (see section Import Area Redesign).
- Reconciled again on 2026-11-25 during task 9.3 `import-dates-and-dedup`: closed `cng-6nq` (`test:safe:all` them nhom `rest`; 544 file = server 111 + frontend 388 + rest 45, 0 fail).
- Reconciled again on 2026-11-23 after task 6.2 `import-dates-and-dedup`: closed `cng-04x` (generator `-0`), `cng-jan` (da sua o task 7.2); confirmed closed `cng-p37`, `cng-6u2`, `cng-ebm`, `cng-2bc`, `cng-uj0`, `cng-9d3`, `cng-i5p`; opened P1 `cng-g72`, `cng-stx`, `cng-il0`, `cng-b19` (khoa shared-sync v4 khong nhan) va cac muc hoan cua spec (`cng-310`, `cng-q2t`, `cng-e13`, `cng-uiz`, `cng-874`, `cng-z3z`, `cng-fle`, `cng-9gl`, `cng-0vt`, `cng-kia`, `cng-n9j`, `cng-618`). Ban trung do tao lap da dong: `cng-9hm`, `cng-her`, `cng-66s`, `cng-cjc`, `cng-4qo`, `cng-1j2`, `cng-fpb`.

## ECUS Sync Declaration Write Fix

Spec: `.kiro/specs/ecus-sync-declaration-write-fix` (completed 2026-09-25).

- `cng-bp1` (P0, CLOSED 2026-09-24) - ECUS sync UI 404: backend port 5000 that ra dang chay `E:\GPT\kpi_source_code_v3\server\index.js` (codebase v3 cu o thu muc khac), nen route v4 khong mount. Fix: dung process v3 (PID 6988), khoi dong backend v4 tu workspace nay tren port 5000 (`scripts/start-backend.mjs`). Xac minh route v4 mount + login admin + ecus-preview fetched=17 tu SQL Server that.
- `cng-bk3` (P1, CLOSED 2026-09-25) - ECUS declaration suffix version-dedup: canonical 11-digit key now deduplicates Excel/ECUS versions and retains the largest `so_tk_full`/`so_tk_suffix`; validation supplied as targeted integration 11/11, server-v4 build pass, related declarations suite 14/14.
- `cng-jan` (P2, CLOSED 2026-11-23) - ECUS `co_count` luon 0 vi `mapImportedDeclaration` khong doc cot `co_count_num`; da sua o task 7.2 spec `import-dates-and-dedup` (`FIELD_ALIASES.co_line_count`, test `tests/server-v4/declarationsEcusCoCount.test.ts`).
- `cng-6um` (P2, CLOSED 2026-12-11 - Lan xac nhan khong can truong nhanh trong he thong KPI — khong bo sung query ECUS; out of scope) - Query ECUS mac dinh thieu cot nhanh nen `nhanh` luon rong; xem xet bo sung cot nhanh vao query.

## ECUS Import Overhaul

Spec: `.kiro/specs/ecus-import-overhaul` (2026-12-17; doc `progress.md`).

- `cng-em59` (P1, feature, CLOSED 2026-12-17) - nhap ECUS lam lai theo spec ecus-import-overhaul (5 dot, lo A-L); trien khai that can ap migration 029 + 030 va sao luu khoa data/config-encryption.key cung CSDL.
- [ ] `cng-642b` (P3, bug) - man ket qua nhap ECUS hien 'Lo —' (thieu ma lo); co tu truoc.

## Import Area Redesign
Spec: `.kiro/specs/import-area-redesign` (tasks muc 1-13 xong 2026-11-20; nghiem thu thuc te: ECUS 7 ngay fetched 546, file-preview/file-commit, delete/restore/duplicates).  
Epic: `cng-0jr` (P1, IN_PROGRESS) - con lai follow-up `cng-0jr.7`, `cng-0jr.10`.
Child beads da dong: `cng-0jr.1` (duong ghi W1-W13), `cng-0jr.2` (transaction declarations store), `cng-0jr.3` (ECUS preview contract), `cng-0jr.4` (parser 8MB), `cng-0jr.5` (don code chet); follow-up da dong `cng-on4` (hoa/thuong DeclarationsController), `cng-6va` (test fail co san da sua), `cng-0jr.6` (teams/HQ store dung withPgTransaction, task 14.5), `cng-0jr.8` (Playwright sync-flow + baseline, task 14.4/14.8), `cng-0jr.9` (2 console error, task 14.1), `cng-yj3` (selector mst-hq, task 14.8).
Child beads mo:
- `cng-0jr.7` (P1, task, OPEN) - Ap dung migration `012_declaration_events_audit_no_fk` o moi moi truong (staging/prod) truoc khi bat delete/restore.
- `cng-0jr.10` (P3, task, OPEN) - QA tay responsive 375/768/1024/1440.
- `cng-0jr.11` (P3, chore, CLOSED 2026-12-17) - Docs lich su con nhac component Nhap lieu cu da xoa. Da danh dau lich su 2 file duy nhat con nhac DataImporterShell/EcusSyncTab/useDataImporterSync (`docs/archive/i18n-summary.md`, `docs/ux-improvement-backlog.md`).
- `cng-0jr.12` (P2, bug, CLOSED 2026-11-26) - Bo phan luu tru filter-presets o server-v4: `GET /api/v4/filter-presets` tra 503 "Filter presets runtime chua san sang." vi route co san nhung runtime luu tru phia sau chua noi (v3 co trong `server/index.js`, khong chuyen sang khi tach); UI tab Danh sach hien cau thong bao than thien khi endpoint loi. Can port runtime (+ migration neu can). Da port store per-user Postgres/SQLite (config_documents) + wire `options.filterPresets`; het 503.
- `cng-0jr.13` (P4, feature, CLOSED 2026-11-26) - Che do xem danh sach to khai khong dang nhap: Lan hoi nhung khuyen nghi khong mo duong doc cong khai du lieu kinh doanh; neu van can thi route rieng chi-doc, che bot truong nhay cam, env-gated noi bo. Defer den khi Lan xac nhan. Da trien khai env-gated `KPI_V4_PUBLIC_VIEWER`, mac dinh TAT; hoan thien o phien sau (khach thay duoc du lieu + alerts + shared-sync whitelist).
- Reconciled again on 2026-11-26 after hoan thien che do khach thay duoc du lieu (loi Lan bao: banner "Che do chi xem" hien nhung bang rong): root cause la khach khong hydrate duoc `decl_rows_v1` (shared-sync storage GET bat buoc session → cache rong → loc mang rong). Mo whitelist doc cho khach qua `isPublicViewerSharedSyncKey` chi 4 key toan cuc (`decl_rows_v1`, `hq_agencies_v1`, `team_roster_v1`, `kpi_rules_v2`); giu khi `kpi_users_v1`/`ui_layout_config_v1`/bootstrap/PUT. Mo them GET `/imports/alerts` cho khach bang duong `listAlertsPublic` rieng (bo qua alertsManage chi khi actor dung la guest, `isPublicViewerActor` — khach san authenticated khong bypass). Frontend: `useFilterPresets` them option `enabled` (tat cho viewer), `canManageSync`/`syncConfigEnabled` luon qua sessionSyncBundle → workflowSession → listSnapshot + coMismatches (gate fetch ECUS/co-discrepancy dung permission, sửa luon noise 401 cua nhan vien quyen thap), `dataImporterListProps` viewer → `filterPresetControlsProps=null` + tat `onOpenColumnConfig`, `ImportListTab` khong refresh `ui_layout_config_v1` cho guest. Nghiem thu: `publicViewerMode.test.js` 35/35, accept stack song 28/28, browser guest probe: 10 dong/trang, tong 370, banner chi-xem, khong con 401 ui_layout/alerts; lint 0 loi, typecheck xanh, build:safe PASS. Con sot biet truoc: `/alerts/notifications*` 401 (chuong ca nhan) va `/feedback-training/*` 503 (runtime chua co — lane khac).
Follow-up ngoai spec (discovered-from `cng-0jr`):
- `cng-2d6` (P2, bug, OPEN) - `server-v4/src/modules/kpi-rules/postgresKpiRulesAsyncReader.ts:144` `normalizeTimestamp` bien `Date` thanh `''` (chua sua).
- `cng-y5s` (P2, chore, OPEN) - Store PostgreSQL chay DDL `CREATE ... IF NOT EXISTS` khi khoi tao nen can quyen owner; DB test `kpi-cutover-db` da doi owner sang `kpi_cutover_runtime` (workaround). Bo DDL khi migration tao schema, tra owner lai.
- `cng-i59` (P2, bug, DA DONG 10/12/2026 theo quyet dinh Lan) - He thong cu v3 cung khong hien thi cac field nay; tinh nang thong ke theo ma hai quan se co spec rieng.
- `cng-3tx` (P2, bug, DA SUA 10/12/2026, bead da dong) - Server shared-sync nhan ghi/doc `audit_logs_v1` qua projections store; trang Nhat ky khong con trong.
- `cng-wmn` (P2, task, CLOSED 2026-12-13 - Lan chot: GIU khoa ghi de cho moi vai tro) - Quyet dinh nghiep vu: admin khong con ghi de to khai da ra soat khi import file (reviewLocked; design RV-39). Lan dong y giu khoa vi rui ro khong doi xung; kem 2 quyet dinh bo sung -> `cng-p1w3` (bo sung truong trong), `cng-9ppf` (sua tay theo quyen).
- `cng-p37` (P2, bug, CLOSED - task 16.2) - Nut header "Xuat bao cao" xuat Excel (sheet Tong hop + Chi tiet) / CSV UTF-8 BOM / PDF qua `window.print()` + `src/print.css` tu du lieu dang loc, phia client (`ReportViewerExportMenu.tsx`, `reportViewerExportModel.js`, `src/lib/reportExport/clientFileExport.js`). Deferred (out-of-scope, chua mo bead): xuat phia client khong ghi `kpi_reporting_export_audit_v1`/watermark nhu `POST /api/v4/reporting/exports`; neu nghiep vu can audit thi mo bead rieng.
- `cng-6u2` (P3, bug, CLOSED - task 16.3) - Mot h1 moi trang = nhan menu o thanh tren `AppShellFrame`; `ShellPageTitleContext` (`packages/ui/src/pageTitleContext.ts`) lam `PageLayout` bo tieu de va `PageHeader variant="page"` thanh hang cong cu trong shell; `variant="section"` = h2; menu "Import Data" -> "Nhap lieu to khai". Deferred (out-of-scope, chua mo bead): (1) cac chuoi "Import Data" con lai trong toast/dialog/nhan quyen/audit detail (`useDataImporterColumnConfig.jsx`, `DataImporterColumnConfigDialog.jsx`, `accountManagerPermissions.js`, `i18n.js` `import.noPermission.title`, `declMutationStore.js`, `importColumnConfig.js`, `commandCenterCommands.js`, `HQAgencyManager.tsx`, `AiAssistant.tsx`) va quick action Dashboard "Bat dau voi Import du lieu"; (2) Bao cao KPI long 2 `PageLayout` (`ReportCenterPanel` boc `ReportViewer`) -> 2 `<main>`; (3) h2 "Nhat ky He thong" trong card trang Nhat ky khac nhan menu "Nhat ky".
- `cng-ebm` (P3, chore, CLOSED 2026-11-21 task 16.4) - Da xoa code chet sau UX redesign (25 file: `reporting/ReportCenter.jsx`, `workflows/MSTWorkflowPanel.jsx`, `ReportingDashboardOverview.jsx`, `ReportInsight.jsx`, `ReportExport.jsx`, `ReportingExecutiveSummaryPanel.jsx` + model, `audit-log/*`, `auditLog/*`, `account-manager/{AccountManagerHeader,AccountTableColumns,useAccountManager}`, `lib/stores/declStore.js` + test rieng), `ReportingWorkspaceGuidePanel`, `compactSummary`, `FILE_IMPORT_COMMIT_ROUTE`, `ensureMSTEntriesForDeclRows` + 2 option `createDeclWriteStore`, bien/import khong dung (lint 70 -> 45 warning). Grid Tailwind v4: `_` thay `,` o `SupportContextPanel`, `DataHealthRolloutStatusPanel`, `KpiAdjustmentGuidanceDialog`; Nhat ky + khu export Bao cao KPI bo class chia cot (chia cot that lam ExportAuditReport bi cat chu o 1440, anh `.tmp/grid-check-16-4/out/`). Muc hoan (1)-(4) DA XU LY o task 9.2 `import-dates-and-dedup` (2026-11-25; (2) xoa het tru phan GIU ghi o bead `cng-cdr`; (4) da xong o task 7.5); con lai (5). Ghi chep goc: (1) bo option `markDeclRowsReviewed`/`unmarkDeclRowsReviewed` cua `useDataImporterReviewActions` (doi chu ky qua `useDataImporterWorkflowSession`/`useDataImporterSessionController`, nguoi dung chon hoan); (2) module khong co importer runtime nhung khong thuoc redesign: `src/lib/stores/` (index + mst/team/kpi/report/hq/serverSourceOfTruth), 21 primitive `src/components/ui/*`, `CollapsibleCard.jsx`, `ConflictResolutionDialog.jsx`, hooks `useDestructiveConfirm`/`useEditPermission`/`useFieldValidation`/`useFormFeedback`/`useOnlineStatus`/`useQuickSearchFavorites`/`useReportQuickSearchFavorites`, lib `crdtTracker`/`ecusErrorClassifier`/`ecusMstBadge`/`ecusTimeoutUtils`/`fetchWithRetry`/`prefetchManager`/`storageSyncErrors`, `src/tokens/index.ts`; (3) `useRulesEditorWorkflow` van tra `historyCollapsed` khong ai dung; (4) vitest `exclude` chua co `.tmp/**` (spec Playwright tam trong `.tmp/` bi gom nham); (5) neu muon Nhat ky/Bao cao KPI chia 2 cot thi can ban gon cua `ExportAuditReport` truoc.
- `cng-lr2` (P2, task, CLOSED 2026-12-13 - Lan chot xong) - Chot quyet dinh mo QĐ-02..QĐ-06 trong `design.md`. Ket qua ghi o `design.md` muc "Kết quả chốt (Lan, 2026-12-13)": QĐ-02 noi quyen dong bo ECUS -> `cng-5kpd`; QĐ-03 giu hoi sinh + dem o preview -> `cng-fgum`; QĐ-04 loi thoi (server da tu tinh KPI khi import); QĐ-05 do file-commit -> `cng-nxyj`; QĐ-06 giu 500 import_jobs -> `cng-1osi`.
- Follow-up tu vong chot quyet dinh 2026-12-13 (discovered-from `cng-0jr`; hop mot slice vi cung cham declarationsImportService/declarationsService):
  - `cng-5kpd` (P2, task, CLOSED 2026-12-14) - Noi quyen dong bo ECUS phia server: quan tri vien hoac bat ky tai khoan nao co `syncManage` (bo dieu kien vai tro manager o `ecusBridgeAccess.ts:76`; frontend `canSyncEcus` cap nhat cung).
  - `cng-fgum` (P2, task, CLOSED 2026-12-14) - Import preview dem va hien so to khai da xoa mem se duoc khoi phuc (giu hanh vi hoi sinh, them minh bach).
  - `cng-p1w3` (P2, task, CLOSED 2026-12-14) - Import bo sung truong con trong/thieu cua to khai da ra soat (khong ghi de gia tri co san) + dem o preview; hien tai `mergeDeclarationRows` khoa hoan toan chi promote suffix.
  - `cng-9ppf` (P2, task, CLOSED 2026-12-14 - sua tay tung to mo theo quyen; sua hang loat tu 2 to van giu khoa ra soat, chi admin ghi de) - Sua tay to khai da ra soat mo rong cho tai khoan co `importEdit`, khong chi `accountManage` (`declarationsService.ts:117`); cap nhat thong bao loi frontend "Tờ khai đã rà soát chỉ quản trị viên mới được chỉnh sửa".
  - `cng-nxyj` (P3, task, OPEN) - Do thoi gian file-commit 5.000 dong tren staging; neu > 30s thi chuyen job async (QĐ-05, viec ky thuat).
  - `cng-1osi` (P3, chore, CLOSED 2026-12-17) - Giu 500 `import_jobs` moi nhat khi ghi PostgreSQL (QĐ-06, viec ky thuat). Postgres prune sau moi writeJob, khong xoa job queued/running; SQLite fallback giu nguyen gioi han 50 co san.
- Follow-up mo tu nghiem thu 6.1 spec `import-dates-and-dedup` (2026-11-21, bang chung `evidence/import-dates-and-dedup/`):
  - `cng-9d3` (P3, bug, CLOSED - task 8.1) - `tests/properties/ecusTimeoutClamping.property.test.ts`: `fc.double` thieu `noNaN`.
  - `cng-i5p` (P3, bug, CLOSED - task 8.1) - `tests/apps.ecusBridgeSyncScheduler.test.js` chap chon khi chay ca bo. Task 6.2 sua tiep: `computeNextSyncAt` dung `task.getNextRun()` cua chinh task (khong tao task tam, truoc day moi `getStatus()` de lai 1 task node-cron chay ngam va `nextSyncAt` luon null), `destroy()` thay `stop()` de go khoi registry; test moi `tests/apps.ecusBridgeSyncScheduler.nextRun.test.js`; property `syncConcurrencyGuard` "truly discarded" chap chon khi dong ho gia dung moc giay (tick dau +1000ms, sync +1001ms) -> dat dong ho giua giay.
  - `cng-2bc` (P2, bug, CLOSED - task 8.1) - Trang Diem KPI +/-: so thich loc luu localStorage, khong ghi shared-sync.
  - `cng-uj0` (P3, task, CLOSED - task 8.1) - Buoc Kiem tra "C/O, Ma C/O"; ngay `yyyy-mm-dd` o bang Gan MST.
  - `cng-04x` (P3, bug, CLOSED - task 6.2) - `tests/properties/navigationStateRoundTrip.property.test.js`: generator map `-0` -> `0` (JSON khong giu dau `-0`); seed -1773256107 fail truoc sua, pass sau sua.
- Khoa shared-sync may chu v4 khong nhan (task 6.2, bang chung `evidence/import-dates-and-dedup/shared-sync-audit.json`; `writeSharedSyncValue` chi nhan `team_roster_v1`, `kpi_command_center_pins_v1`):
  - `cng-g72` (P1, bug, CLOSED 2026-11-26, spec v4-save-paths-data-loss-fix nhom A) - Diem KPI +/-: tao/sua/duyet/tu choi/xoa mem qua `/api/v4/kpi-adjustments` (migration 013), cache chi doi sau khi may chu xac nhan.
  - `cng-stx` (P1, bug, CLOSED 2026-11-26, nhom B) - Quy tac KPI: luu/them/dat mac dinh/xoa/khoi phuc qua `/api/v4/kpi-rules/sets` co lich su (migration 014).
  - `cng-il0` (P1, bug, CLOSED 2026-11-26, nhom C1 + C2) - To doi giu ma dong; Gan MST ghi qua `/api/v4/mst-assignments/batch`, lich su do may chu ghi, luu To doi dong bo gan MST trong cung giao dich, luu Gan MST khong xoa Dai ly HQ cua MST khac (migration 015).
  - `cng-b19` (P1, bug, CLOSED 2026-11-26, nhom D) - Cau hinh cot tab Danh sach luu theo tai khoan qua `/api/v4/ui-preferences`.
  - Follow-up mo tu spec `v4-save-paths-data-loss-fix` (2026-11-26; bang chung `evidence/v4-save-paths-data-loss-fix/acceptance.json`):
    - `cng-9tac` (P1, task, OPEN) - Ap dung migration 013 den 015 o moi moi truong truoc khi dung ban luu moi (moi ap o DB test `kpi_cutover`).
    - `cng-fxz` (P2, bug, CLOSED 2026-11-26) - Client khong nap `team_roster_v1` tu may chu luc mo trang nen trang To doi co the hien roster mac dinh. Sua: `loadSharedBootstrap` trong `storageClient.js` goi `GET /api/v4/shared-sync/bootstrap` khi co phien dang nhap (App.tsx) + refresh theo trang (`refreshSharedKeys` khi mount TeamManager, rules workflow, MST workspace, KPIAdjustments, HQAgencyManager, ImportListTab); root cause la `initSharedStorage` bi rut con stub khi tach v4.
    - `cng-c25` (P2, bug, OPEN) - Kiem quyen teamsEdit cho `PUT /api/storage/team_roster_v1` (duong legacy `legacyCompatShared.ts`).
    - `cng-40z3` (P2, task, CLOSED 2026-11-26) - Kiem tren trinh duyet that bon trang luu (cau hinh cot, Diem KPI +/-, Quy tac KPI, Gan MST/To doi/Dai ly HQ). Da chay Playwright headless `.tmp/browser-accept.mjs`: 24/24 kiem tra dat (bon luong C1/B/A/C2 luu chi bao sau 2xx, loi mang bao tieng Viet + giu nhap, du lieu con sau reload, 0 PUT khoa bi chan, 0 page error); 503 `feedback-training` la hanh vi thiet ke khi runtime module khong duoc noi trong stack test.
    - `cng-1v2` (P2, task, OPEN) - Tach `src/lib/storeRuntime.js` (1767 dong) duoi 800 dong.
    - `cng-jal` (P3, task, OPEN) - Tach `src/components/HQAgencyManager.tsx` (945 dong) duoi 800 dong.
    - `cng-rdm` (P3, feature, OPEN) - Man xem va khoi phuc phieu KPI da xoa mem.
    - `cng-rda` (P3, task, OPEN) - Kiem bao cao KPI phia may chu doc phieu diem vua duyet hay ban tong hop cu.
  - Da ghi nhan, khong mo bead moi: `audit_logs_v1` (bead co san `cng-3tx`), `decl_history_v1`, `decl_deleted_log_v1`, `hq_history_v1` chi la cache/log phu, ghi da `.catch`; du lieu that o `/api/v4/declarations/:id/events`, `/imports/deleted-declarations`, `/api/v4/hq-agencies/history`. `kpi_adjustment_settings_v1` luu qua `PUT /api/v4/kpi-adjustments/settings`, `kpi_report_schedule_v1` qua `/api/v4/reporting/schedules` (OK). Code chet: `src/lib/rules/rulesCore.js` (+ ca thu muc `src/lib/rules/`) da xoa o task 9.2; `saveReportSchedule`/`deleteReportSchedule` (`src/lib/reportSchedules.js:249-305`) GIU vi `tests/helpers/mockApiState.js` (mock API cua Playwright fixtures + vitest) con dung de gia lap `/api/v4/reporting/schedules`.
- Muc hoan o Notes spec `import-dates-and-dedup` (task 6.2): `cng-e13` (F-15 `resolveIsExport`), `cng-z3z` (kiem MST khi import to khai), `cng-0vt` (hoi MST nghi sai khi luu tung dong), `cng-kia` (MST 12 chu so). DA DONG 2026-12-17: `cng-310` (canh bao trung trong cung file, chi nguon file), `cng-q2t` (loi ngay kem gia tri goc raw_date), `cng-uiz` (chi ECUS dung preferMonthFirst), `cng-874` (docs/operations/excel-date-parsing.md), `cng-fle` (mojibake importer.js), `cng-618` (canh bao so to 11 so khong bat dau 10/30). Da dong truoc do: `cng-9gl`, `cng-n9j`. Toi uu `listDeclarationsBySoTk` da xong o task 7.4.
- Du lieu thu "LIST COMMIT 14.2" tren DB cutover giu lai theo yeu cau nguoi dung; xoa khi hoan thien toan he thong.
- Follow-up mo tu task 9.2 `import-dates-and-dedup` (don file rac, 2026-11-25; quet bang `.tmp/orphan-graph-9-2.mjs`):
  - `cng-cdr` (P3, chore, OPEN) - Noi day hoac go 5 module chi co test rieng, chua tung noi vao runtime: `apps/ecus-bridge/src/{healthMonitor,retryEngine,retryQueue,syncScheduler}.js` (spec system-redesign-2026 muc 8-12) va `server-v4/src/persistence/constraintViolationError.ts` (Req 13.4). Nguoi dung chon giu o 9.2.
  - `cng-hkb` (P3, chore, CLOSED 2026-12-17) - Go 21 dependency khong con import sau khi xoa 21 primitive `src/components/ui/*` (`@hookform/resolvers`, `react-hook-form`, 11 goi `@radix-ui/react-*`, `date-fns`, `embla-carousel-react`, `framer-motion`, `input-otp`, `next-themes`, `react-day-picker`, `react-resizable-panels`, `vaul`); can `pnpm install` + build + test. Da go ca 21 (lockfile giam 485 dong); `@radix-ui/react-toggle-group` van giu vi toggle-group.tsx dung; chunkStrategy regex khong can doi.
  - `cng-6nq` (P2, bug, CLOSED 2026-11-25, task 9.3) - `pnpm test:safe:all` chi chay `tests/server-v4` + `vitest.frontend.config.mjs`; 45 file test khong nhom nao chay (`tests/**/*.test.ts` ngoai server-v4, `tests/apps*.test.js`, `tests/server.*.test.js`, `tests/e2e.*`, `tests/scripts/**`...). Da them nhom `rest` (`scripts/lib/testSafeCore.mjs` `partitionTestFiles`/`planGroupShards`, lenh `pnpm test:safe:rest`).
  - Giu, khong mo bead: `server-v4/src/cutover/*` + `server-v4/src/migration/*` (spec v4-production-write-cutover con muc 4/5/7/8 noi day; migration chay qua `.cutover/apply-pending.mjs`/`run-migration.mjs`); de xuat cu `git rm --cached data/storage.sqlite` + ignore van cho nguoi dung quyet.
Rule:
- Every unfinished item from review notes, rollout plans, decomposition plans, or UX backlogs must be in one of two states:
- mapped to an open bead in this file
- explicitly marked deferred or removed in its source document

Current open epics:
- `cng-livg` (P2, epic, CLOSED 2026-12-10 - xong A1-C1; go-live: khong migration, rebuild + restart API) - Spec `.kiro/specs/report-adjustments-stats/`: tab Diem cong tru cua Bao cao KPI theo huong thong ke (y tuong 1,2,3,4,5,7 Lan chon)
- `cng-uewx` (P2, epic, CLOSED 2026-12-10 - xong A1-F3; F2 11/14, con lai la bead doc lap; go-live: khong migration, rebuild + restart API) - Spec `.kiro/specs/report-page-upgrade/`: nang cap toan dien trang Bao cao KPI - sua tuong phan tab va tooltip o nen toi / tuong phan cao, link Viec can xu ly toi dung bo loc, xu huong 6 thang dung nghia, o To khai co giay phep, 4 che do bieu do to doi, tab Theo doanh nghiep, Nhan dinh trong ky, bieu do cot khoi luong theo ngay, chi tiet to co thanh chuyen to, popup nhan vien lam lai, tai nhanh (1 lan goi, khong gui lap dong to khai), cac ban xuat Excel/CSV/PDF dong bo voi trang. 21 task A1-F1 + nghiem thu F2-F3. Bao gom cng-vz4r, cng-mtl8, cng-k5xz.
- `cng-sr1` - Server Dependency Retirement Program
- `cng-0jr` - Import Area Redesign (spec `.kiro/specs/import-area-redesign` xong muc 1-14; con follow-up `cng-0jr.7`, `cng-0jr.10`)
- `cng-itgs` - MST Assignment Periods (A1-A6 xong; tiep theo A7 checkpoint tren database test that)
- `cng-6y3v` - Spec `.kiro/specs/kpi-reconcile-and-rules/` (P1, viet xong 2026-12-01, XONG TOAN BO 2026-12-04: A1-E3, nghiem thu API 7/7 phase + trinh duyet 22/22 PASS, backfill stack thu dem thua=0; follow-up cng-ot2n): may chu tu doi chieu loai tru giay phep khi nhap Excel, dong bo ECUS va khi luu quy tac; sua loi tinh thua diem giay phep khi moi ma deu bi loai tru; trang To khai co trang thai doi chieu va cong cu "Doi chieu lai ky nay"; man Quy tac KPI moi (dong task 3.5 ui-refresh-2026). 19 task A1-E3. Loi F3 (bao cao dem thua SO GIAY PHEP khi moi ma bi loai tru; diem KPI khong sai) da sua truoc o bead cng-i2du.
- `cng-ot2n` - Spec `.kiro/specs/kpi-date-effective-scoring/` (P3, viet xong 2026-12-04, dang thuc thi: A1-B1 xong (cng-ot2n.1/.2/.3/.5)): diem KPI theo ngay to khai — lich ap dung quy tac (migration 019), moc goc dong bang qua khu luc go-live, hop thoai luu hoi "Ap dung tu ngay", bao cao/doi chieu/danh sach to khai chon quy tac theo ngay. 13 task A1-D3.
- `cng-2kqj` (P1, epic, CLOSED 2026-12-04 - xong 23/23 task A1-D3; go-live theo `cng-bi6i`) - Spec `.kiro/specs/team-roster-upgrade/` (Lan da duyet, trien khai tu 2026-12-04): nang cap trang To doi ca giao dien lan tinh nang — giai doan o to (chuyen to theo ngay, bao cao thang cu khong doi), cho nghi thay vi xoa, truong to (chi hien thi), ten goi khac, so lieu thang, muc "Can xu ly", lich su tung thay doi, chong ghi de khi hai nguoi cung sua (migration 020). 23 task A1-D3. Thay pham vi task 3.4 cua ui-refresh-2026.
- `cng-ubvz` (P2, epic, CLOSED 2026-12-08 - xong 15/15 task + nghiem thu doc lap E2/E3) - Spec `.kiro/specs/ecus-operator-attribution/`: doc may truyen/khai tam/nhap nhap va co nhap XML tu ECUS (chi doc), danh muc may tinh o tab "May tinh" cua trang Gan MST, danh sach to khai lech nguoi lam voi xu ly hang loat. Nghiem thu doc lap: parity luat-vs-view 15/16 (T15 lech da biet -> cng-ujs6), API 51/51 x 2 lan, trinh duyet 18/18, ECUS that chi-doc tren DB nhap (25 to MST 2300861878 ve dung Ha 14/Hanh 11, 0 sai); da sua 2 loi nho kem test hoi quy; go-live theo trinh tu trong bao cao (migration 022 chua ap o moi truong that).

Current highest-priority ready items:
- `cng-72i8` (P3, y tuong hoan) - trang quan tri cho phep tu sua ten hien thi chi cuc trong hq_office_catalog; xuat phat tu cau hoi cua Lan luc nghiem thu hq-office-stats (2026-12-11), Lan dong y hoan vi danh muc tu hoc khi nhap to khai va nhu cau doi ten rat hiem
- `cng-0jr.7` - ap dung migration 012 (declaration_events bo FK) o moi moi truong
- `cng-9tac` - ap dung migration 013-015 (duong luu Diem KPI +/-, Quy tac KPI, Gan MST) o moi moi truong
- `cng-bi6i` - ap dung migration 020 va deploy ban To doi moi o moi truong that (go-live team-roster-upgrade; moi ap o DB test `kpi_cutover`)
- `cng-e8ot` (P1, epic) - GO-LIVE v4: chuyen du lieu ban v3 dang chay o cong ty sang v4 TRUOC khi bat dong bo ECUS tu dong; sau do dong bo tu dong chi lay to khai tu moc ngay Lan chon (khong quet bu 13 thang). Can spec rieng + Lan cung cap vi tri du lieu v3.
- `cng-mun3` - doc lai /imports/alerts va /reporting/view theo ky sau khi bui lang (follow-up cua spec declarations-page-upgrade)

Da xong va dong (2026-12-11, khong con trong ready): cng-cx71 (staff khong con 403 /auth/accounts), cng-6um (Lan khong can truong nhanh), cng-agoy, cng-nmdd, cng-f2o5, cng-2nc6, cng-babv, cng-45mu, cng-k62d, cng-696w, cng-cd7p, cng-deiw (dot UI nho). EPIC cng-qhvz hq-office-stats DONG 2026-12-11: xong 8/8 task D1-D8, Lan da nghiem thu va duyet danh muc 11 chi cuc; test:safe:all 7.077/7.077 PASS; viec con lai ngoai spec — them 2 cot MA_HQ/TEN_HQ vao cau truy van ECUS that luc deploy (release-note.md); CHUA COMMIT, cho Lan yeu cau.

Da xong va dong (2026-12-10, khong con trong ready): cng-uewx (epic report-page-upgrade), cng-uewx.7, cng-vz4r (mo trang con 1 /view + 1 lich gui), cng-2dlu, cng-z8u4, cng-d1z1, cng-182o, cng-kuij, cng-79j9.

Da xong va dong (2026-12-08, khong con trong ready): cng-5md3 (quan ly 0 to khai khong con lot xep hang nhan vien — countOnly resolve theo ngay cuoi ky); cng-l10g (epic team-roster-manager-dates xong 10/10 — nhom Quan ly chi dem so to khong tinh diem, correction admin-only, migration 024); cng-ujs6 (migration 023 them vn_fold vao SQL, view so vn_fold ca 2 ve — bang chung 49/49 + 389/389 + 15/15); cng-nzkl (test chap chon da sua, 0 loi / 40 lan chay).

## Frontend Modernization Shell/State

Epic: `cng-1wj` (closed)  
Source set: `Opus_review_v2.md`, Stitch design deliverables, `task.md`

- `cng-1wj.1` - opus-review-fact-check-freeze (closed; source brief locked in `docs/opus-review-v2-modernization-brief-2026-04-02.md`)
- `cng-1wj.2` - shell-design-stitch-foundation (closed; Stitch project `projects/2389602522155416936`, design system `assets/ec04f12fca7146309a2f634e5bbe79e9`)
- `cng-1wj.3` - shell-navigation-contract (closed)
- `cng-1wj.4` - shell-unified-header-layout (closed)
- `cng-1wj.5` - dashboard-landing (closed)
- `cng-1wj.6` - command-center-refactor (closed)
- `cng-1wj.7` - workflow-guide-stateful-panel (closed)
- `cng-1wj.8` - shell-loading-empty-error-primitives (closed)
- `cng-1wj.9` - state-extraction-wave-a (closed; shell navigation, command center, dashboard summary moved to dedicated hooks/selectors)
- `cng-1wj.10` - state-extraction-wave-b (closed; report schedules, import column config, and KPI adjustments extracted behind `store.js` facades)
- `cng-1wj.11` - modernization-regression-hardening (closed; runtime shell smoke and regression matrix xanh)

## KPI Adjustments Follow-up

- No open child tasks currently tracked for this follow-up; `cng-1se` is closed in commit `a54be12`.

## Store Decomposition Program

Epic: `cng-ro9` (closed)  
Canonical board: `docs/store-decomposition-execution-board.md`

- Historical completed slices before epic bootstrap:
  - `cng-vtn` - store-mst-assignment-extraction (closed; MST assignment + MST history helpers are now extracted behind the existing facade with dedicated regression coverage)
  - `cng-y29` - store-hq-agency-extraction (closed; HQ agency rows + HQ history helpers are now extracted behind the existing facade with dedicated regression coverage)
  - `cng-gti` - store-deleted-decl-log-extraction (closed; deleted declaration log helpers are now extracted behind the existing facade with focused regression coverage for storage/filter/limit behavior)
  - `cng-d51` - store-decl-history-extraction (closed; declaration history helpers are now extracted behind the existing facade with focused regression coverage for sanitize/persist/read behavior)
- Active/resume-safe child chain:
  - `cng-ro9.1` - store-decomposition-bootstrap (closed; wave-0 anti-drop bootstrap for board, bead graph, notebook, and backlog reconcile)
  - `cng-bl9` - store-audit-log-extraction (closed; wave-1 audit facade extraction behind the existing store shim)
  - `cng-ro9.2` - store-rules-persistence-extraction (closed; wave-1 rules persistence facade extraction behind `src/lib/store.js` with dedicated module coverage)
  - `cng-ro9.3` - store-team-roster-extraction (closed; wave-2 team roster domain extraction behind `src/lib/store.js` with dedicated module coverage)
  - `cng-ro9.4` - store-decl-read-extraction (closed; wave-3 declaration read/query split behind `src/lib/store.js` with dedicated module coverage in `src/lib/declReadStore.js`)
  - `cng-ro9.5` - store-decl-save-pipeline-extraction (closed; wave-3 declaration save/import pipeline split behind `src/lib/store.js` with dedicated module coverage in `src/lib/declWriteStore.js`)
  - `cng-ro9.6` - store-decl-mutations-extraction (closed; wave-3 declaration lifecycle mutations split into `src/lib/declMutationStore.js` with dedicated module coverage)
  - `cng-ro9.7` - store-core-helpers-extraction (closed; wave-4 shared core helper extraction into dedicated helper modules while keeping `store.js` as facade)
  - `cng-ro9.8` - store-caller-migration (closed; wave-5 low-risk caller migration landed in 2 batches and reduced residual source imports enough to proceed to shim phase)
  - `cng-ro9.9` - store-shim-lockdown (closed; wave-6 moved the heavy runtime facade into `src/lib/storeRuntime.js` and left `src/lib/store.js` as a thin deprecated compatibility shim)

## Server Dependency Retirement Program

Epic: `cng-sr1`
Canonical board: `docs/server-retirement-execution-board.md`
Frozen inventory: `docs/server-retirement-inventory.json`

- `cng-sr1.1` - bootstrap-and-inventory-freeze (closed; board/notebook/backlog surfaces, frozen direct-import inventory, `packages/backend-shared` skeleton, and `pnpm verify:server-retirement` are in place)
- `cng-sr1.2` - sqlite-snapshot-and-persistence-extraction (closed; `server-v4` and wave-2 tests now import SQLite/snapshot/projection helpers from `@kpi/backend-shared/persistence`, and direct-import gate dropped to 8 runtime / 31 test refs)
- `cng-sr1.3` - reporting-export-observability-extraction (closed; reporting/export/observability helpers and the legacy report bridge now flow through `@kpi/backend-shared/reporting`)
- `cng-sr1.4` - ecus-and-auth-bootstrap-extraction (closed; ECUS bridge plus auth/bootstrap/runtime helpers now flow through `@kpi/backend-shared/{ecus,auth,runtime}`)
- `cng-sr1.5` - legacy-test-and-orphan-helper-migration (closed; all direct runtime/test imports from `server/**` are removed and the verifier baseline is fully zeroed)
- `cng-sr1.6` - server-entrypoint-retirement-and-delete (closed 2026-12-16; cong viec da merge tu bed89ac 2026-04-20 — `server/` da xoa, bead chi bi sot khong dong)

## System Redesign 2026 — Backend Coverage

Spec: `.kiro/specs/system-redesign-2026`

- `cng-4gc` - Reconstruct full AI assistant backend in Server_V4 (open; task 7.4 audit shipped a thin `/api/v4/ai/*` module returning 503 `AI_NOT_CONFIGURED` in `server-v4/src/modules/ai/aiRoutes.ts` because the legacy AI backend was deleted with `server/`. Rebuild provider dispatch, config persistence, KPI snapshot, insights generation, and cache, then wire `registerAiRoutes` deps into the AI domain module.)

## Hard-gate Cutover Program

Epic: `cng-m2r` (closed)  
Source set: `docs/operations/v4-cutover-execution-board.md`, `task.md`

- `cng-m2r.1` - Phase 0 Re-baseline contract/parity gates (closed)
- `cng-m2r.2` - Phase 1 Remove frontend legacy auth fallbacks (closed)
- `cng-m2r.3` - Phase 2 Remove server-v4 legacy compat routes (closed)
- `cng-m2r.4` - Phase 3 Migrate scripts off `server/index.js` (closed)
- `cng-m2r.5` - Phase 4 Decommission legacy runtime entrypoint (closed)
- `cng-m2r.6` - Phase 5 Big-bang cutover window + hypercare (closed; UAT smoke blockers resolved)

## Big-bang Program (PLAN.md) [closed]

Epic: `cng-mbu` (closed)  
Source set: `E:/OneDrive - MSFT/Desktop/PLAN.md`, `docs/big-bang-execution-status.md`, `task.md`

- `cng-mbu.1` - W1 Contract and Architecture Freeze (closed)
- `cng-mbu.2` - W2-3 Backend Full Modularization (closed)
- `cng-mbu.3` - W3-5 Frontend Redesign Canonical Client (closed)
- `cng-mbu.4` - W5-6 Integration and Behavior Parity (closed; depends on `cng-mbu.2`, `cng-mbu.3`)
- `cng-mbu.5` - W6-7 Hardening and UAT (closed; depends on `cng-mbu.4`)
- `cng-mbu.6` - Release Gates and Acceptance Closure (closed; depends on `cng-mbu.4`, `cng-mbu.5`)
- `cng-mbu.7` - W8 Big-bang Cutover and Hypercare (closed; depends on `cng-mbu.6`)
- `cng-mbu.8` - Context Continuity and Session Bootstrap (closed)

## Technical Stabilization

Epic: `cng-2k4` (closed)
Source set: `Gemini_review_V1.md`, `docs/gemini-review-v1-factcheck-2026-03-25.md`, `docs/server-v4-rollout-plan-2026-03-25.md`, `frontend-wave1-decomposition.md`, `task.md`

- No open child tasks currently tracked in BD for epic `cng-2k4` (epic closed).

## Sync Latency And Disconnect Refactor

Epic: `cng-yn6`
Source set: user latency/disconnect investigation, `task.md`

- `cng-yn6.1` - SYNC-1 notebook and baseline (closed)
- `cng-yn6.2` - SYNC-2 canonical shared-sync server-v4 routes (closed)
- `cng-yn6.3` - SYNC-3 migrate storage client to canonical shared-sync API (closed)
- `cng-yn6.4` - SYNC-4 isolate sync failures and LAN retry policy (closed)
- `cng-yn6.5` - SYNC-5 optimize persistence hot path (closed)
- `cng-yn6.6` - SYNC-6 verify contract, regression, and perf (closed)
- `cng-yn6.7` - SYNC-6 cleanup SQLite declaration row-level persistence + notebook/backlog reconcile (closed)

## UX Improvement Backlog

Epic: `cng-7z0`
Source set: `docs/ux-improvement-backlog.md`

### KPI Adjustments

### ECUS Declaration Sync

### MST Assignment And Staffing

- `cng-itgs` (P1, epic, OPEN) - Implement spec `.kiro/specs/mst-assignment-periods/` (29/11/2026): giai doan gan MST co chuyen giao tu dong dong giai doan cu, MST moi tu dang ky tu import, resolver server dung chung cho ECUS+Excel, ap dung lai cho to khai cu co xem truoc, workspace UI moi. 23 task A1-E2; Lan duyet spec 30/11/2026. A1-D8 va F1-F6 da xong (chi tiet progress.md cua spec), spec da xong toan bo A1-E2 (2026-12-02). Thay the pham vi task 3.3 cua ui-refresh-2026 cho MST (HQ agency chi refresh token).
- `cng-wqrd` (P2, bug, DONE 2026-12-02) - MST cold-open: bo loc lich su khong hoat dong khi cache trong (useMSTAssignmentHistoryWorkspace khong subscribe sau bootstrap). Hook useMSTAssignmentHistoryWorkspace da bi xoa cung workspace cu trong spec mst-assignment-periods; man hinh moi dung useMstPeriods (khong con bug). Dong khi E2 xong.
- `cng-5tqo` (P3, enhancement, OPEN) - MST panel: hien thi lich su gan/go dai ly HQ trong panel chi tiet MST (spec mst-assignment-periods 7A.7). Su kien da ghi trong tax_code_agency_binding_events, UI panel chua co muc lich su; man hinh cu HQAgencyManager da xoa o F6.

### Navigation And Notifications

### Reporting And Automation

- `cng-54iw` (P3, bug, OPEN, phat hien luc nghiem thu E3 ngay 2026-12-09) - Ten file Excel xuat tu may chu mat chu đ/Đ tieng Viet: slugify() trong packages/backend-shared/src/reporting/reportExport.js bo ky tu đ nen "Vũ Đức Thắng" thanh bao-cao-kpi-nhan-vien-vu-uc-thang.xlsx. Spec E3 cam doi ten file nen chua sua; sua bang cach doi đ→d, Đ→d truoc buoc NFD, kem test, o mot slice rieng.
- `cng-jxnc` (P2, chore, CLOSED 2026-12-09 - nen gzip JSON lon, wire 429KB->35KB, accept 14/14 x2) - report-page-upgrade F1: view rows=0 nang 430KB vuot ngan sach 150KB (check 1). Truong cu theo hop dong cong-them; server khong gzip (nen con ~35KB). Huong: bat compression, luoc truong long lazy-load, hoac dinh chinh ngan sach.
- `cng-kf1r` (P2, bug, OPEN, F3 review 2026-12-09) - useReportDetailRows khong truyen ruleId; /detail cham theo rule ACTIVE thay vi rule dang chon. Sua nho: truyen selectedRuleId vao hook (ReportStaffView/ReportTeamsView).
- `cng-zba1` (P2, bug, ~~OPEN~~ CLOSED 10/12/2026) - StaffDetailDialog thieu loading/error/retry cho to khai lazy. Da sua: hien Dang tai/loi + nut Thu lai o ca 2 tab To khai va Phieu diem theo pattern TeamDetail (spec 13), test 49/49.
- `cng-d1z1` (P2, bug, CLOSED 2026-12-10 - team=<key> doc tu URL khi mo, ghi len URL khi mo to, back/forward khoi phuc; F2 buoc 6 PASS) - Mo rong to khong ghi team=len URL; copy link mat trang thai. readReportUrlState().teamKey la code chet.
- `cng-h328` (P2, bug, DA SUA 10/12/2026, bead da dong) - Export server truyen ruleTimeline khi bo quy tac duoc chon la bo active (nho hon mo ta — chi thieu truyen tham so).
- `cng-kuij` (P2, bug, CLOSED 2026-12-10 - dedupe inflight detail o module scope; F2 buoc 5 PASS) - Mo rong 1 to goi /detail 2 lan giong nhau: pendingRef instance-level bi StrictMode remount danh lua. Sua: module-level dedupe nhu fetchViewModelDeduped.
- `cng-2dlu` (P1, bug, CLOSED 2026-12-10 - goc: enterProps spread className ghi de luoi 2 cot o lan mo dau moi ky; gop class, F2 buoc 11 PASS) - Panel Nhan vien dan dau sap chieu cao 26px tren desktop o view Tong quan; 23 dong trong DOM nhung khong hien thi. Bang chung .tmp/f2-shots/buoc-11-height-*.png.
- `cng-182o` (P2, bug, CLOSED 2026-12-10 - adjustmentsHref mang month cua ky mot thang + status=pending; F2 buoc 3 PASS) - Link 'phieu cong tru cho duyet' o strip Viec can xu ly mo trang adjustments thang hien tai thay vi thang ky bao cao — nguoi dung khong thay viec can lam.
- `cng-79j9` (P2, bug, CLOSED 2026-12-10 - dedupe inflight schedules + bo qua hydration echo 1.5s, nut Tai lai van ep tai; F2 buoc 5 PASS) - /api/v4/reporting/schedules fetch trung 2 lan khi mo trang bao cao (cung lop loi StrictMode nhu cng-kuij).
- `cng-z8u4` (P2, bug, CLOSED 2026-12-10 - dialog chi dong khi danh sach nhan vien da tai; F2 buoc 6 PASS) - Link co staff= khi mo lai bi xoa param va dialog khong bat — hoi quy Lan tung bao; chia se lien ket vo dung cho dialog nhan vien.
- `cng-2nc6` (P2, bug, CLOSED 2026-12-11 - da sua cung cng-babv — SegmentedControl flex-wrap + max-w-full; do 390px tat ca tab scrollWidth=390, F2 buoc 1 ngay 2026-12-09) - Trang bao cao scroll ngang o mobile 390px (ban dau ca 3 view; sau sua luoi cng-2dlu ngay 2026-12-10 chi con tab To doi rong 569px).
- `cng-nmdd` (P2, bug, CLOSED 2026-12-11 - da sua — rail dung activationMode=manual, Tab chi di focus, xac nhan lai F2 buoc 10 ngay 2026-12-09) - Shell: focus ban phim bi reset ve body khi widget panel unmount; Tab ket vong trong cac panel an cua tab shell khac, 120 nhip khong toi tablist bao cao. Bang chung .tmp/f2-shots/buoc-10-keyboard.png.
- `cng-3oxr` (P3, bug, OPEN, F2 buoc 14 ngay 2026-12-09) - View doanh nghiep mat page-size sau reload (param size bien mat khoi URL, ve 50 mac dinh).
- `cng-696w` (P3, bug, CLOSED 2026-12-11 - da sua — cua so tuoi chi ap cho lan tai thanh cong dau tien, F3 review 2026-12-09) - Staleness window 1.5s trong useReportViewerReadModel co the nuot cap nhat that sau import o tab khac.
- `cng-k62d` (P3, bug, CLOSED 2026-12-11 - da sua — attachViewExtras tinh tren du lieu day du roi moi cat limit, F3 review 2026-12-09) - limit lam summary extras sai lech (staff.items bi cat truoc khi tinh daily/licensedDecls) — bay caller tuong lai.
- `cng-j9pl` (P3, task, CLOSED 2026-12-18 - giai quyet trong cng-5vp7 muc D: /detail doc tu cache read model chung, do 5-6ms tren kho thu) - /detail rebuild toan bo read model moi lan goi; nut co chai hieu nang khi du lieu lon (hien ~230ms nen chap nhan duoc).
- `cng-uav4` (P1, task, OPEN - xong phan ky thuat 2026-12-21, cho Lan kiem, so tay deploy/README-docker.md) - Deploy v4 len Docker may nay (cong 5000) va chuyen du lieu v3 sang PostgreSQL.
- `cng-k93g` (P2, feature, OPEN - commit 85077bb + push + da cap nhat ban chinh thuc 2026-12-21 (migration 033, 8 bang ai_*), cho Lan dan khoa AI that va dung thu, spec .kiro/specs/ai-assistant) - Tro ly AI: pop-up hoi so lieu, lam ho viec co xac nhan, ban tin sang, tu hoc; ket noi AI kieu OpenAI (9router, OpenRouter, Gemini...).
- `cng-zmtz` (P2, feature, OPEN - commit 051f242 + push + da cap nhat ban chinh thuc 2026-12-21, cho Lan dung thu roi dong, spec .kiro/specs/company-view-redo) - Bao cao: lam lai tab Theo doanh nghiep huong B, so sanh cung so ngay (ca tab Theo hai quan), sua nut Xuat Excel cua tab.
- `cng-n46q` (P2, feature, OPEN - commit 9ed565f + da cap nhat ban chinh thuc 2026-12-21, cho Lan bam ap dung tren giao dien, spec .kiro/specs/agency-machine-triage) - Gan MST va Dai ly: tab Dai ly HQ chon dai ly xem doanh nghiep, tab May tinh phan loai may nhanh + noi nguoi phu trach; sua ten cong ty chu hoa tron.
- `cng-xke4` (P2, feature, CLOSED 2026-12-21 - commit cuc bo, spec .kiro/specs/adjustments-tab-redo) - Bao cao: lam lai tab Diem cong tru y tuong B — dai 4 so, nhan dinh, chon nhan vien xem chi tiet.
- `cng-5ajv` (P2, feature, CLOSED 2026-12-20 - commit 21380e3, spec .kiro/specs/hq-view-upgrade) - Bao cao: nang cap tab Theo hai quan — chon chi cuc xem chi tiet, nhan dinh trong ky.
- `cng-h0te` (P2, bug, CLOSED 2026-12-20 - Lan duyet, commit 3749009) - Bao cao: dong bo giao dien view Theo doanh nghiep va sua ten mau khong ton tai.
- `cng-7ws1` (P2, feature, CLOSED 2026-12-20 - Lan duyet, commit 4b38519, spec .kiro/specs/staff-hq-tab) - Bao cao: tab Hai quan trong chi tiet nhan vien — chi cuc va loai hinh (y tuong C).
- `cng-5vp7` (P1, bug, OPEN - NGHIEM THU XONG 2026-12-18 cho Lan duyet commit, spec .kiro/specs/perf-read-speedup) - Hieu nang: Bao cao, trang To khai va chi tiet to khai cham sau dong bo 12 thang. A+B+C+D xong: bao cao 1 thang cold 3834ms warm 21ms, trang to khai 70ms, chi tiet 18ms; A/B byte-identical 0 vi pham; cache 7/7; test:safe:all 719/719 PASS. Bo sung toi 18/12 sau do tren trinh duyet that: sua cache bi vo moi 30 giay do accessTracker ghi so truy cap (pgWriteVersion bo qua access_machines/access_daily/auth_sessions, chung minh tren 5001: sau 35s van 102ms) + sua API sap khi PostgreSQL khoi dong lai (createPgPool gan listener error).
- `cng-2hho` (P1, bug, OPEN 2026-12-18, do that .cutover/measure-page-speed.mjs) - API /reporting/schedules doc toan bo to khai moi lan mo trang Bao cao (1,2s o 37k to, 5,7s o 330k).
- `cng-9qhj` (P1, bug, OPEN 2026-12-18) - Trang Quy tac KPI tai toan bo to khai decl_rows_v1 (83MB JSON o 37k to); o 110k to API sap het bo nho.
- `cng-86k7` (P2, feature, OPEN 2026-12-18) - Bao cao chi doc to khai trong cua so can tinh thay vi toan bang (cold 4,8s -> 15,5s khi 37k -> 330k to; RAM API toi 2,3GB).
- `cng-628c` (P2, bug, OPEN 2026-12-18) - Trang Doi nhom tinh 2 bao cao rieng khoa cache khac trang Bao cao (lan dau 7-12s).
- `cng-sv90` (P3, task, OPEN, F3 review 2026-12-09) - ReportViewer.tsx 1175 dong + 5 file vuot chuan (ReportStaffView 748, useReportViewerPreferences 588, StaffDetailDialog 546, reportViewerExportModel 509, TeamDetail 445); tach theo huong dan design.

### Reliability, QA, And Accessibility

- No open child tasks currently tracked in BD for epic `cng-7z0` (epic closed).

- Reconciled again on 2026-11-26 after committing the import-list, filter-presets and guest-view work (commits `20a7337`, `8bc2c32`, `289bb27`, local only) and opening epic `cng-7ft6` for spec `.kiro/specs/ui-refresh-2026` (skill `.devin/skills/kpi-ui-craft`, 3 mockups in `mockups/`, handoff prompt in `handoff-prompt.md`).
- `cng-7ft6` (P2, epic, DONE 2026-12-16) - Lam moi giao dien 2026 xong Phase 0-4; nghiem thu `.kiro/specs/ui-refresh-2026/acceptance.md` (54/56 Dat, R5.3 → `cng-7ft6.11`). Con `cng-7ft6.8` (email/Zalo, Lan hoan).
- [x] ui-refresh R5.3: dau bang To khai cach dinh noi dung 224px khi dang nhap, muc tieu 190px (cng-7ft6.11, CLOSED 2026-12-16 — dat 186px: dong dong bo len hang tab chung cua workspace, probe .cutover/measure-r53.mjs).
- `cng-7ft6.1` (P2, task, OPEN) - ui-refresh 0.1: an chuong thong bao khi chua dang nhap hoac khong co quyen notificationView (khach dang goi 401).
- `cng-7ft6.2` (P2, task, OPEN) - ui-refresh 0.2: go Ho tro va Dao tao khoi giao dien (SupportCenter, feedbackClient, prefetch, demoMode).
- `cng-7ft6.3` (P2, task, OPEN) - ui-refresh 0.3: go module feedback-training khoi may chu v4 (luon 503); khong dung migration.
- `cng-7ft6.4` (P2, task, OPEN) - ui-refresh 0.4: bo cac gioi han max-width, sidebar 15rem; do bang `.cutover/measure-shell.mjs` (baseline 48 PASS, 12 FAIL; noi dung 1128px o 1920).
- `cng-7ft6.5` (P2, task, OPEN) - ui-refresh 0.5: Lan chot mo chi-doc cho khach (he thong chi chay LAN): them 4 key shared-sync (mst_rows_v2, mst_history_v1, kpi_adjustments_v1, kpi_adjustment_settings_v1) va GET rules/history; audit_logs_v1 va reporting/schedules van dong, frontend ngung goi.
- `cng-gtdy` (P1, epic, DONE 2026-12-16) - Spec `.kiro/specs/admin-area-upgrade/` xong A0–G3: trang Quản trị (Tình trạng hệ thống, Nhật ký, Truy cập, Tài khoản, Sao lưu), chuông, Ctrl K, đăng nhập, bảng quyền 17 khóa, migration 028. Nghiệm thu G1–G3 sửa 2 lỗi chặn go-live (lộ tên máy cho người không có accountManage; trạng thái sao lưu chưa nối nên sự cố sao lưu trễ không bao giờ bật) và 7 lỗi nên sửa; bảng R1–R13 trong progress.md. Chưa push.
- `cng-1clf` (P3, feature, OPEN, hoan lai) - Y tuong cua Lan: bot tro ly AI dang popup tra loi dua tren du lieu he thong; Tro ly AI cu se bi go trong spec admin-area-upgrade (T1). Can Lan chon nha cung cap AI truoc khi viet spec.
- `cng-7ft6.6` (P2, task, OPEN) - ui-refresh pha 1 den 4: huong C Ben cang da chot, font Source Sans 3 tu public/fonts; tach bead theo tung task khi bat dau; gom gop Tong quan vao Bao cao KPI, Tong quan tuong tac (xep hang nhan vien, top cong ty, cong ty moi, tooltip bieu do), lam moi 4 view con lai, nghiem thu acceptance.md.

## Reconciliation Workflow

- Before ending a session, compare `bd ready --json`, `task.md`, and this file.
- If a new unfinished item appears during implementation or review, create its bead in the same session and add it here immediately.
- When closing a bead, update the source doc and `task.md` in the same session.
- If an item is intentionally deferred or removed, note that explicitly in the source doc instead of leaving an orphan unchecked line.

- [ui-refresh, pha 3] Trang Tong quan o theme toi con mot so tam nen sang (component hardcode mau, khong di qua token) — phat hien khi chup anh task 1.1 ngay 27/11/2026; ra khi pha 3 review tung man hinh.
- `cng-agoy` (P2, bug, CLOSED 2026-12-11 - da sua — resolveHydratedDeepLink khoi phuc tab sau khi phien hydrate) - Deep-link `?tab=<id can quyen>` roi ve fallback tab khi quyen user chua hydrate xong (`src/lib/appShellNavigation.ts` — `resolveVisibleAppTab`/`parseAppShellLocation`); phat hien trong nghiem thu task 1.3 ngay 27/11/2026.
- `cng-flxh` (P2, bug, CLOSED 2026-12-02) - goc re chung cua BC-B7/BC-B8/PR-H7: refreshSharedKeys va loadSharedBootstrap xoa cache cuc bo khi server tra raw null cho khoa chua co du lieu (loi production that, mat quy tac KPI dang hien thi); da sua de bo qua gia tri null, kem regression test trong tests/storageClient.test.js. Test 26/26 + 100/100 lien quan.
- `cng-zoxx` (P2, bug, OPEN) - Test `importWorkspace.contrast` fail co san tu task 1.1: test doi hoi token hex cu (`--ds-success: #059669`) trong khi direction C da thay bang token moi — test can cap nhat ky vong theo token hien hanh (xac nhan HEAD cung khong co hex cu).

- `cng-i16w` (P3, chore, OPEN) - 22 lint warnings react-refresh/only-export-components: cac file export lan component va helper/hang (vd Breadcrumbs.tsx) can tach file de Fast Refresh sach hoan toan; defer tu checkpoint ui-refresh 1.5 ngay 27/11/2026 vi can refactor kien truc rieng, khong phai loi runtime.
- `cng-9yzd` (P3, task, OPEN) - ui-refresh 2.7 follow-up: Lan quyet dinh xuat Excel cho khach (hien canExportReports mac dinh true trong useKpiPermissions, xuyen suot he thong); phat hien trong nghiem thu task 2.7 ngay 28/11/2026.
- `cng-mtl8` (P3, chore, CLOSED 2026-12-09 - xong trong E4 report-page-upgrade, cac file explorer cu da xoa) - ui-refresh 2.7 cleanup: go ReportingTeamSection.jsx va team branch cu trong ReportingScopeExplorerPanel.jsx sau khi ReportTeamsView thay the; defer vi staff view con dung explorer, can tach ro truoc khi xoa.
- `cng-dezs` (P3, bug, ~~OPEN~~ CLOSED 10/12/2026) - GET mst-assignments tra status viet thuong gay 409 stale gia khi doc-roi-ghi. Da sua server: resolveStatus chi trim, tra nguyen trang canonical, bo lowercase + fallback tieng Anh; test roundtrip 5/5.
- `cng-wqrd` (P2, bug, OPEN) - MST cold-open: khi cache trong, bo loc lich su gan MST khong hoat dong vi useMSTAssignmentHistoryWorkspace khoi tao tu cache va chi refresh 1 lan — khong co refreshHistory hoac cache subscription sau khi bootstrap refreshSharedKeys hoan tat. Phat hien khi viet lai test e2e.admin-flows trong Phase 3 slice A2 ngay 28/11/2026.
- `cng-k5xz` (P3, chore, CLOSED 2026-12-09 - component da xoa trong E4, no token bien mat cung file) - StaffDetailCard/TeamDetailCard (live trong modal chi tiet) con no token: text-gray-900/bg-gray-50 hardcode xen ke ds-* tokens; visual dark chinh van doc duoc nhung cac nhanh chua kiem chung (print, secondary states) co rui ro. KHONG phai dead code — khong gop vao cng-mtl8.
- `cng-cd7p` (P3, chore, CLOSED 2026-12-11 - da sua — prompt() trong useAppDialog thay window.prompt) - ui-refresh 2.9 follow-up: rename/save-as-new template dung window.prompt — can thay bang dialog design-system. 3 test hydration regression giu lai tu commit 7b77b35 da xong cung cng-flxh (dung la trung pham vi: ca 3 cung goc refreshSharedKeys xoa cache); cng-7ft6.7 CLOSED 2026-12-02.
- `cng-nef1` (P2, bug, OPEN) - `normalizeDeclarationReviewTargets` (`postgresDeclarationsStore.ts:716-744`) bo qua moi key co nhanh rong (`!nhanh → continue`), nghia la to khai `branch_code = ''` (374/375 dong trong db test) khong the danh dau da ra soat qua API `/api/v4/declarations/imports/alerts/review` — man hinh danh sach dung dung endpoint nay. Phat hien trong checkpoint C2 ngay 13/5/2026; can test regression voi key nhanh rong truoc khi sua. Danh gia tac dong 13/5/2026: co `reviewed` gan 4 vai tro (nhan trang thai, khoa `reviewLocked` khi import lai, +5 diem uu tien trong doi chieu trung, `skippedReviewed` trong re-apply) — doi chieu tu dong DUNG co nay chu khong thay the, nhung van chay tot khi khong co co. Lan quyet dinh lam nhom D truoc, bug de tam. **Moc xu ly cham nhat: truoc task D5** (hop thoai re-apply tren man hinh moi) vi luat "ton trong to da duyet" cua re-apply can co reviewed hoat dong that. Cau hoi nghiep vu mo cho Lan: thuc te nhan vien co dung nut "Danh dau da ra soat" hang ngay khong — neu khong bao gio dung, co the can nhac an nut thay vi sua.
- `cng-oeqt` (P2, bug, OPEN) - nghi bug `resolveIsExport` fallback trong `declarationsImportService.ts`: so TK sau chuan hoa con 11 chu so nhung regex fallback doi 12 (`/^30\d{10}$/`, `/^10\d{10}$/`) nen fallback khong bao gio khop; wizard that luon gui `loai_hinh` nen chua gay loi thuc te, day la duong du phong chet. Phat hien trong checkpoint B4.

Reconciliation note 2026-05-13 (C1+C2 XONG): nhom C xong 2/2 — C1 re-apply preview/apply server-v4 (`7199a44`), C2 checkpoint PostgreSQL that (a 9/9, b 7/7, c 13/13, cleanup 2/2, counts khoi phuc chinh xac); mo bead `cng-nef1` tu phat hien checkpoint. Active slice tiep theo: nhom D (interface) bat dau tu task D1 — model/API client/save function cho man hinh giai doan MST moi. Ledger cu the o `.kiro/specs/mst-assignment-periods/progress.md` muc C1/C2.

Reconciliation note 2026-11-28 (task 2.9 XONG): ca 2.9a (commit f419a78) va 2.9b da xong, nghiem thu trinh duyet 26/26 va 18/18; them bead cng-khhb va bo sung cng-dezs vao danh sach (da co bead tu truoc nhung chua ghi o day). Active slice tiep theo: checkpoint 2.10. Ledger cu the o `.kiro/specs/ui-refresh-2026/progress.md` muc 2.9a/2.9b.

Reconciliation note 2026-11-28 (slice 2.9a): view Bao cao "Diem cong tru" da xong; `cng-7ft6.6` cap nhat theo task 2.9 hoan tat o note tren. Ledger cu the o `.kiro/specs/ui-refresh-2026/progress.md` muc 2.9a.

Reconciliation note 2026-11-28: dong `cng-7ft6.10` (task 2.7 Theo to doi xong, acceptance 15/15); them 2 bead tren tu nghiem thu. Active slice tiep theo: task 2.8 Theo nhan vien.

Reconciliation note 2026-11-27: them 3 bead tren sau luot `pnpm test:safe` cuoi task ui-refresh 1.3; 2 test stale theo thay doi dung spec (`commandCenter` ten moi, `kpiCalculator.errorBoundary` nhan hieu GL) da duoc cap nhat va xanh lai trong cung phien.
- [ ] Quyết định: bộ quy tắc KPI có nên public cho khách (viewer) không — hiện khách xem KPI tính theo rule mặc định built-in thay vì rule thật server (phát hiện khi làm C5 trang tờ khai).

- [x] Playwright: viết lại test theo màn hình mới (cng-boef) — XONG 2026-12-16: Lan duyệt 3 ảnh mẫu (Tờ khai, Tổ đội, Báo cáo KPI). 27 pass, 2 runtime skip khi không có API thật.
- [x] admin-area G2: dọn khóa i18n chết `ai.*`, `backup.*`, `audit.*`… còn trong `src/lib/i18n.js` (cng-gtdy.24) — XONG 2026-12-16: xóa 302 khóa không còn chỗ gọi, giữ 103 khóa đang hiện.
- [x] admin-area: lớp `text-ds-destructive-text` dùng ở nhiều trang cũ (declarations…) không có token trong theme nên chữ báo lỗi không ra màu (cng-gtdy.18) — XONG 2026-12-17 qua cng-844i: thêm 3 token `--ds-destructive-text/-surface/-border` cho ca theme sang va toi, tuong phan WCAG >= 4.5:1 co test pin; phat hien them ~14 lop ds-* don gian cung loai loi — bead moi cng-8shb.
- [x] admin-area: viết sparse permissions_override khi lưu tài khoản (cng-kxqh) — XONG 2026-12-17: chi ghi cac khoa khac mau vai tro (tai khoan dung nguyen mau ghi `{}`); ap dung cho lan ghi moi, du lieu cu van doc duoc binh thuong.
- [ ] admin-area: spec hanh vi Playwright cho man status/log/access/backup (cng-bpq8, P3) — 2026-12-17 tach tu cng-qiy9 muc (3): visual regression da pin hinh 5 man admin nen uu tien thap; viet spec hanh vi (loc, phan trang, trong rong/loi) khi can. Luu y tu bead goc: mock hien tai chua chan login cua tai khoan xoa mem — neu spec can flow do phai nang mock truoc (chi tiet trong comment cng-bpq8).
- [x] demoMode.js còn mock các endpoint đã xóa trong D6 (cng-onyk) — DONG 2026-12-17: mock chet da xoa truoc do; cau hoi con lai co mock /api/v4/admin/* cho demo khong — LAN QUYET 2026-12-17: KHONG CAN che do demo nay.
- [x] healthcheck-core.mjs còn block backup-health chết unreachable + tham chiếu lệnh backup:run đã xóa (cng-p9sw) — XONG 2026-12-17 theo huong XOA: block chet, hang BACKUP_REMEDIATION_COMMAND/IGNORED_BACKUP_ISSUE_CODES va 5 test pin khoi chet da go; neu can giam sat sao luu PostgreSQL trong healthcheck thi mo bead tinh nang moi.
- [x] Khoang 14 lớp màu `ds-*` đơn giản (`bg-ds-surface`, `text-ds-muted`, `border-ds-border`…) không có token trong `@theme` nên sinh ra không CSS nào, cùng loại lỗi destructive (cng-8shb) — XONG 2026-12-17 (Antigravity + nghiem thu doc lap): doi ten 34 cho dung trong 19 file ve ten kep chuan co token that, them --shadow-ds-soft/strong vao @theme inline, test pin tests/appCss.simpleDsClasses.test.js; grep toan src/ 0 cho sai. Ghi nhan: shadow-ds-accent o DeclNumbersStrip khong phai loi (colored shadow hop le Tailwind 4).

- [x] Trang báo cáo cuộn ngang ở màn hình 390px (cng-babv) — CLOSED 2026-12-11 da sua cung cng-2nc6 — subhead khung trang (mô tả + nút Xét duyệt/Lịch sử xuất) rộng 506px; có sẵn từ trước D1, tab Tổng quan cũng bị.
