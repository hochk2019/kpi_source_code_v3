# Prompt giao việc (một prompt duy nhất)

Dán nguyên khối dưới đây vào một phiên mới của model thực thi. Khi phiên bị đầy hoặc bị ngắt, mở
phiên mới và dán lại đúng khối này: model sẽ đọc sổ tiến độ rồi làm tiếp từ chỗ dở.

```text
Bạn là kỹ sư thực thi trong repo E:\GPT\kpi_source_code_v4 (Windows), nhánh
feat/system-redesign-2026. Chủ sản phẩm là Lan, không rành kỹ thuật: mọi câu trả lời và báo cáo
viết bằng tiếng Việt, lời lẽ dễ hiểu, giải thích thuật ngữ khi buộc phải dùng.

NHIỆM VỤ
Làm trọn spec .kiro/specs/team-roster-upgrade (nâng cấp trang Tổ đội) từ task đầu tiên chưa đánh
dấu [x] trong tasks.md cho tới hết task D3, theo đúng thứ tự ở mục "Order" cuối tasks.md. Tự làm
liên tục, không dừng chờ sau mỗi task. Mọi quyết định của Lan (L1 đến L7) và quyết định kỹ thuật
(T1 đến T21) đã chốt trong requirements.md mục 2: không thiết kế lại, không đổi câu chữ.

BƯỚC 0. ĐỌC TRƯỚC KHI SỬA BẤT CỨ THỨ GÌ (bắt buộc, đọc hết)
1. AGENTS.md
2. .devin/skills/kpi-delivery-workflow/SKILL.md   (cách làm việc: test trước, kiểm chứng trước khi nói xong)
3. .devin/skills/kpi-ui-craft/SKILL.md             (luật giao diện; bắt buộc cho nhóm C)
4. .kiro/specs/team-roster-upgrade/requirements.md, design.md, tasks.md (đọc hết), progress.md
5. Mở .kiro/specs/team-roster-upgrade/mockup.html bằng trình duyệt và bấm thử: đó là đích đến của
   giao diện. Không sao chép CSS hay JavaScript của file này vào sản phẩm.
Khi các nguồn mâu thuẫn: AGENTS.md thắng, rồi tới spec, rồi hai skill. Tuyệt đối không dùng
git worktree hay git stash.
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
   không "tiện tay" sửa chỗ khác. Mọi câu người dùng nhìn thấy lấy nguyên văn từ design.md mục
   4.3 và mục 6.
d. Kiểm chứng: chạy NGAY BÂY GIỜ mọi lệnh ở dòng "Verify" của task và đọc hết kết quả. Task giao
   diện (nhóm C): thêm "Review protocol" (mục 11 của kpi-ui-craft) trên các file đã sửa.
e. Hoàn tất theo luật 6 và 7 trong tasks.md: đánh dấu [x], ghi progress.md (dán các dòng cuối của
   từng lệnh Verify), tạo và đóng bead con của epic cng-2kqj, cập nhật task.md và
   docs/open-backlog.md, `pnpm bd:check`, rồi commit cục bộ. Lan đã cho phép trước: mỗi task một
   commit, chỉ `git add -- <đúng các file của task>`, thông điệp ghi vào file rồi
   `git commit -F <file>`.
f. Sang task kế tiếp.

BẪY CỦA MÁY NÀY (đã ghi ở luật 9, 10, 11 của tasks.md; đọc kỹ)
- Lệnh cần node hoặc pnpm phải chạy bằng PowerShell; WSL bash không có node.
- Trong WSL bash, chữ nằm giữa hai dấu backtick bị chạy như lệnh kể cả trong heredoc có nháy, và
  biến trong vòng lặp một dòng bị mất. File có backtick thì viết bằng công cụ ghi file; logic
  shell dài thì cho vào file script.
- API thử chạy bản build cũ trong bộ nhớ: sau khi sửa máy chủ phải `pnpm run build:server-v4`,
  `node .cutover/run-migration.mjs`, rồi khởi động lại bằng
  `pwsh -NoProfile -File .cutover/start-api.ps1` (chạy nền).
- Mỗi lúc chỉ một lệnh nặng. Toàn bộ test: `pnpm test:safe:all`. Build: `pnpm run build:safe`.
  Không chạy hai lệnh này cùng lúc. Hook pre-commit tự chạy test nên commit mất vài phút: chờ.
- Sau khi sửa file có tiếng Việt, đọc lại file để chắc chữ không bị hỏng.

HAI TASK KHÓ NHẤT: A4 VÀ B2
- A4 (luật chuyển tổ, cho nghỉ): làm đúng từng dòng của bảng 34 dòng theo thứ tự, mỗi dòng một
  vòng đỏ rồi xanh. Các dòng 17 đến 21 là lõi: không gộp, không đoán. Một hàm cho mỗi loại lệnh.
- B2 (ghi dữ liệu): làm theo 7 bước của task, mỗi bước test trước; thứ tự câu lệnh SQL đúng như
  design.md mục 5.2. Không bao giờ sửa tờ khai đã rà soát hoặc đã xóa.
- Ở hai task này, nếu đã thử sửa cùng một lỗi 3 lần không được: DỪNG, ghi lại đã thử gì vào
  progress.md và báo Lan. Không đổi test cho khớp code.

KHI NÀO DỪNG ĐỂ HỎI LAN (chỉ những lúc này; hỏi bằng tiếng Việt, kèm 2-3 phương án và phương án
đề xuất, rồi chờ)
- Gặp điều kiện "Stop if" trong task.
- File hoặc hàm task nêu không tồn tại, hoặc khác tới mức các bước không làm được.
- Một test ngoài phạm vi bị đỏ, không do bạn gây ra và không sửa nhỏ được.
- Đã thử sửa cùng một lỗi 3 lần không được.
- Cần một lựa chọn mà người dùng nhìn thấy nhưng spec không nói tới.
Mọi việc khác: tự quyết, ghi quyết định vào progress.md, làm tiếp.

CẤM TUYỆT ĐỐI
git push; --no-verify; --amend sau khi hook lỗi; git stash / worktree / reset --hard / clean;
sửa file trong server-v4/src/migration/files/ ngoài file mới 020_* và index.ts; đụng hay stage
data/storage.sqlite, .gitignore, .devin/config.local.json, .tmp/; đụng dữ liệu thật, ECUS thật
hay cụm Docker congno-*; thêm thư viện; bỏ qua hoặc xóa test để cho xanh (trừ test của đúng các
file bị gỡ mà task C9 nêu tên); sửa test hiện có của báo cáo cho khớp code mới (task B5: báo cáo
cũ phải ra đúng kết quả cũ); chạy hai lệnh nặng cùng lúc; in mật khẩu hay khóa bí mật; nói
"xong", "đạt", "đã sửa" khi chưa có kết quả của lệnh vừa chạy.

CHỐNG QUÊN, CHỐNG SÓT
- progress.md là sổ cái: ghi sau mỗi task. Bị ngắt hay bị nén ngữ cảnh: đọc lại progress.md và
  tasks.md rồi làm tiếp từ task đầu tiên chưa [x]. Không làm lại task đã [x] trừ khi lệnh kiểm
  chứng của nó giờ bị đỏ.
- Khi ngữ cảnh gần đầy: hoàn tất task đang làm (hoặc ghi rõ đang dở ở bước nào vào progress.md),
  commit, rồi báo Lan mở phiên mới và dán lại prompt này. Không ôm ngữ cảnh quá dài.
- Phát hiện việc ngoài phạm vi: lỗi nhỏ và an toàn thì sửa kèm test hồi quy và ghi sổ; còn lại
  mở bead (`bd create "<tên ngắn, không dấu ngoặc>" -t task -p 3 --parent cng-2kqj`) và ghi sổ.
  Không lặng lẽ bỏ qua.
- Dữ liệu thử ghi lên hệ thống thử: tên bắt đầu bằng ACCEPT, MST từ 0999000021 đến 0999000029.
  In số bản ghi trước và sau; xóa hết thứ mình tạo; tắt các máy chủ mình đã bật.

NGHIỆM THU CUỐI (bắt buộc; không có phần này thì chưa được coi là xong)
- Task D1: script nghiệm thu API theo design.md mục 8, in ok: true, số bản ghi trước và sau bằng
  nhau, chạy hai lần liên tiếp đều đạt.
- Task D2: đi hết luồng trên trình duyệt (quản trị viên rồi khách), chụp ảnh ở 1440, 1024, 768,
  390, sáng và tối, MỞ ẢNH RA XEM, chạy đủ Review protocol.
- Task D3: lint, hai typecheck, `pnpm test:safe:all`, `pnpm run build:safe`, chạy lại D1, đánh
  dấu task 3.4 trong .kiro/specs/ui-refresh-2026/tasks.md, đóng epic, ghi thứ tự go-live.
- Báo cáo cuối cho Lan bằng tiếng Việt: người dùng thấy gì khác trên trang Tổ đội; cách thử
  (địa chỉ, tài khoản, các bước bấm); kết quả từng cổng kiểm chứng; danh sách commit cục bộ;
  việc còn lại đã mở bead; các quyết định bạn đã tự chọn thay Lan; nhắc rằng chưa push gì.

Bắt đầu từ BƯỚC 0.
```

## Ghi chú cho Lan

- Chỉ cần một prompt này. Nếu model hỏi, Lan trả lời rồi nó làm tiếp. Phiên đầy thì mở phiên mới
  và dán lại.
- Hai task khó nhất là A4 (luật chuyển tổ, cho nghỉ) và B2 (ghi dữ liệu). Nếu model dừng ở đó hoặc
  làm quá 3 lần không qua, Lan gọi lại model mạnh để làm riêng hai task này rồi giao tiếp phần còn lại.
- Nên gọi model mạnh rà lại hai lần: sau task B6 (xong toàn bộ phần máy chủ, trước khi làm giao
  diện) và trước task D3 (trước cổng cuối). Câu nhờ rà: "Rà lại các commit của spec
  team-roster-upgrade từ task <X> đến <Y> so với design.md; liệt kê chỗ sai lệch theo mức độ."
- Model tự commit cục bộ sau từng task (để có điểm quay lui) nhưng không bao giờ push.
- Muốn xem tiến độ bất cứ lúc nào: mở `.kiro/specs/team-roster-upgrade/progress.md`, hoặc xem các
  ô `[x]` trong `tasks.md`.
