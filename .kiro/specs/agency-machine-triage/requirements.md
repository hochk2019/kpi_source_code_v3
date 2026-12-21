# Đại lý HQ và Máy tính — xem công ty theo đại lý, phân loại máy nhanh (cng-n46q)

Trang "Gán MST và Đại lý", hai tab "Đại lý HQ" và "Máy tính". Mockup đã duyệt: `mockup.html` (Đại lý HQ hướng B, Máy tính hướng A + quy tắc tự phân loại của C).

## 1. Phát hiện (dữ liệu thật bản chính thức, 21/12/2026)

- F1. Danh mục chỉ có 3 đại lý (G&B, JNB, FCL) trong khi 34 tên đại lý đang gán cho 172 MST. Migration 017 tạo sẵn danh mục từ các tên đang gán, nhưng công cụ chuyển dữ liệu v3 ghi bảng gán SAU migration nên 31 tên bị thiếu — không hiện ở tab, không chọn được khi gán MST (`agencyMultiSelect` chỉ lấy danh mục). Lỗi của công cụ chuyển dữ liệu (`scripts/migrate-v3/run.mjs`).
- F2. Tab Đại lý HQ chỉ hiện "Đang gán N MST", không xem được doanh nghiệp nào thuộc đại lý (`AgencyTable.jsx`).
- F3. 3 doanh nghiệp có tờ khai 90 ngày qua ghi tên đại lý nhưng chưa được gán; 93 doanh nghiệp gán đại lý nhưng 90 ngày không có tờ; 10 MST có 2 đại lý.
- F4. 121 máy chờ quy đổi: 27 máy có ≥60% tờ khai ghi một đại lý, 72 máy 100% tờ nhập file XML của ≤2 doanh nghiệp, 6 máy tên giống nhân viên, 2 máy lẫn lộn, 14 máy chưa có tờ khai.
- F5. 4.650 tờ "chờ quy đổi" là của 16 máy nhân viên: người phụ trách chỉ ghi từ 01/01/2026 (MSMY từ 01/10/2026) nên tờ 11/2025 trở đi trước ngày đó không có người.
- F6. Gợi ý theo tên máy (`suggestFor`) xét tên trước bằng chứng: máy tên khớp nhân viên (vd MSHUONG) nhưng chỉ truyền file XML của 1–2 doanh nghiệp vẫn được gợi ý là máy nhân viên. Đính chính 21/12: ví dụ GCCK-HUONGNT trong mockup dùng cách so tên của mockup; `suggestOwner` thật không khớp máy đó.
- F7. Tên công ty từ ECUS bị lỗi chữ hoa trộn: "CôNG TY TNHH SơN SAMHWA" (chữ có dấu không được viết hoa). Có từ v3.

## 2. Quyết định

- L1. Đại lý HQ: hướng B — chọn đại lý bên trái, xem chi tiết bên phải (doanh nghiệp, nhân viên phụ trách, máy của đại lý, nhận định, thêm/chuyển/gỡ doanh nghiệp).
- L2. Máy tính: hướng A — khối "Nối người phụ trách" + các nhóm máy theo bằng chứng, mỗi nhóm một nút xác nhận; kèm công tắc tự phân loại máy mới (C).
- L3. Máy nhân viên trước ngày phụ trách: nối về "từ đầu"; nếu người đứng tên phần lớn tờ khác người đang phụ trách (MSMY) thì thêm người đó từ đầu đến hôm trước ngày người hiện tại nhận máy. Lan bấm áp dụng, không tự sửa dữ liệu.
- L4. "Bổ sung nhanh": tạo đại lý chỉ có tên viết tắt, nhãn "Cần bổ sung", điền tên đầy đủ và MST sau.
- L5. Sửa các lỗi phát hiện: F1 (công cụ chuyển dữ liệu + nút bổ sung), F6 (tên máy không thắng bằng chứng XML), F7 (sửa khi nhập + sửa dữ liệu đã có bằng migration).

## 3. Kỹ thuật (tự quyết)

- T1. Máy chủ trả dữ kiện thô (doanh nghiệp, số tờ, bằng chứng); phân nhóm/nhận định là hàm thuần có test (máy: phía máy chủ; đại lý: phía giao diện).
- T2. Không thêm đường ghi mới cho gán đại lý: thêm/chuyển/gỡ dùng POST/DELETE `/api/v4/hq-agencies` có sẵn. Nối người phụ trách dùng PUT `/machines/:pc` có sẵn.
- T3. Đường mới: GET `/hq-agencies/catalog/overview`, POST `/hq-agencies/catalog/seed-in-use`, GET `/ecus-operators/machines/triage`, PUT `/ecus-operators/machines/triage-settings`; `markExternal` nhận thêm `items[{pcName, note}]`.
- T4. Quy tắc tự phân loại: máy mới ghi nhận khi lấy thông tin người truyền mà 100% tờ nhập file XML, ≤2 doanh nghiệp, tên không giống nhân viên → máy ngoài (ghi chú tên đại lý nếu có). Mặc định bật; cấu hình `ecus_machine_triage_v1`.
- T5. Sửa chữ hoa: từ có chữ hoa ASCII, không có chữ thường ASCII nhưng có chữ thường có dấu → viết hoa cả từ. Áp khi nhập tờ khai; migration 032 sửa `declarations`, `mst_assignments`, `tax_code_agency_bindings`.
- T6. Phân nhóm máy (`machineTriage.ts`), dựa trên số đo thật 21/12: máy nhân viên 0–19% tờ file XML, 98% khai tại chỗ; máy ngoài 100% XML, 0% tại chỗ. Thứ tự: chưa có tờ → `empty`; khai tại chỗ ≥50% hoặc XML <50% → `review` (đề xuất gán người); tên giống nhân viên → `name` (không tự xử lý); ≥95% XML, ≤5% tại chỗ, ≥60% tờ ghi một đại lý → `agency`; như trên và ≤2 doanh nghiệp → `customer`; còn lại `review`. Chỉ `agency`/`customer` được quy tắc tự phân loại.
- T7. Nối giai đoạn đầu (`planOwnerGap`): người đứng tên nhiều nhất trùng người phụ trách và ≥60% tờ → nối về từ đầu; người khác ≥80% tờ → thêm người đó từ đầu đến hôm trước; còn lại để người xem. Giao diện chỉ sửa giai đoạn SỚM NHẤT và từ chối nếu người/ngày đã khác lúc máy chủ tính.
- T8. Câu đọc của 2 tab viết dạng `SELECT … FROM (câu con)`, không dùng `WITH`: `pgWriteVersion` coi câu bắt đầu bằng WITH là câu ghi và sẽ xoá cache báo cáo mỗi lần mở tab (test `triageReadsDoNotBumpVersion`).

## 3b. Kết quả trên dữ liệu thật (chỉ đọc, 21/12)

- Tổng quan đại lý: 34 đại lý (3 trong danh mục), 2 gợi ý gán, 0,11 giây.
- Phân loại máy: 121 máy chờ — 23 máy đại lý, 77 máy doanh nghiệp, 1 tên giống nhân viên (HUYEN, toàn XML → đề xuất máy ngoài), 2 cần người quyết định, 18 chưa có tờ; 0,6 giây.
- Nối giai đoạn đầu: 16 máy; 13 nối về từ đầu, MSMY thêm Hà My đến 30/09/2026, MRLINH (58%) và THUYHA (4 tờ) để người xem.

## 4. Done when

- Tab Đại lý HQ hiện đủ đại lý; chọn một đại lý thấy danh sách doanh nghiệp với người phụ trách, tờ khai 90 ngày; thêm/chuyển/gỡ chạy; nút bổ sung nhanh và gán theo tờ khai chạy.
- Tab Máy tính có khối nối người phụ trách (áp dụng từng máy hoặc tất cả) và các nhóm máy với nút xác nhận; công tắc tự phân loại lưu được.
- Tên công ty mới nhập không còn lỗi chữ hoa; dữ liệu cũ đã sửa.
- Test mới xanh, `pnpm test:safe:all`, lint, typecheck sạch; ảnh thật sáng/tối, 1440/390, không lỗi.
