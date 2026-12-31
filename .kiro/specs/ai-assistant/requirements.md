# Trợ lý AI cho hệ thống KPI (cng-k93g)

## Tìm hướng dẫn theo nghĩa (cng-rhb9)

Sau khi đã thử trả lời bằng nguồn nội bộ, dùng [BGE-M3 đa ngôn ngữ](https://developers.cloudflare.com/workers-ai/models/bge-m3/) cho câu hỏi cách dùng hệ thống khi bật kết nối AI. Chỉ gửi câu hỏi hiện tại cùng hướng dẫn tính năng tĩnh. Báo cáo, sổ tay, dữ liệu tài khoản và hồ sơ không thuộc tập tài liệu. Không tự bật dịch vụ trả phí. [Hạn mức Cloudflare](https://developers.cloudflare.com/workers-ai/platform/pricing/) dùng chung theo tài khoản.

## Hội thoại và nguồn dữ liệu (cng-8eb6)

Lan chọn mặc định bật kết nối cho tài khoản có quyền, quản trị viên có thể đổi mặc định. Mỗi tài khoản có lựa chọn riêng trên trình duyệt. Khi bật, nhà cung cấp được nhận nguyên văn câu người dùng gõ. Dữ liệu báo cáo phải ẩn danh. Câu đã hỏi ở chế độ nội bộ và hồ sơ chi tiết chỉ dùng trong hệ thống.

Trợ lý cần đọc báo cáo mới mỗi lượt, hiểu kỳ và hạng khi hỏi tiếp, hỏi lại nếu thiếu tiêu chí, hỗ trợ thao tác theo đúng giao diện và trò chuyện thông thường. Dùng hạ tầng sẵn có để ưu tiên miễn phí. Tham khảo cách [Power BI dẫn lại báo cáo gốc](https://learn.microsoft.com/en-us/power-bi/explore-reports/copilot-pane-summarize-content).

## Quyết định ngày 28/12/2026

Theo [kế hoạch đợt 5–7](learning.md), người quản trị duyệt việc gợi ý. Việc duyệt không thay thế xác nhận từng tờ. Phân công và phiếu đã duyệt chỉ để tham khảo. Hai chế độ dùng chung dữ liệu và ngưỡng, chỉ kết nối nhà cung cấp để diễn giải theo yêu cầu.

## Bổ sung sau rà soát ngày 27/12

R4. Lan chọn cảnh báo chủ động qua chuông. Cùng sự việc chỉ xuất hiện một lần, có liên kết đến màn hình xử lý. Không gửi email, không tự sửa dữ liệu. Không tạo cảnh báo lặp sau mỗi lần làm mới.

R3. Trong Trợ lý, quản trị viên có quyền dùng xem được bản tin vận hành kể cả khi chưa có kết nối AI ngoài. Từng nguồn kiểm tra quyền riêng. Khi đồng bộ đang chạy, lỗi hoặc chưa từng thành công, nêu trạng thái và thời điểm có căn cứ. Tách lần nhập thủ công khỏi tự động, thư thử khỏi lịch thật. Khi một nguồn lỗi, chỉ báo nguồn đó chưa đọc được. Cho mở đúng danh sách kiểm tra. Không gửi dữ liệu vận hành ra dịch vụ ngoài.

Hai đợt ban đầu theo review.md đã commit cục bộ. Lan yêu cầu giữ cách tính điểm, nghiệm thu đợt 3 và 4 ở môi trường thử, chưa push hay cập nhật Docker.
R1. Xác định người dùng từ phiên, giới hạn dữ liệu cả khi hỏi và khi tạo bản tin. Sổ tay riêng tách mục dùng chung. Trả nguồn theo kỳ, giữ bộ lọc có thể đối chiếu. Không đưa chi tiết hồ sơ ra ngoài.
R2. Hỏi trực tiếp trong hồ sơ MST, tờ khai, phiếu và quy tắc. Giải thích theo dữ liệu lưu, nêu rõ điều chưa đủ căn cứ. Chỉ đọc.
Tham khảo [tóm tắt ngay trên hồ sơ trong Dynamics 365](https://learn.microsoft.com/dynamics365/sales/copilot-summarize-records) để chọn vị trí câu hỏi tiếp theo ngay cạnh dữ liệu gốc.

Mockup: `mockup.html` (5 tình huống: hỏi số liệu, nhờ làm hộ, tự học, bản tin sáng, quản trị).
Đã nghiệm thu ban đầu bằng AI mô phỏng ngày 21/12/2026. Đợt cng-8eb6 đã thử thêm các câu hỏi phổ thông bằng API thật. Xem [kết quả mới](progress.md).

## 1. Khảo sát ban đầu ngày 21/12/2026

- F1. Repo chưa có mã AI nào; không có thư viện AI trong `package.json`.
- F2. Máy chủ chạy Node 22 (Docker `node:22-bookworm-slim`) nên có sẵn `fetch` và đọc luồng — gọi API AI không cần thêm thư viện.
- F3. Container `kpi-api` ra được internet: OpenAI 401, OpenRouter 200, Google và Anthropic có phản hồi (thử 21/12).
- F4. Đã có hộp mã hoá bí mật `server-v4/src/config/secretBox.ts` (AES-256-GCM, `sealSecret`/`openSecret`) — dùng để lưu khoá API.
- F5. Quyền theo khoá trong `packages/domain/src/accountRoles.js` (`ACCOUNT_PERMISSION_KEYS`); thêm quyền mới theo đúng mẫu này.
- F6. Số liệu đã có sẵn dạng "read model" và model thuần: báo cáo (`reportingService.getView`), nhận định doanh nghiệp/chi cục/điều chỉnh, tổng quan đại lý, phân loại máy. Trợ lý dùng lại, không viết câu SQL riêng.
- F7. Trạng thái màn hình nằm trên URL (`tab`, `view`, `range`, `q`…) nên trợ lý trả được đường dẫn mở thẳng đúng màn hình đã lọc.
- F8. Đã có chuông thông báo (`NotificationCenter.tsx`, module `alerts`) và lịch chạy (`node-cron`) — nền cho bản tin sáng.
- F9. 9router (v0.5.119) đã cài trên máy này nhưng chưa cấu hình và chưa chạy (thư mục `.9router` chỉ có `bin`). 9router cho một địa chỉ kiểu OpenAI tại `http://localhost:20128/v1`.
- F10. Cách tự học của Hermes Agent: sổ ghi nhớ ngắn có giới hạn do chính trợ lý quản lý; tự lưu "kỹ năng" sau việc nhiều bước thành công và tự vá khi bị sửa; tìm lại hội thoại cũ.

## 2. Ý tưởng

Một trợ lý dạng pop-up có mặt ở mọi trang, làm 4 việc:

1. **Hỏi số liệu** bằng lời thường. Trợ lý không được đọc thẳng cơ sở dữ liệu; nó gọi các "công cụ" là chính các phép đọc mà màn hình đang dùng, với quyền của người hỏi. Mọi con số đến từ công cụ, kèm nguồn và đường dẫn.
2. **Làm hộ việc** có ghi dữ liệu: trợ lý chuẩn bị, hiện thẻ xác nhận, người dùng bấm mới ghi; đi qua chức năng sẵn có, có nhật ký, có hoàn tác khi chức năng gốc hỗ trợ.
3. **Bản tin sáng**: sau lần đồng bộ ECUS đầu ngày, gửi mỗi người một bản tin theo phần việc của mình vào chuông thông báo.
4. **Tự học**: sổ tay (điều cần nhớ: riêng từng người và dùng chung) và cách làm (quy trình đã làm tốt, tự vá khi bị sửa), cộng tìm lại hội thoại cũ. Chỉ học cách hiểu và cách làm; số liệu luôn đọc lại.

## 3. Quyết định Lan đã chốt (21/12/2026)

- L1. Ban đầu chỉ quản trị viên dùng được. Quản trị viên bật quyền "Dùng trợ lý AI" (`aiUse`) cho tài khoản nào thì tài khoản đó dùng được. Khách không dùng.
- L2. Làm một đợt: hỏi số liệu, tự học, làm hộ việc có xác nhận, bản tin sáng, trang quản trị.
- L3. Một khoá chính thức trả theo lượng dùng làm kết nối chính; 9router làm dự phòng. Có sẵn mẫu cho các hãng Trung Quốc: DeepSeek, GLM, Kimi, Qwen, MiniMax.
- L4. Điều trợ lý học phải chờ quản trị viên duyệt; có thêm chế độ tự duyệt (bật trong Quản trị → Trợ lý AI).
- L5. Vị trí do em chọn: nút "Trợ lý" trên thanh đầu trang cạnh chuông (góc dưới phải của các trang bảng là chỗ phân trang nên không đặt nút nổi ở đó); khung trò chuyện mở ở góc dưới phải, điện thoại thì toàn màn hình.

## 4. Kỹ thuật (tự quyết)

- T1. Chuẩn kết nối duy nhất: API kiểu OpenAI (`/chat/completions` có gọi công cụ, trả theo luồng). OpenAI, Gemini, DeepSeek, OpenRouter, 9router, máy chủ riêng đều theo chuẩn này. Không thêm thư viện.
- T2. Nhiều kết nối xếp thứ tự, tự chuyển khi lỗi/hết lượt; khoá lưu mã hoá bằng `secretBox`, không bao giờ trả về trình duyệt.
- T3. Công cụ tra cứu dùng phiên của người hỏi. Máy chủ rút gọn kết quả và thay tên, MST cùng các định danh trong báo cáo bằng mã tạm trước khi gửi AI. Chỉ giải mã khi hiển thị nội bộ.
- T4. Bảng mới trong PostgreSQL: kết nối, hội thoại, tin nhắn, sổ tay, cách làm, lượt dùng. Migration đánh số tiếp theo.
- T5. Trần ngân sách theo tháng và giới hạn câu hỏi mỗi người mỗi ngày; hết trần thì trợ lý báo rõ, không gọi tiếp.
- T6. Quyền mới: dùng trợ lý, quản trị trợ lý. Việc ghi dữ liệu dùng đúng quyền sẵn có của chức năng gốc.
- T7. Test không gọi AI thật: dùng máy chủ AI giả trả lời theo kịch bản.

- T8. Trả lời một lần (không truyền từng chữ): máy chủ chạy hết vòng gọi công cụ rồi trả câu trả lời kèm danh sách bước đã làm — ít phụ thuộc nginx và nhà cung cấp hơn.
- T9. Quyền cài đặt trợ lý dùng quyền sẵn có `accountManage`; không thêm khoá quyền thứ hai.
- T10. Bảng `ai_*` nằm trong `NON_REPORTING_TABLES` của `pgWriteVersion`: hỏi trợ lý không làm mất cache báo cáo.
- T11. Bấm liên kết trong câu trả lời làm tải lại ứng dụng; pop-up nhớ trạng thái trong `sessionStorage` và tự mở lại đúng cuộc trò chuyện.

## 4b. Đã làm và giới hạn của bản đầu

- Mã: `server-v4/src/modules/ai-assistant/` (aiGateway, aiTools, aiService, aiStore, postgresAiStore, aiRoutes), migration `033_ai_assistant`, `src/components/ai-assistant/`, `src/components/admin/assistant/`.
- Công cụ đọc: tổng quan, nhân viên, doanh nghiệp (tăng/giảm/mới/kỳ này chưa có/có tờ chưa gán), hải quan, điểm cộng trừ, tìm hội thoại cũ, xem cách làm.
- Làm hộ: mới có MỘT việc — gán nhân viên phụ trách cho doanh nghiệp CHƯA có dòng gán MST. Doanh nghiệp đã có dòng gán mà còn tờ chưa gán (thường do máy tính chưa phân loại) thì trợ lý giải thích và dẫn tới tab Máy tính, không đề nghị gán.
- Chưa làm: ẩn tên doanh nghiệp/MST trước khi gửi AI; truyền câu trả lời từng chữ; bản tin vào chuông thông báo (hiện bản tin nằm trong pop-up, nút có chấm vàng khi chưa đọc); công cụ đọc cho Đại lý HQ, Máy tính, Tổ đội, Quy tắc KPI.
- Nghiệm thu máy thử bằng AI giả: `node .cutover/fake-llm.mjs` rồi `node .cutover/accept-ai-assistant-api.mjs` (21/21 ngày 21/12/2026). Chưa thử với nhà cung cấp AI thật vì chưa có khoá.

## 5. Rủi ro đã thấy

- R1. Nội dung người dùng gõ khi bật kết nối có thể chứa tên, MST hoặc số tờ. Các dữ liệu người dùng trực tiếp đưa vào câu hỏi đó có thể đến nhà cung cấp AI. Giao diện nhắc trước khi gửi và cho phép chuyển sang tra cứu nội bộ.
- R2. 9router dùng gói thuê bao cá nhân (Claude Code, Codex…) cho một hệ thống công ty có thể trái điều khoản của các gói đó và dễ bị ngắt.
- R3. AI trả lời sai số: chặn bằng T3 (số chỉ đến từ công cụ) và hiển thị nguồn.
