# Ngoại lệ giấy phép — cng-xjbr

Goal — Phân biệt bên thuê Golden và người xin giấy phép.
Done when — Cùng ngày khai, MST và quyết định bên thuê, ECUS, Excel, sửa tay, báo cáo, phiếu, giải thích và thử quy tắc cho cùng danh sách mã được tính. Đối chiếu bằng kho thử 5001, 4180.
Open decisions — Chưa có phê duyệt hồi tố dữ liệu vận hành.

## Khảo sát trước thay đổi
- F1. packages/domain/src/licenseReconcile.js dòng 50 chỉ nhận mã nguồn và tên đại lý. licenseSummary.js dòng 655 dùng tên nhãn, reportingKpiComputation.js dòng 221 và src/lib/rules.js dòng 1325 tính độc lập.
- F2. server-v4/src/modules/declarations/declarationsImportPlan.ts dòng 384 nhận bên thuê theo lịch. manualAgencyEdits.ts dòng 136 và declarationPayers.ts dòng 162 phải chuyển cùng bối cảnh.
- F3. server-v4/src/modules/kpi-rules/ruleTimelineImpactService.ts dòng 77 chưa thử lại mã gốc của bản nháp. KpiRulesRepository.ts dòng 211 đang bỏ trường lạ.
- F4. Mẫu thử ban đầu 532 tờ, 67 có mã của bốn doanh nghiệp, 47 điểm giấy phép. Nếu đổi nhãn thuần túy và đối chiếu lại có thể thành 112, đúng ngoại lệ dự kiến 41. Đây là mô phỏng, không phải lệnh ghi.

## Lan đã duyệt
- 1B. Ngoại lệ theo MST, cặp MST và đại lý, hoặc từng tờ. Có hiệu lực theo ngày khai, lý do bắt buộc.
- 2A. Mã loại chung luôn bị loại, kể cả ngoại lệ cho phép.
- 3A. Mỗi đợt cập nhật kỳ cũ phải xem trước và xác nhận. Giữ tờ đã rà soát, sửa tay và lịch sử nhân viên.
- 4B. Chỉ giữ lại mã có kết quả khác nhau theo các bên thuê khả dĩ, yêu cầu xác nhận. Tờ không bị ảnh hưởng vẫn tính bình thường.
- Chỉ quản trị viên được sửa. Không thay công thức hay mức điểm. Không thay đổi dữ liệu vận hành.
