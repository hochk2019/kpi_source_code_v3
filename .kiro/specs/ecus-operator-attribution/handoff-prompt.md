# Prompt giao việc: người làm thực tế và MST nhiều người làm (đợt 2)

**Trạng thái 2026-12-07: task A0 đã xong — amendment đã gộp vào ba file spec, đã kiểm chứng view
22/22 và đo hiệu năng PASS trên 100k dòng, file amendment đã xoá. Lan có thể dán thẳng prompt 1
cho model thực thi.** (Prompt 0 giữ lại phòng trường hợp tương lai; không cần dùng nữa.)

Đợt 2 chỉ bắt đầu sau khi đợt 1 (`.kiro/specs/declarations-page-upgrade/`) đã nghiệm thu xong
task D3 — đã xong. Trong task D3 đó, model nghiệm thu đã làm task A0 của spec này: gộp file
`amendment-2026-12-06.md` vào requirements.md, design.md, tasks.md và sửa tên file cho khớp mã
thật. **Nếu file `amendment-2026-12-06.md` vẫn còn trong thư mục này thì A0 chưa làm: chưa được
giao prompt 1.** Khi đó dán prompt 0 cho model mạnh trước.

## Prompt 0: chuẩn bị (cho model mạnh; chỉ cần khi A0 chưa làm)

```text
Bạn làm việc trong repo E:\GPT\kpi_source_code_v4 (Windows), nhánh feat/system-redesign-2026. Chủ
sản phẩm là Lan, không rành kỹ thuật: trả lời bằng tiếng Việt, dễ hiểu.
Việc cần làm: task A0 trong .kiro/specs/ecus-operator-attribution/amendment-2026-12-06.md mục 7.
Đọc trước: AGENTS.md; .devin/skills/kpi-delivery-workflow/SKILL.md; cả bốn file của spec này;
design.md của .kiro/specs/declarations-page-upgrade/ và mã đợt 1 đã có trong
src/components/declarations/ và server-v4/src/modules/declarations/.
Kết quả phải có: requirements.md, design.md, tasks.md của spec này đọc liền mạch, không còn mâu
thuẫn, mọi tên file và điểm chèn khớp mã thật; view declaration_operator_view đã được thử trên
hệ thống thử trong một transaction rồi rollback và khớp từng dòng với hàm operatorState (dán bảng
so sánh vào progress.md); số migration là 022; file amendment đã xóa; commit cục bộ, không push.
Cấm: nối ECUS thật; sửa mã sản phẩm ngoài ba file spec; git stash / worktree / reset --hard.
Báo cáo Lan: đã sửa gì trong spec, chỗ nào phải quyết lại, spec đã sẵn sàng giao chưa.
```

## Prompt 1: thực thi (dán nguyên khối vào một phiên mới)

Khi phiên bị đầy hoặc bị ngắt, mở phiên mới và dán lại đúng khối này.

```text
Bạn là kỹ sư thực thi trong repo E:\GPT\kpi_source_code_v4 (Windows), nhánh
feat/system-redesign-2026. Chủ sản phẩm là Lan, không rành kỹ thuật: mọi câu trả lời và báo cáo
viết bằng tiếng Việt, lời lẽ dễ hiểu, giải thích thuật ngữ khi buộc phải dùng.

NHIỆM VỤ
Làm trọn spec .kiro/specs/ecus-operator-attribution (đợt 2: người làm thực tế từ ECUS, máy
chung, MST nhiều người cùng làm được chia tự động) từ task đầu tiên chưa đánh dấu [x] trong
tasks.md cho tới hết task E1, theo đúng thứ tự ở mục "Order" cuối tasks.md, rồi DỪNG. Task E2 và
E3 không phải của bạn: model khác sẽ nghiệm thu. Tự làm liên tục, không dừng chờ sau mỗi task.
Mọi quyết định đã chốt trong requirements.md mục 2: không thiết kế lại, không đổi câu chữ.

BƯỚC 0. ĐỌC TRƯỚC KHI SỬA BẤT CỨ THỨ GÌ (bắt buộc, đọc hết)
1. AGENTS.md
2. .devin/skills/kpi-delivery-workflow/SKILL.md
3. .devin/skills/kpi-ui-craft/SKILL.md (bắt buộc cho nhóm D)
4. .kiro/specs/ecus-operator-attribution/requirements.md, design.md, tasks.md (đọc hết), progress.md
5. .kiro/specs/declarations-page-upgrade/design.md mục 3, 6, 7: trang Tờ khai và bộ đồng bộ tự
   động mà đợt này cắm vào.
Nếu trong thư mục spec còn file amendment-2026-12-06.md: DỪNG và báo Lan (spec chưa được gộp).
Trước khi bắt đầu, chạy `git status --short`: cây mã phải sạch (trừ .tmp/ và .cutover/). Nếu có
file đã sửa mà chưa commit: DỪNG và hỏi Lan.
Sau khi đọc, viết cho Lan đúng 6 dòng: mục tiêu, task sẽ bắt đầu, 4 điều cấm quan trọng nhất. Rồi
bắt đầu luôn.

VÒNG LẶP CHO MỖI TASK
a. Đọc progress.md và task. Viết 3 dòng: Goal / Done when / Files sẽ đụng. Liệt kê nơi gọi và
   test của mọi hàm sắp sửa (`pnpm codegraph:sync`, `pnpm exec codegraph callers <tên>`,
   `git grep -n`).
b. Test trước: mỗi dòng trong bảng test là một vòng đỏ rồi xanh; giá trị mong đợi lấy từ bảng.
c. Chỉ đụng file task nêu. Không thêm tính năng, không thêm thư viện. Câu chữ lấy nguyên văn
   từ design.md.
d. Chạy NGAY mọi lệnh "Verify" và đọc hết kết quả. Task giao diện: Review protocol mục 11 của
   kpi-ui-craft, chụp ảnh 1440 và 390, sáng và tối, MỞ ẢNH RA XEM.
e. Hoàn tất theo luật của tasks.md: [x], progress.md, bead con của epic cng-ubvz, task.md,
   docs/open-backlog.md, `pnpm bd:check`, commit cục bộ (mỗi task một commit, chỉ
   `git add -- <file của task>`, `git commit -F <file>`).
f. Sang task kế tiếp.

LUẬT RIÊNG VỀ ECUS
Hệ thống thử trên máy này nối với ECUS THẬT. Không bao giờ gọi đồng bộ ECUS, "Lấy lại thông tin
máy" hay `POST /sync/run` trên hệ thống thử; không bật đồng bộ tự động. Dữ kiện về máy được chèn
bằng SQL trong script nghiệm thu. Không viết câu lệnh nào cho ECUS ngoài một câu SELECT; không
sửa ECUS_OPERATOR_QUERY. Mọi chỗ cần đọc ECUS trong test đều dùng runner giả.

BẪY CỦA MÁY NÀY
- Lệnh cần node hoặc pnpm chạy bằng PowerShell; WSL bash không có node.
- Trong WSL bash, chữ giữa hai dấu backtick và trong `$( )` bị chạy như lệnh, biến `$ten` bị
  xóa: file có các ký tự đó thì viết bằng công cụ ghi file.
- Sau khi sửa máy chủ: `pnpm run build:server-v4`, `node .cutover/run-migration.mjs` (task A2),
  khởi động lại `pwsh -NoProfile -File .cutover/start-api.ps1` (chạy nền).
- Mỗi lúc một lệnh nặng: `pnpm test:safe:all`, `pnpm run build:safe`. Hook pre-commit chạy test
  nên commit mất vài phút.
- Đọc lại file tiếng Việt sau khi sửa. Mật khẩu hệ thống thử chỉ đọc trong script, không in.

BA TASK KHÓ NHẤT: A1, C2 VÀ C4
- A1 (luật thuần xác định người làm thực tế): làm đúng từng dòng của các bảng test; máy chung bị
  bỏ qua, thứ tự xét là khai chính thức, nhập nháp, khai tạm.
- C2 (xử lý lệch) và C4 (tự chia theo người truyền): tờ khai đã rà soát và tờ đã chốt tay không
  bao giờ bị đổi; luôn xem trước rồi mới áp dụng; số liệu xem trước lệch thì từ chối (409).
- Thử cùng một lỗi 3 lần không được: DỪNG, ghi progress.md, báo Lan. Không đổi test cho khớp code.

KHI NÀO DỪNG ĐỂ HỎI LAN: gặp "Stop if"; file hoặc hàm task nêu không tồn tại; test ngoài phạm vi
bị đỏ không do bạn và không sửa nhỏ được; 3 lần sửa không qua; cần một lựa chọn người dùng nhìn
thấy mà spec không nói. Hỏi bằng tiếng Việt, 2-3 phương án, có đề xuất.

CẤM TUYỆT ĐỐI
git push; --no-verify; --amend sau khi hook lỗi; git stash / worktree / reset --hard / clean;
sửa file migration ngoài file 022 mới và index.ts; đụng data/storage.sqlite, .gitignore, .tmp/,
.cutover/ khi stage; đụng dữ liệu thật, ECUS thật, cụm Docker congno-*; thêm thư viện; bỏ qua
hoặc xóa test để cho xanh; sửa cách tính báo cáo; in mật khẩu; nói "xong" khi chưa có kết quả
của lệnh vừa chạy.

KẾT THÚC Ở TASK E1: lint, hai typecheck, `pnpm test:safe:all`, `pnpm run build:safe`; script
nghiệm thu API chỉ có PASS và số bản ghi trước sau bằng nhau, chạy hai lần. Ghi mục bàn giao vào
progress.md rồi báo cáo Lan bằng tiếng Việt: người dùng thấy gì khác; cách thử; kết quả từng
cổng; danh sách commit; việc còn lại; quyết định bạn tự chọn; chỗ chưa chắc; nhắc chưa push và
E2, E3 còn chờ nghiệm thu.

Bắt đầu từ BƯỚC 0.
```

## Prompt 2: nghiệm thu đợt 2 (cho model mạnh, sau khi prompt 1 báo xong task E1)

```text
Bạn là người nghiệm thu trong repo E:\GPT\kpi_source_code_v4 (Windows), nhánh
feat/system-redesign-2026. Chủ sản phẩm là Lan, không rành kỹ thuật: trả lời bằng tiếng Việt, dễ
hiểu. Một model khác vừa làm spec .kiro/specs/ecus-operator-attribution (đợt 2) tới task E1. Việc
của bạn là task E2 và E3: nghiệm thu trên trình duyệt, soát mã so với thiết kế, thử trên ECUS
thật (chỉ đọc, trên cơ sở dữ liệu nháp, sau khi hỏi Lan một câu xác nhận), sửa chỗ sai, đánh giá
điểm mạnh và điểm yếu.

Đọc trước: AGENTS.md; hai skill trong .devin/skills/; bốn file của spec. Không tin lời "đã xong":
chạy lại và tự nhìn.

Thứ tự: (1) `git status`, danh sách commit. (2) Soát mã: luật xác định người làm thực tế và view
SQL phải cho cùng kết quả; không có đường nào ghi vào ECUS; tờ đã rà soát và tờ chốt tay không bị
đổi. (3) Chạy lại script nghiệm thu API hai lần. (4) Task E2 trên trình duyệt với ba vai, bốn
kích thước màn hình, sáng và tối; mở từng ảnh ra xem. (5) ECUS thật trên cơ sở dữ liệu nháp
(`.cutover/loadtest-ecus.mjs`): đồng bộ 30 ngày, gán máy HABE cho Đặng Thu Hà, MSHANH cho Lê Thị
Hồng Hạnh, MRLINH cho Nguyễn Thế Linh, MSHUYEN cho Nguyễn Vũ Phương Huyền, đánh dấu MRONE và
SERVER là máy chung, bật "chia theo người truyền" cho MST 2300861878: mọi tờ khai của MST đó phải
về đúng Hà hoặc Hạnh; đếm số tờ còn "chờ quy đổi" và "chỉ có máy chung" trên toàn bộ dữ liệu và
báo cho Lan. Xóa cơ sở dữ liệu nháp. (6) Sửa lỗi nhỏ kèm test hồi quy; lỗi lớn mở bead dưới epic
cng-ubvz. (7) Lint, hai typecheck, `pnpm test:safe:all`, `pnpm run build:safe`; đóng epic nếu
không còn gì chặn; task.md, docs/open-backlog.md, `pnpm bd:check`; commit cục bộ, không push.
(8) Báo cáo Lan: người dùng thấy gì khác; cách thử; bảng kết quả; ĐIỂM MẠNH và ĐIỂM YẾU có dẫn
chứng; lỗi đã sửa và còn lại; trình tự go-live (áp migration 022, chạy một lượt đồng bộ hoặc "Lấy
lại thông tin máy" cho các tháng cần, vào tab Máy tính gán máy bắt đầu từ các gợi ý, đánh dấu máy
chung, bật chia theo người truyền cho các MST được gợi ý); việc Lan cần quyết; nhắc chưa push.

Cấm: git push; --no-verify; git stash / worktree / reset --hard / clean; ghi bất cứ thứ gì vào
ECUS; đồng bộ ECUS thật vào cơ sở dữ liệu thử kpi_cutover; thêm thư viện; in mật khẩu.
```

## Ghi chú cho Lan

- Đợt 2 trả lời câu hỏi "một MST nhiều người cùng làm": hệ thống đọc lịch sử trong ECUS để biết
  từng tờ khai do máy nào khai chính thức, máy nào nhập nháp, máy nào khai tạm; máy chung
  (MRONE, SERVER) bị bỏ qua; người còn lại là người được tính điểm. Với MST đã bật "Nhiều người
  cùng làm: tính theo người truyền", việc chia diễn ra tự động sau mỗi lượt đồng bộ.
- Việc Lan phải làm một lần khi đưa lên thật: vào Gán MST và Đại lý › Máy tính, bấm "Gán" theo
  các gợi ý (hệ thống đoán được HABE là Đặng Thu Hà nhờ tên khác "Hà bé" ở trang Tổ đội), đánh
  dấu MRONE và SERVER là máy chung, rồi bật chia theo người truyền cho các MST hệ thống gợi ý.
- Trước khi giao prompt 1, kiểm tra thư mục này không còn file `amendment-2026-12-06.md`.
