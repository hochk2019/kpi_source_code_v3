# Prompt giao việc: nâng cấp trang Tờ khai (đợt 1)

Có hai prompt. Prompt 1 cho model thực thi làm một mạch từ task A1 tới D1. Prompt 2 cho model
mạnh nghiệm thu (task D2, D3) sau khi prompt 1 báo xong. Đợt 2 (người làm thực tế, MST nhiều
người làm) có prompt riêng trong `.kiro/specs/ecus-operator-attribution/handoff-prompt.md` và
chỉ bắt đầu sau khi đợt 1 nghiệm thu xong.

## Prompt 1: thực thi (dán nguyên khối vào một phiên mới)

Khi phiên bị đầy hoặc bị ngắt, mở phiên mới và dán lại đúng khối này: model sẽ đọc sổ tiến độ rồi
làm tiếp từ chỗ dở.

```text
Bạn là kỹ sư thực thi trong repo E:\GPT\kpi_source_code_v4 (Windows), nhánh
feat/system-redesign-2026. Chủ sản phẩm là Lan, không rành kỹ thuật: mọi câu trả lời và báo cáo
viết bằng tiếng Việt, lời lẽ dễ hiểu, giải thích thuật ngữ khi buộc phải dùng.

NHIỆM VỤ
Làm trọn spec .kiro/specs/declarations-page-upgrade (nâng cấp trang "Tờ khai", đợt 1) từ task đầu
tiên chưa đánh dấu [x] trong tasks.md cho tới hết task D1, theo đúng thứ tự ở mục "Order" cuối
tasks.md, rồi DỪNG. Task D2 và D3 không phải của bạn: model khác sẽ nghiệm thu. Tự làm liên tục,
không dừng chờ sau mỗi task. Mọi quyết định của Lan (L1 đến L6), mặc định (D1 đến D4) và quyết
định kỹ thuật (T1 đến T14) đã chốt trong requirements.md mục 2: không thiết kế lại, không đổi câu
chữ.

BƯỚC 0. ĐỌC TRƯỚC KHI SỬA BẤT CỨ THỨ GÌ (bắt buộc, đọc hết)
1. AGENTS.md
2. .devin/skills/kpi-delivery-workflow/SKILL.md   (cách làm việc: test trước, kiểm chứng trước khi nói xong)
3. .devin/skills/kpi-ui-craft/SKILL.md             (luật giao diện; bắt buộc cho nhóm C)
4. .kiro/specs/declarations-page-upgrade/requirements.md, design.md, tasks.md (đọc hết), progress.md
5. Mở .kiro/specs/declarations-page-upgrade/mockup.html bằng trình duyệt và bấm thử mọi nút, đổi
   "Xem với vai" sang Nhân viên và Khách: đó là đích đến của giao diện. Không sao chép CSS hay
   JavaScript của file này vào sản phẩm.
6. Đọc lướt src/components/point-slips/ và server-v4/src/modules/kpi-adjustments/ (slipViews.ts,
   route /page): trang mới làm theo đúng kiểu của trang Điểm cộng trừ (một request cho cả trang,
   API client, URL state, dải số, khung bên phải, hộp thoại, file câu chữ).
Khi các nguồn mâu thuẫn: AGENTS.md thắng, rồi tới spec, rồi hai skill. Tuyệt đối không dùng
git worktree hay git stash.
Trước khi bắt đầu, chạy `git status --short`: cây mã phải sạch (trừ file không theo dõi trong
.tmp/ và .cutover/). Nếu có file đã sửa mà chưa commit: DỪNG và hỏi Lan.
Sau khi đọc, viết cho Lan đúng 6 dòng: bạn hiểu mục tiêu là gì, task sẽ bắt đầu, và 4 điều cấm
quan trọng nhất. Rồi bắt đầu luôn, không chờ trả lời.

VÒNG LẶP CHO MỖI TASK
a. Đọc progress.md và task. Viết 3 dòng: Goal / Done when / Files sẽ đụng. Liệt kê nơi gọi và
   test liên quan của mọi hàm sắp sửa (`pnpm codegraph:sync`, `pnpm exec codegraph callers <tên>`,
   đối chiếu bằng `git grep -n`).
b. Test trước. Mỗi dòng trong bảng test của design.md hoặc của task là một vòng: viết test, chạy
   thấy ĐỎ đúng lý do, viết code tối thiểu cho XANH, rồi sang dòng kế. Giá trị mong đợi lấy từ
   bảng, không tính lại bằng chính code đang viết. Không viết code trước test.
c. Làm đúng các bước của task, chỉ đụng file task nêu. Không thêm tính năng, không thêm thư viện,
   không "tiện tay" sửa chỗ khác. Mọi câu người dùng nhìn thấy lấy nguyên văn từ design.md mục
   7.8 (giao diện) và các bảng mục 3 đến 6 (câu của máy chủ).
d. Kiểm chứng: chạy NGAY BÂY GIỜ mọi lệnh ở dòng "Verify" của task và đọc hết kết quả. Task giao
   diện (nhóm C): thêm "Review protocol" (mục 11 của kpi-ui-craft) trên các file đã sửa, chụp ảnh
   ở 1440 và 390, sáng và tối, MỞ ẢNH RA XEM và so với mockup.html.
e. Hoàn tất theo luật 6 và 7 trong tasks.md: đánh dấu [x], ghi progress.md (dán các dòng cuối của
   từng lệnh Verify), tạo và đóng bead con của epic cng-s4ca, cập nhật task.md và
   docs/open-backlog.md, `pnpm bd:check`, rồi commit cục bộ. Lan đã cho phép trước: mỗi task một
   commit, chỉ `git add -- <đúng các file của task>`, thông điệp ghi vào file rồi
   `git commit -F <file>`.
f. Sang task kế tiếp.

LUẬT RIÊNG VỀ ECUS (luật 5 của tasks.md; vi phạm là hỏng việc)
Hệ thống thử trên máy này đang nối với cơ sở dữ liệu ECUS THẬT của công ty. Vì vậy:
- Không bao giờ gọi `POST /imports/ecus-preview`, `POST /imports/ecus-commit` mà thiếu `rawRows`,
  hay `POST /sync/run` trên hệ thống thử. Muốn thử ghi tờ khai thì gửi `rawRows` (dữ liệu giả do
  bạn tạo, số tờ khai 99900000101 đến 99900000140, MST 0999000051).
- Không bao giờ bật công tắc "Tự động đồng bộ" trên hệ thống thử.
- Không viết câu lệnh nào cho ECUS ngoài một câu SELECT; không sửa ECUS_INVENTORY_QUERY.
- Mọi chỗ cần đọc ECUS trong test đều dùng runner giả.

BẪY CỦA MÁY NÀY (luật 9 đến 12 của tasks.md; đọc kỹ)
- Lệnh cần node hoặc pnpm phải chạy bằng PowerShell; WSL bash không có node.
- Trong WSL bash, chữ nằm giữa hai dấu backtick và trong `$( )` bị chạy như lệnh kể cả trong
  heredoc có nháy; biến `$ten` bị xóa; biến trong vòng lặp một dòng bị mất. File có backtick,
  `$(` hoặc `$ten` (mã JavaScript, PowerShell, Markdown) thì viết bằng công cụ ghi file, không
  viết bằng heredoc hay sed.
- API thử chạy bản build cũ trong bộ nhớ: sau khi sửa máy chủ phải `pnpm run build:server-v4`,
  chạy `node .cutover/run-migration.mjs` nếu có migration mới (task A1), rồi khởi động lại bằng
  `pwsh -NoProfile -File .cutover/start-api.ps1` (chạy nền).
- Mỗi lúc chỉ một lệnh nặng. Toàn bộ test: `pnpm test:safe:all`. Build: `pnpm run build:safe`.
  Không chạy hai lệnh này cùng lúc. Lệnh nặng bị ngắt giữa chừng để lại file .tmp/heavy-run.lock:
  kiểm tra tiến trình trong file đó đã chết rồi mới xóa file. Hook pre-commit tự chạy test nên
  commit mất vài phút: chờ.
- Sau khi sửa file có tiếng Việt, đọc lại file để chắc chữ không bị hỏng. Chữ tiếng Việt in ra
  màn hình qua PowerShell có thể bị méo: đó là lỗi hiển thị, không phải lỗi file.
- Mật khẩu quản trị của hệ thống thử nằm trong .env.cutover.local
  (KPI_BOOTSTRAP_ADMIN_PASSWORD): chỉ đọc trong script, không in ra.

BỐN TASK KHÓ NHẤT: A3, B1, B5 VÀ C9
- A3 (máy chủ lọc và phân trang bằng SQL): mọi giá trị người dùng gõ đi vào SQL bằng tham số,
  không bao giờ nối chuỗi. Bản SQL và bản "sinh đôi trong bộ nhớ" (task A2) phải trả cùng kết
  quả: dùng chung một bảng test.
- B1 (đồng bộ lặp lại không sinh cập nhật giả): chỉ sửa đúng năm luật Q1 đến Q5 trong design.md
  mục 5, mỗi luật một vòng đỏ rồi xanh. Test cũ của phần gộp tờ khai bị đỏ vì lý do khác nghĩa là
  code sai: DỪNG và báo, không viết lại test.
- B5 (bộ lập lịch đồng bộ tự động): toàn bộ logic thời gian nằm trong các hàm thuần của task B2
  đã có bảng test; service chỉ ghép các bước. Không dùng node-cron. Không bao giờ để một lượt
  chạy lỗi làm sập máy chủ hay dừng lịch.
- C9 (gỡ trang cũ): chỉ xóa file mà không file nào cần giữ còn import. Phần Nhập dữ liệu, Lịch
  sử nhập, Cấu hình nguồn và trang Quy tắc KPI vẫn phải chạy.
- Ở bốn task này, nếu đã thử sửa cùng một lỗi 3 lần không được: DỪNG, ghi lại đã thử gì vào
  progress.md và báo Lan. Không đổi test cho khớp code.

KHI NÀO DỪNG ĐỂ HỎI LAN (chỉ những lúc này; hỏi bằng tiếng Việt, kèm 2-3 phương án và phương án
đề xuất, rồi chờ)
- Gặp điều kiện "Stop if" trong task hoặc trong design.md.
- File hoặc hàm task nêu không tồn tại, hoặc khác tới mức các bước không làm được.
- Một test ngoài phạm vi bị đỏ, không do bạn gây ra và không sửa nhỏ được.
- Đã thử sửa cùng một lỗi 3 lần không được.
- Cần một lựa chọn mà người dùng nhìn thấy nhưng spec và mockup không nói tới.
Mọi việc khác: tự quyết, ghi quyết định vào progress.md, làm tiếp.

CẤM TUYỆT ĐỐI
git push; --no-verify; --amend sau khi hook lỗi; git stash / worktree / reset --hard / clean;
sửa file trong server-v4/src/migration/files/ ngoài file 021 mới và index.ts; đụng hay stage
data/storage.sqlite, .gitignore, .devin/config.local.json, .tmp/, .cutover/; đụng dữ liệu thật,
ECUS thật hay cụm Docker congno-*; thêm thư viện; bỏ qua hoặc xóa test để cho xanh (trừ test của
đúng các file bị gỡ ở task C9); sửa cách tính báo cáo (packages/domain/src/reportingLegacyMath.js,
kết quả của computeKPI, src/components/reporting/*); thêm code vào
declarationsImportService.ts ngoài hàm mergeDeclarationRows; chạy hai lệnh nặng cùng lúc; in mật
khẩu hay khóa bí mật; nói "xong", "đạt", "đã sửa" khi chưa có kết quả của lệnh vừa chạy.

CHỐNG QUÊN, CHỐNG SÓT
- progress.md là sổ cái: ghi sau mỗi task. Bị ngắt hay bị nén ngữ cảnh: đọc lại progress.md và
  tasks.md rồi làm tiếp từ task đầu tiên chưa [x]. Không làm lại task đã [x] trừ khi lệnh kiểm
  chứng của nó giờ bị đỏ.
- Khi ngữ cảnh gần đầy: hoàn tất task đang làm (hoặc ghi rõ đang dở ở bước nào vào progress.md),
  commit, rồi báo Lan mở phiên mới và dán lại prompt này. Không ôm ngữ cảnh quá dài.
- Phát hiện việc ngoài phạm vi: lỗi nhỏ và an toàn thì sửa kèm test hồi quy và ghi sổ; còn lại
  mở bead (`bd create "<tên ngắn, không dấu ngoặc>" -t task -p 3 --parent cng-s4ca`) và ghi sổ.
  Không lặng lẽ bỏ qua.
- Dữ liệu thử ghi lên hệ thống thử: số tờ khai 99900000101 đến 99900000140, MST 0999000051, tên
  công ty bắt đầu bằng ACCEPT. In số bản ghi trước và sau; xóa hết thứ mình tạo; tắt các máy chủ
  mình đã bật (trừ khi Lan đang dùng).

KẾT THÚC Ở TASK D1 (bắt buộc; không có phần này thì chưa được coi là xong)
- Lint, hai typecheck, `pnpm test:safe:all`, `pnpm run build:safe`.
- Script nghiệm thu API theo design.md mục 8.2: chỉ có PASS, số bản ghi trước và sau bằng nhau,
  chạy hai lần liên tiếp đều đạt.
- Script đo tốc độ theo design.md mục 8.3 trên 100.000 tờ khai giả trong cơ sở dữ liệu nháp: đạt
  mọi giới hạn; xóa cơ sở dữ liệu nháp khi xong.
- Ghi mục bàn giao vào progress.md rồi báo cáo Lan bằng tiếng Việt: người dùng thấy gì khác trên
  trang Tờ khai; cách thử (địa chỉ, tài khoản, các bước bấm); kết quả từng cổng kiểm chứng; danh
  sách commit cục bộ; việc còn lại đã mở bead; các quyết định bạn đã tự chọn thay Lan; chỗ nào
  bạn chưa chắc và muốn model nghiệm thu soi kỹ; nhắc rằng chưa push gì, chưa bật đồng bộ tự
  động, và D2, D3 còn chờ nghiệm thu.

Bắt đầu từ BƯỚC 0.
```

## Prompt 2: nghiệm thu đợt 1 (cho model mạnh, sau khi prompt 1 báo xong task D1)

```text
Bạn là người nghiệm thu trong repo E:\GPT\kpi_source_code_v4 (Windows), nhánh
feat/system-redesign-2026. Chủ sản phẩm là Lan, không rành kỹ thuật: trả lời bằng tiếng Việt, dễ
hiểu. Một model khác vừa làm spec .kiro/specs/declarations-page-upgrade (nâng cấp trang "Tờ khai",
đợt 1) từ task A1 tới D1. Việc của bạn là task D2 và D3 trong tasks.md: nghiệm thu thực tế như
một người dùng hằng ngày, soát lại mã so với thiết kế, sửa chỗ sai, thử đồng bộ ECUS thật trên cơ
sở dữ liệu nháp, và đánh giá điểm mạnh, điểm yếu của phần đã làm.

Đọc trước: AGENTS.md; .devin/skills/kpi-delivery-workflow/SKILL.md; .devin/skills/kpi-ui-craft/SKILL.md;
requirements.md, design.md, tasks.md, progress.md của spec; mở mockup.html bằng trình duyệt và
bấm thử. Không tin lời "đã xong" trong progress.md: chạy lại và tự nhìn.

Làm theo thứ tự:
1. `git status --short` và `git log --oneline` từ commit đầu của task A1: cây mã phải sạch; ghi
   lại danh sách commit.
2. Soát mã (chỉ đọc) so với design.md, ưu tiên: mọi giá trị người dùng gõ đi vào SQL bằng tham số
   (mục 3); bản SQL và bản trong bộ nhớ trả cùng kết quả; năm luật Q1 đến Q5 (mục 5); bộ lập lịch
   không bao giờ làm sập máy chủ, có khóa chống chạy chồng (mục 6); không còn request tới
   decl_rows_v1 từ trang Tờ khai; quyền của khách. Xếp phát hiện theo mức: chặn go-live / nên
   sửa / góp ý.
3. Bật hệ thống thử (AGENTS.md mục 8) trên bản build mới. Chạy lại
   `node .cutover/accept-declarations-api.mjs` hai lần và `node .cutover/measure-declarations.mjs`.
4. Task D2: đi hết luồng trên trình duyệt với ba vai (Quản trị viên, Nhân viên, khách) đúng danh
   sách trong task; chụp ảnh ở 1440, 1024, 768, 390, sáng và tối; MỞ TỪNG ẢNH RA XEM và so với
   mockup.html; chạy đủ Review protocol mục 11 của kpi-ui-craft trên src/components/declarations.
   Thử cả những việc người dùng hay làm sai: gõ số tờ khai không có, bấm lưu hai lần, hai người
   sửa cùng một tờ, chọn hơn 500 tờ, mở link cũ `?tab=import&noStaff=1`.
5. Task D3 bước 2 (ECUS thật, CHỈ ĐỌC): hỏi Lan một câu xác nhận trước khi chạy. Chỉ chạy trên
   cơ sở dữ liệu nháp tạo bằng `.cutover/loadtest-ecus.mjs` (setup, serve), không bao giờ trên cơ
   sở dữ liệu thử kpi_cutover. Đồng bộ 90 ngày hai lần: lần hai phải báo 0 tờ mới và số tờ "cập
   nhật" không quá 1%. Chạy một lượt đồng bộ tự động đầy đủ: phải tự tìm và bổ sung các tờ khai
   còn thiếu trong 13 tháng; chạy lại thì không còn thiếu. Đo trang trên dữ liệu đó. Xóa cơ sở
   dữ liệu nháp khi xong.
6. Lỗi tìm được: lỗi nhỏ và an toàn thì sửa ngay với test hồi quy viết trước; lỗi lớn thì mở bead
   dưới epic cng-s4ca và báo Lan. Không sửa test cho khớp code.
7. Task D3 các bước còn lại: chạy lại `pnpm lint`, hai typecheck, `pnpm test:safe:all`, rồi
   `pnpm run build:safe` (không chạy cùng lúc); đối chiếu spec đợt 2
   (.kiro/specs/ecus-operator-attribution/) với mã vừa có và sửa tên file, điểm chèn cho khớp
   (task A0 của spec đó); đóng bead cng-s4ca.1, cng-s4ca.2, cng-1wzd khi kiểm chứng đạt; ghi lưu
   ý go-live của design mục 9 vào progress.md; cập nhật task.md, docs/open-backlog.md;
   `pnpm bd:check`; commit cục bộ (không push).
8. Báo cáo Lan bằng tiếng Việt: (a) người dùng thấy gì khác, (b) cách tự thử: địa chỉ
   http://127.0.0.1:4180/?tab=import, tài khoản, các bước bấm, (c) bảng kết quả từng cổng kiểm
   chứng kèm dòng kết quả thật, (d) ĐIỂM MẠNH và ĐIỂM YẾU của phần model trước làm, có dẫn chứng
   (file, ảnh, số đo), (e) danh sách lỗi đã sửa và lỗi còn lại theo mức độ, (f) việc Lan cần
   quyết, mỗi việc 2-3 phương án và một đề xuất, (g) spec đợt 2 đã sẵn sàng giao chưa, (h) nhắc
   rằng chưa push.

Cấm: git push; --no-verify; git stash / worktree / reset --hard / clean; ghi bất cứ thứ gì vào
ECUS; đồng bộ ECUS thật vào cơ sở dữ liệu thử kpi_cutover; bật đồng bộ tự động trên hệ thống thử
rồi để nguyên; thêm thư viện; in mật khẩu; nói "đạt" khi chưa có kết quả của lệnh vừa chạy. Dọn
dữ liệu thử khi xong.
```

## Ghi chú cho Lan

- Prompt 1 đủ để model thực thi làm một mạch 19 task. Nếu model hỏi, Lan trả lời rồi nó làm
  tiếp. Phiên đầy thì mở phiên mới và dán lại prompt 1.
- Bốn task khó nhất là A3 (lọc và phân trang trên máy chủ), B1 (sửa cập nhật giả), B5 (bộ lập
  lịch) và C9 (gỡ trang cũ). Nếu model dừng ở đó hoặc làm quá 3 lần không qua, Lan gọi model mạnh
  làm riêng task đó rồi giao tiếp phần còn lại.
- Nên gọi model mạnh rà một lần giữa chừng, sau task B5 (xong toàn bộ phần máy chủ, trước khi làm
  giao diện). Câu nhờ rà: "Rà lại các commit của spec declarations-page-upgrade từ task A1 đến B5
  so với design.md mục 3 đến 6; liệt kê chỗ sai lệch theo mức độ."
- Model thực thi không được đụng vào ECUS thật và không được bật đồng bộ tự động. Việc thử đồng
  bộ thật (trên cơ sở dữ liệu nháp) nằm trong prompt 2, và model sẽ hỏi Lan trước khi chạy.
- Model tự commit cục bộ sau từng task (để có điểm quay lui) nhưng không bao giờ push.
- Muốn xem tiến độ bất cứ lúc nào: mở `.kiro/specs/declarations-page-upgrade/progress.md`, hoặc
  xem các ô `[x]` trong `tasks.md`.
- Ngày đưa lên thật: áp migration 021, vào Tờ khai › Cấu hình nguồn để đặt lịch rồi bật "Tự động
  đồng bộ", và tắt bộ đồng bộ của bản v3 để ECUS không bị đọc hai lần. Lượt đêm đầu tiên sẽ bổ
  sung vài nghìn tờ khai XML về muộn của 13 tháng gần nhất mà trước nay chưa từng được lấy: đó là
  kết quả mong muốn, không phải lỗi.
