export const PAGE_COPY = {
  page: { title: 'Nhập liệu tờ khai' },
  tabs: {
    ariaLabel: 'Các mục nhập liệu tờ khai',
    list: 'Danh sách tờ khai',
    import: 'Nhập dữ liệu',
    history: 'Lịch sử nhập',
    settings: 'Cấu hình nguồn',
  },
  permission: {
    readOnly: {
      title: 'Chế độ chỉ xem',
      description: 'Bạn có thể xem danh sách tờ khai nhưng chưa được cấp quyền nhập hoặc chỉnh sửa dữ liệu.',
    },
    noAccess: {
      title: 'Bạn chưa có quyền truy cập',
      description: 'Liên hệ quản trị viên để được cấp quyền xem tờ khai.',
    },
  },
  list: {
    deletedTrigger: 'Danh sách tờ khai đã xóa',
    empty: {
      title: 'Chưa có tờ khai nào',
      description: 'Nhập file Excel hoặc đồng bộ từ ECUS để bắt đầu.',
      action: 'Nhập dữ liệu',
    },
    delete: {
      confirmTitle: 'Xoá {count} tờ khai?',
      confirmDescription: 'Tờ khai sẽ chuyển vào mục "Tờ khai đã xoá" và có thể khôi phục.',
      confirm: 'Xoá',
    },
    hardDelete: {
      confirmTitle: 'Xoá vĩnh viễn {count} tờ khai?',
      confirmDescription: 'Thao tác này không thể hoàn tác. Tờ khai bị xoá khỏi hệ thống.',
      confirm: 'Xoá vĩnh viễn',
    },
  },
  toast: {
    importDone: 'Đã nhập xong: thêm mới {imported}, cập nhật {updated}, bỏ qua {skipped}.',
    importFailed: 'Nhập dữ liệu thất bại: {message}',
    runningInBackground: 'Đồng bộ ECUS tiếp tục chạy nền. Bạn sẽ nhận thông báo khi xong.',
    templateDownloaded: 'Đã tải file mẫu.',
    issuesDownloaded: 'Đã tải danh sách dòng lỗi.',
    warningsDownloaded: 'Đã tải danh sách cảnh báo.',
    deleteDone: 'Đã xoá {count} tờ khai.',
    restoreDone: 'Đã khôi phục {count} tờ khai.',
    partialSkipped: '{count} tờ khai bị bỏ qua vì đã rà soát hoặc không tìm thấy.',
    reviewDone: 'Đã đánh dấu rà soát {count} tờ khai.',
    unreviewDone: 'Đã bỏ đánh dấu rà soát {count} tờ khai.',
    duplicatesResolved: 'Đã xử lý {groups} nhóm trùng, xoá {removed} bản ghi.',
  },
} as const;
