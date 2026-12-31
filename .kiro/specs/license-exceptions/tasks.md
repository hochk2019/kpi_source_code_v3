# Thứ tự triển khai

1. Quyết định chung trong packages/domain và src/lib/rules.js. AK qua G&B có CZ02, CZ05, HDGC được 7 điểm, khách khác 0. Tờ AK riêng loại CZ02 còn 2. Khó.
2. Bảo toàn cấu hình ở server-v4/src/modules/kpi-rules. Kiểm tra phân quyền, ngày, chồng lấn, chống xác nhận cũ. Xem trước phải dùng mã gốc, dòng sửa tay giữ nguyên. Khó.
3. Áp dụng vào nhập, đối chiếu, đổi bên thuê và tờ khai. Kiểm thử chờ, đổi đại lý, chọn từng tờ và hàng loạt trên server-v4. Khó.
4. Giao diện, Excel, hồ sơ, giải thích và AI. Khách chỉ xem, quản trị viên sửa và thử. Trung bình.
5. Đối chiếu năm và tháng, nghiệm thu kho thử, không để dữ liệu giả, không sửa hệ thống vận hành. Chạy pnpm exec vitest run tests/licensePolicy.test.js --maxWorkers=1, pnpm lint, pnpm run typecheck:frontend, pnpm run typecheck:server-v4, pnpm test:safe:all, pnpm bd:check.
