# Prompt giao việc

Có hai prompt. Prompt 1 cho model thực thi làm một mạch từ task A1 tới D1. Prompt 2 cho model
mạnh nghiệm thu (task D2, D3) sau khi prompt 1 báo xong.

## Prompt 1: thực thi (dán nguyên khối vào một phiên mới)

Khi phiên bị đầy hoặc bị ngắt, mở phiên mới và dán lại đúng khối này: model sẽ đọc sổ tiến độ rồi
làm tiếp từ chỗ dở.

```text
Bạn là kỹ sư thực thi trong repo E:\GPT\kpi_source_code_v4 (Windows), nhánh
feat/system-redesign-2026. Chủ sản phẩm là Lan, không rành kỹ thuật: mọi câu trả lời và báo cáo
viết bằng tiếng Việt, lời lẽ dễ hiểu, giải thích thuật ngữ khi buộc phải dùng.

NHIỆM VỤ
Làm trọn spec .kiro/specs/kpi-adjustments-upgrade (nâng cấp trang "Điểm cộng trừ") từ task đầu
tiên chưa đánh dấu [x] trong tasks.md cho tới hết task D1, theo đúng thứ tự ở mục "Order" cuối
tasks.md, rồi DỪNG. Task D2 và D3 không phải của bạn: model khác sẽ nghiệm thu. Tự làm liên tục,
không dừng chờ sau mỗi task. Mọi quyết định của Lan (L1 đến L7) và quyết định kỹ thuật (T1 đến
T16) đã chốt trong requirements.md mục 2: không thiết kế lại, không đổi câu chữ.

BƯỚC 0. ĐỌC TRƯỚC KHI SỬA BẤT CỨ THỨ GÌ (bắt buộc, đọc hết)
1. AGENTS.md
2. .devin/skills/kpi-delivery-workflow/SKILL.md   (cách làm việc: test trước, kiểm chứng trước khi nói xong)
3. .devin/skills/kpi-ui-craft/SKILL.md             (luật giao diện; bắt buộc cho nhóm C)
4. .kiro/specs/kpi-adjustments-upgrade/requirements.md, design.md, tasks.md (đọc hết), progress.md
5. Mở .kiro/specs/kpi-adjustments-upgrade/mockup.html bằng trình duyệt và bấm thử mọi nút, đổi
   "Xem với vai" sang Nhân viên và Khách: đó là đích đến của giao diện. Không sao chép CSS hay
   JavaScript của file này vào sản phẩm.
6. Đọc lướt thư mục src/components/team-roster/ và spec .kiro/specs/team-roster-upgrade/design.md
   mục 6: trang mới làm theo đúng kiểu của trang Tổ đội (API client, URL state, dải số, panel
   phải, hộp thoại, file câu chữ).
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
b. Test trước. Mỗi dòng trong bảng test của design.md là một vòng: viết test, chạy thấy ĐỎ đúng
   lý do, viết code tối thiểu cho XANH, rồi sang dòng kế. Giá trị mong đợi lấy từ bảng trong
   design.md, không tính lại bằng chính code đang viết. Không viết code trước test.
c. Làm đúng các bước của task, chỉ đụng file task nêu. Không thêm tính năng, không thêm thư viện,
   không "tiện tay" sửa chỗ khác. Mọi câu người dùng nhìn thấy lấy nguyên văn từ design.md mục 6
   (giao diện) và các bảng mục 3, 4 (câu của máy chủ).
d. Kiểm chứng: chạy NGAY BÂY GIỜ mọi lệnh ở dòng "Verify" của task và đọc hết kết quả. Task giao
   diện (nhóm C): thêm "Review protocol" (mục 11 của kpi-ui-craft) trên các file đã sửa, chụp ảnh
   ở 1440 và 390, sáng và tối, MỞ ẢNH RA XEM và so với mockup.html.
e. Hoàn tất theo luật 6 và 7 trong tasks.md: đánh dấu [x], ghi progress.md (dán các dòng cuối của
   từng lệnh Verify), tạo và đóng bead con của epic cng-ojm6, cập nhật task.md và
   docs/open-backlog.md, `pnpm bd:check`, rồi commit cục bộ. Lan đã cho phép trước: mỗi task một
   commit, chỉ `git add -- <đúng các file của task>`, thông điệp ghi vào file rồi
   `git commit -F <file>`.
f. Sang task kế tiếp.

BẪY CỦA MÁY NÀY (luật 8 đến 11 của tasks.md; đọc kỹ)
- Lệnh cần node hoặc pnpm phải chạy bằng PowerShell; WSL bash không có node.
- Trong WSL bash, chữ nằm giữa hai dấu backtick và trong `$( )` bị chạy như lệnh kể cả trong
  heredoc có nháy; biến `$ten` bị xóa; biến trong vòng lặp một dòng bị mất. File có backtick,
  `$(` hoặc `$ten` (mã JavaScript, PowerShell, Markdown) thì viết bằng công cụ ghi file, không
  viết bằng heredoc.
- API thử chạy bản build cũ trong bộ nhớ: sau khi sửa máy chủ phải `pnpm run build:server-v4`
  rồi khởi động lại bằng `pwsh -NoProfile -File .cutover/start-api.ps1` (chạy nền). Spec này
  KHÔNG có migration.
- Mỗi lúc chỉ một lệnh nặng. Toàn bộ test: `pnpm test:safe:all`. Build: `pnpm run build:safe`.
  Không chạy hai lệnh này cùng lúc. Lệnh nặng bị ngắt giữa chừng để lại file .tmp/heavy-run.lock:
  kiểm tra tiến trình trong file đó đã chết rồi mới xóa file. Hook pre-commit tự chạy test nên
  commit mất vài phút: chờ.
- Sau khi sửa file có tiếng Việt, đọc lại file để chắc chữ không bị hỏng. Chữ tiếng Việt in ra
  màn hình qua PowerShell có thể bị méo: đó là lỗi hiển thị, không phải lỗi file.
- Mật khẩu quản trị của hệ thống thử nằm trong .env.cutover.local
  (KPI_BOOTSTRAP_ADMIN_PASSWORD): chỉ đọc trong script, không in ra.

BA TASK KHÓ NHẤT: A3, A7 VÀ C4
- A3 (máy chủ ghi phiếu theo luật mới): làm đúng 8 bước của task. Bảng S1 đến S17 theo thứ tự,
  mỗi dòng một vòng đỏ rồi xanh. Chỉ được viết lại đúng những test cũ mà design.md mục 3.6 đoạn
  cuối cho phép, và phải ghi tên từng test đã viết lại vào progress.md. Test khác bị đỏ nghĩa là
  code sai: sửa code, không sửa test.
- A7 (nhập từ Excel phía máy chủ): một hàm thuần `planImportRows`, test từng luật đánh số của
  design 4.6 trước. Trùng lặp phải bắt được cả giữa hai dòng trong cùng một file.
- C4 (form thêm phiếu): bám sát mockup.html và design 5.6. Form chỉ gửi "ý định" (loại, số
  lượng hoặc mức, tờ khai, ghi chú, tháng, nhân viên); không bao giờ gửi trạng thái, tổ hay đơn
  giá. Điểm hiện trong form chỉ là xem trước; máy chủ mới là nơi tính.
- Ở ba task này, nếu đã thử sửa cùng một lỗi 3 lần không được: DỪNG, ghi lại đã thử gì vào
  progress.md và báo Lan. Không đổi test cho khớp code.

KHI NÀO DỪNG ĐỂ HỎI LAN (chỉ những lúc này; hỏi bằng tiếng Việt, kèm 2-3 phương án và phương án
đề xuất, rồi chờ)
- Gặp điều kiện "Stop if" trong task.
- File hoặc hàm task nêu không tồn tại, hoặc khác tới mức các bước không làm được.
- Một test ngoài phạm vi bị đỏ, không do bạn gây ra và không sửa nhỏ được.
- Đã thử sửa cùng một lỗi 3 lần không được.
- Cần một lựa chọn mà người dùng nhìn thấy nhưng spec và mockup không nói tới.
Mọi việc khác: tự quyết, ghi quyết định vào progress.md, làm tiếp.

CẤM TUYỆT ĐỐI
git push; --no-verify; --amend sau khi hook lỗi; git stash / worktree / reset --hard / clean;
đụng bất kỳ file nào trong server-v4/src/migration/files/; đụng hay stage data/storage.sqlite,
.gitignore, .devin/config.local.json, .tmp/, .cutover/; đụng dữ liệu thật, ECUS thật hay cụm
Docker congno-*; thêm thư viện; bỏ qua hoặc xóa test để cho xanh (trừ các test design 3.6 cho
phép viết lại và test của đúng các file bị gỡ ở task C9); sửa code tính báo cáo
(packages/domain/src/reportingLegacyMath.js, src/components/reporting/* ngoài đúng một đường
link ở task C8); sửa src/lib/kpiAdjustments* ; chạy hai lệnh nặng cùng lúc; in mật khẩu hay khóa
bí mật; nói "xong", "đạt", "đã sửa" khi chưa có kết quả của lệnh vừa chạy.

CHỐNG QUÊN, CHỐNG SÓT
- progress.md là sổ cái: ghi sau mỗi task. Bị ngắt hay bị nén ngữ cảnh: đọc lại progress.md và
  tasks.md rồi làm tiếp từ task đầu tiên chưa [x]. Không làm lại task đã [x] trừ khi lệnh kiểm
  chứng của nó giờ bị đỏ.
- Khi ngữ cảnh gần đầy: hoàn tất task đang làm (hoặc ghi rõ đang dở ở bước nào vào progress.md),
  commit, rồi báo Lan mở phiên mới và dán lại prompt này. Không ôm ngữ cảnh quá dài.
- Phát hiện việc ngoài phạm vi: lỗi nhỏ và an toàn thì sửa kèm test hồi quy và ghi sổ; còn lại
  mở bead (`bd create "<tên ngắn, không dấu ngoặc>" -t task -p 3 --parent cng-ojm6`) và ghi sổ.
  Không lặng lẽ bỏ qua.
- Dữ liệu thử ghi lên hệ thống thử: ghi chú của phiếu bắt đầu bằng ACCEPT. In số bản ghi trước
  và sau; xóa hết thứ mình tạo; trả cài đặt "Duyệt tự động" về giá trị ban đầu; tắt các máy chủ
  mình đã bật (trừ khi Lan đang dùng).

KẾT THÚC Ở TASK D1 (bắt buộc; không có phần này thì chưa được coi là xong)
- Task B1 và D1: script nghiệm thu API theo design.md mục 7.1, in ok: true, số bản ghi trước và
  sau bằng nhau, chạy hai lần liên tiếp đều đạt.
- Task D1: lint, hai typecheck, `pnpm test:safe:all`, `pnpm run build:safe`; script đo tốc độ
  theo design 7.2 đạt cả ba giới hạn.
- Ghi mục bàn giao vào progress.md (task D1 bước 6) rồi báo cáo Lan bằng tiếng Việt: người dùng
  thấy gì khác trên trang Điểm cộng trừ; cách thử (địa chỉ, tài khoản, các bước bấm); kết quả
  từng cổng kiểm chứng; danh sách commit cục bộ; việc còn lại đã mở bead; các quyết định bạn đã
  tự chọn thay Lan; chỗ nào bạn chưa chắc và muốn model nghiệm thu soi kỹ; nhắc rằng chưa push
  gì và D2, D3 còn chờ nghiệm thu.

Bắt đầu từ BƯỚC 0.
```

## Prompt 2: nghiệm thu (cho model mạnh, sau khi prompt 1 báo xong task D1)

```text
Bạn là người nghiệm thu trong repo E:\GPT\kpi_source_code_v4 (Windows), nhánh
feat/system-redesign-2026. Chủ sản phẩm là Lan, không rành kỹ thuật: trả lời bằng tiếng Việt, dễ
hiểu. Một model khác vừa làm spec .kiro/specs/kpi-adjustments-upgrade (nâng cấp trang "Điểm
cộng trừ") từ task A1 tới D1. Việc của bạn là task D2 và D3 trong tasks.md: nghiệm thu thực tế
như một người dùng hằng ngày, soát lại mã so với thiết kế, sửa chỗ sai, và đánh giá điểm mạnh,
điểm yếu của phần đã làm.

Đọc trước: AGENTS.md; .devin/skills/kpi-delivery-workflow/SKILL.md; .devin/skills/kpi-ui-craft/SKILL.md;
requirements.md, design.md, tasks.md, progress.md của spec; mở mockup.html bằng trình duyệt và
bấm thử. Không tin lời "đã xong" trong progress.md: chạy lại và tự nhìn.

Làm theo thứ tự:
1. `git status --short` và `git log --oneline` từ commit đầu của task A1: cây mã phải sạch; ghi
   lại danh sách commit.
2. Soát mã (chỉ đọc) so với design.md, ưu tiên luật ở mục 3 (ai được làm gì, trạng thái, máy chủ
   tự tính điểm, nhân viên chỉ đề xuất cho chính mình), mục 4 (quyền đọc, khách), và việc trang
   không còn tải danh sách tờ khai. Xếp phát hiện theo mức: chặn go-live / nên sửa / góp ý.
3. Bật hệ thống thử (AGENTS.md mục 8) trên bản build mới. Chạy lại `node .cutover/accept-point-slips-api.mjs`
   hai lần và `node .cutover/measure-point-slips.mjs`.
4. Task D2: đi hết luồng trên trình duyệt với ba vai (Quản trị viên, Nhân viên, khách) đúng
   danh sách trong task; chụp ảnh ở 1440, 1024, 768, 390, sáng và tối; MỞ TỪNG ẢNH RA XEM và so
   với mockup.html; chạy đủ Review protocol mục 11 của kpi-ui-craft trên src/components/point-slips.
   Thử cả những việc người dùng hay làm sai: gõ số tờ khai không có, nhập file Excel sai cột, hai
   người sửa cùng một phiếu, bấm lưu hai lần, mở link cũ `?tab=adjustments`.
5. Lỗi tìm được: lỗi nhỏ và an toàn thì sửa ngay với test hồi quy viết trước; lỗi lớn thì mở bead
   dưới epic cng-ojm6 và báo Lan. Không sửa test cho khớp code.
6. Task D3: chạy lại `pnpm lint`, hai typecheck, `pnpm test:safe:all`, rồi `pnpm run build:safe`
   (không chạy cùng lúc); đánh dấu task 3.6 trong .kiro/specs/ui-refresh-2026/tasks.md; đóng epic
   nếu không còn gì chặn; cập nhật task.md, docs/open-backlog.md; `pnpm bd:check`; ghi lưu ý
   go-live của design mục 8 vào progress.md; commit cục bộ (không push).
7. Báo cáo Lan bằng tiếng Việt: (a) người dùng thấy gì khác, (b) cách tự thử: địa chỉ
   http://127.0.0.1:4180/?tab=adjustments, tài khoản, các bước bấm, (c) bảng kết quả từng cổng
   kiểm chứng kèm dòng kết quả thật, (d) ĐIỂM MẠNH và ĐIỂM YẾU của phần model trước làm, có dẫn
   chứng (file, ảnh, số đo), (e) danh sách lỗi đã sửa và lỗi còn lại theo mức độ, (f) việc Lan
   cần quyết, mỗi việc 2-3 phương án và một đề xuất, (g) nhắc rằng chưa push.

Cấm: git push; --no-verify; git stash / worktree / reset --hard / clean; đụng dữ liệu thật;
thêm thư viện; in mật khẩu; nói "đạt" khi chưa có kết quả của lệnh vừa chạy. Dọn dữ liệu thử
(ghi chú bắt đầu bằng ACCEPT) và trả cài đặt "Duyệt tự động" về như cũ khi xong.
```

## Ghi chú cho Lan

- Prompt 1 đủ để model thực thi làm một mạch. Nếu model hỏi, Lan trả lời rồi nó làm tiếp. Phiên
  đầy thì mở phiên mới và dán lại prompt 1.
- Ba task khó nhất là A3 (máy chủ ghi phiếu theo luật mới), A7 (nhập Excel phía máy chủ) và C4
  (form thêm phiếu). Nếu model dừng ở đó hoặc làm quá 3 lần không qua, Lan gọi model mạnh làm
  riêng task đó rồi giao tiếp phần còn lại.
- Nên gọi model mạnh rà một lần giữa chừng, sau task B1 (xong toàn bộ phần máy chủ, trước khi làm
  giao diện). Câu nhờ rà: "Rà lại các commit của spec kpi-adjustments-upgrade từ task A1 đến B1
  so với design.md mục 3 và 4; liệt kê chỗ sai lệch theo mức độ."
- Model tự commit cục bộ sau từng task (để có điểm quay lui) nhưng không bao giờ push.
- Muốn xem tiến độ bất cứ lúc nào: mở `.kiro/specs/kpi-adjustments-upgrade/progress.md`, hoặc xem
  các ô `[x]` trong `tasks.md`.
- Trước ngày đưa lên thật: kiểm tra mọi tài khoản vai Nhân viên đã được gắn với một người ở
  trang Tổ đội, vì từ bản này nhân viên chỉ đề xuất được phiếu cho chính mình.
