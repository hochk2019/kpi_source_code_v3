// Giá trị `source` duy nhất mà màn hình mst-periods được gửi lên POST /api/v4/mst-assignments/batch.
// Ràng buộc khớp-nối THẬT với máy chủ: mstBatchBodySchema chỉ chấp nhận enum 'table' | 'row' | 'import'
// (server-v4/src/modules/mst-assignments/mstAssignmentSchemas.ts) — mọi giá trị khác bị từ chối 400
// "Dữ liệu gán MST không hợp lệ." ngay từ bước kiểm khung, trước cả luật nghiệp vụ. Sự cố D4 xảy ra vì
// client tự đặt các chuỗi "mst-periods-*" không nằm trong enum. Mọi thay đổi của màn hình này đều là
// thao tác mức dòng (create/update/delete một dòng gán, kèm key/expected) nên 'row' là giá trị đúng
// nghĩa; ngữ cảnh chi tiết đã nằm trong `detail`. tests/mstPeriodsWriteContract.test.js canh khớp-nối
// này bằng schema thật — nếu máy chủ đổi enum, test đó bắt được trước khi người dùng gặp lỗi.
export const MST_PERIODS_WRITE_SOURCE = "row";
