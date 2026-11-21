/**
 * Simple i18n utility for the KPI system
 * Supports Vietnamese (default) and can be extended for other languages
 *
 * @example
 * import { t } from '@/lib/i18n.js';
 * t('account.createSuccess'); // "Tài khoản đã được tạo thành công"
 */

const translations = {
  vi: {
    // Common
    'common.loading': 'Đang tải...',
    'common.error': 'Lỗi',
    'common.success': 'Thành công',
    'common.cancel': 'Hủy',
    'common.confirm': 'Xác nhận',
    'common.save': 'Lưu',
    'common.delete': 'Xóa',
    'common.edit': 'Sửa',
    'common.create': 'Tạo',
    'common.search': 'Tìm kiếm',
    'common.close': 'Đóng',
    'common.back': 'Quay lại',
    'common.previous': 'Trước',
    'common.next': 'Tiếp theo',
    'common.page': 'Trang',
    'common.submit': 'Gửi',
    'common.reset': 'Nhập lại',
    'common.saving': 'Đang lưu...',
    'common.collapseAll': 'Thu gọn tất cả',
    'common.expandAll': 'Mở rộng tất cả',
    'common.scrollToTop': 'Cuộn lên đầu',
    'common.scrollToBottom': 'Cuộn xuống cuối',

    // Account Manager
    'account.title': 'Quản trị Tài khoản Hệ thống',
    'account.description': 'Quản lý tài khoản đăng nhập cho hệ thống KPI, gán quyền và nhân viên phụ trách theo từng tổ đội.',
    'account.createNew': 'Tạo tài khoản mới',
    'account.username': 'Tài khoản',
    'account.password': 'Mật khẩu',
    'account.confirmPassword': 'Xác nhận mật khẩu',
    'account.role': 'Vai trò',
    'account.permissions': 'Quyền chức năng',
    'account.staff': 'Nhân viên KPI',
    'account.createSuccess': 'Tài khoản đã được tạo thành công',
    'account.createError': 'Không thể tạo tài khoản',
    'account.deleteConfirm': 'Xác nhận xóa tài khoản',
    'account.deleteWarning': 'Tài khoản {username} sẽ bị xóa vĩnh viễn.',
    'account.deleteConfirmText': 'Nhập "{text}" để xác nhận',
    'account.deleteSuccess': 'Đã xóa tài khoản',
    'account.deleteError': 'Không thể xóa tài khoản',
    'account.searchPlaceholder': 'Tìm theo tài khoản, vai trò, tên nhân viên...',
    'account.searchAriaLabel': 'Tìm tài khoản',
    'account.total': 'Tổng {count} tài khoản',
    'account.createDescription': 'Điền thông tin đăng nhập, gắn nhân viên KPI (nếu có) và xác định quyền tương ứng trước khi tạo tài khoản.',
    'account.createTooltip': 'Tạo tài khoản mới với thông tin và quyền đã chọn',
    'account.resetTooltip': 'Xóa nội dung biểu mẫu và nhập lại từ đầu',
    'account.noResults': 'Không tìm thấy tài khoản nào',
    'account.validation.usernameRequired': 'Vui lòng nhập tên đăng nhập',
    'account.validation.passwordLength': 'Mật khẩu phải có ít nhất {min} ký tự',
    'account.validation.passwordMatch': 'Mật khẩu xác nhận không khớp',
    'account.validation.confirmDelete': 'Tên xác nhận không khớp',

    // Permissions
    'permission.title': 'Quản lý quyền',
    'permission.description': 'Điều chỉnh quyền truy cập cho tài khoản {username}.',
    'permission.selectAccount': 'Chọn tài khoản để điều chỉnh quyền.',
    'permission.notFound': 'Không tìm thấy thông tin tài khoản đã chọn.',
    'permission.category.import': 'Nhập liệu & đồng bộ',
    'permission.category.organization': 'Tổ chức & đối tác',
    'permission.category.monitoring': 'Giám sát dữ liệu',
    'permission.category.config': 'Cấu hình & kiểm soát',
    'permission.category.reporting': 'Báo cáo & giám sát',
    'permission.category.admin': 'Quản trị hệ thống',

    // Table columns
    'table.column.account': 'Tài khoản',
    'table.column.role': 'Vai trò',
    'table.column.staff': 'Nhân viên',
    'table.column.team': 'Tổ đội',
    'table.column.actions': 'Thao tác',

    // Permission actions
    'permission.edit': 'Sửa quyền',
    'permission.assign': 'Phân quyền',
    'permission.enabledCount': '{enabled}/{total} quyền đang bật',
    'permission.countShort': '{enabled}/{total} quyền',
    'permission.noAssignment': 'Chưa phân quyền',

    // Form labels
    'form.username': 'Tài khoản *',
    'form.password': 'Mật khẩu *',
    'form.confirmPassword': 'Xác nhận mật khẩu *',
    'form.role': 'Vai trò',
    'form.selectRole': 'Chọn vai trò',
    'form.searchStaff': 'Tìm theo tên nhân viên hoặc tổ đội…',
    'form.staffLabel': 'Nhân viên KPI',
    'form.staffAriaLabel': 'Nhân viên KPI cho tài khoản mới',
    'form.clearGroupLabel': 'Tùy chọn chung',
    'form.clearLabel': 'Không gắn nhân viên',
    'form.willLink': 'Sẽ gắn tài khoản với {name}',
    'form.optionalLink': 'Tùy chọn: gắn tài khoản với nhân viên trong danh sách KPI.',
    'form.noStaff': 'Chưa có nhân viên nào trong danh sách.',
    'form.displayName': 'Họ tên hiển thị',
    'form.displayNamePlaceholder': 'Tên người dùng',
    'form.passwordTemp': 'Mật khẩu tạm *',
    'form.permissions': 'Quyền chức năng',
    'form.permissionsDescription': 'Chọn quyền tương ứng cho tài khoản. Những quyền bị làm mờ thuộc nhóm chỉ dành cho quản trị viên.',

    // Error messages
    'error.loadAccounts': 'Không thể tải danh sách tài khoản',
    'error.createAccount': 'Không thể tạo tài khoản',
    'error.deleteAccount': 'Không thể xóa tài khoản',
    'error.updatePermissions': 'Không thể cập nhật quyền',
    'error.updateStaff': 'Không thể cập nhật nhân viên',
    'error.resetPassword': 'Không thể đặt lại mật khẩu',

    // Validation
    'validation.required': 'Vui lòng nhập {field}',
    'validation.minLength': '{field} phải có ít nhất {min} ký tự',
    'validation.match': '{field} không khớp',

    // StaffCombobox
    'staff.noSelection': 'Chọn nhân viên...',
    'staff.searchPlaceholder': 'Tìm nhân viên...',

    // Notification
    'notification.title': 'Thông báo hệ thống',
    'notification.loading': 'Đang tải…',
    'notification.itemCount': '{count} mục',
    'notification.empty': 'Chưa có thông báo nào.',
    'notification.markAllRead': 'Đánh dấu tất cả đã đọc',
    'notification.unknownDate': 'Khác',
    'notification.new': 'Mới',
    'notification.unknownType': 'thông báo',
    'notification.unknownTime': 'Không xác định',

    // Audit Log
    'audit.title': 'Nhật ký Hệ thống',
    'audit.description': 'Lưu trữ lịch sử thao tác người dùng, truy vết hoạt động cấu hình hệ thống và quản lý trạng thái sao lưu dữ liệu.',
    'audit.refresh': 'Làm mới',
    'audit.noRecords': 'Không có bản ghi phù hợp.',
    'audit.clearConfirm': 'Xóa toàn bộ nhật ký và ghi lại thao tác này?',
    'audit.clearNote': 'Xóa nhật ký thủ công',
    'audit.exportSuccess': 'Đang tải file nhật ký...',
    'audit.download': 'Tải xuống',
    'backup.summaryLoadFailed': 'Không thể tải thông tin sao lưu',
    'backup.listLoadFailed': 'Không thể tải danh sách bản sao lưu',
    'health.readOnly.title': 'Chế độ xem',
    'health.readOnly.desc': 'Bạn chỉ có thể xem thông tin sức khỏe dữ liệu, không thể chỉnh sửa cấu hình.',
    'health.error.title': 'Lỗi tải dữ liệu',
    'adjustments.noPermission.title': 'Không có quyền',
    'adjustments.noPermission.desc': 'Bạn không có quyền nhập hoặc duyệt điểm KPI bổ sung.',
    'rules.readOnly.title': 'Chế độ chỉ đọc',
    'rules.readOnly.desc': 'Bạn không có quyền chỉnh sửa quy tắc KPI. Chỉ có thể xem và kiểm thử.',

    // Backup
    'backup.title': 'Quản lý Sao lưu CSDL',
    'backup.schedule': 'Lịch sao lưu CSDL',
    'backup.scheduleLabel': 'Lịch sao lưu tự động (cron)',
    'backup.cronHint': 'Nhập "never" để tắt tự động sao lưu.',
    'backup.retentionLabel': 'Số bản sao lưu giữ lại',
    'backup.retentionHint': 'Để trống hoặc nhập 0 để không giới hạn.',
    'backup.directoryLabel': 'Thư mục sao lưu',
    'backup.unlimited': 'Không giới hạn',
    'backup.copies': '{count} bản sao lưu',
    'backup.loadingError': 'Không thể tải thông tin sao lưu',
    'backup.loading': 'Đang tải thông tin sao lưu...',
    'backup.unknownSchedule': 'Không xác định',
    'backup.nextRun': 'Lần chạy tiếp theo',
    'backup.retentionError': 'Số bản sao lưu giữ lại phải là số nguyên không âm hoặc để trống.',
    'backup.updateError': 'Không thể cập nhật lịch sao lưu.',
    'backup.updateSuccess': 'Đã cập nhật lịch sao lưu CSDL.',
    'backup.runSuccess': 'Đã khởi chạy sao lưu thủ công.',
    'backup.runError': 'Không thể sao lưu ngay.',
    'backup.listError': 'Không thể tải danh sách bản sao lưu.',
    'backup.selectFileError': 'Vui lòng chọn file sao lưu cần khôi phục.',
    'backup.restoreConfirm': 'Khôi phục CSDL sẽ ghi đè dữ liệu hiện tại. Bạn có chắc chắn muốn tiếp tục?',
    'backup.restoreSuccess': 'Khôi phục CSDL thành công. Vui lòng tải lại trang để đồng bộ dữ liệu.',
    'backup.restoreError': 'Không thể khôi phục CSDL.',
    'backup.fileError': 'Không thể tải file nhật ký.',
    'backup.browserNotSupported': 'Trình duyệt không hỗ trợ tải thông tin sao lưu.',

    // Team Manager
    'team.toolbar.save': 'Lưu thay đổi',
    'team.toolbar.saveTooltip': 'Lưu thay đổi tổ đội',
    'team.toolbar.saveDisabledTooltip': 'Chỉ người được cấp quyền mới có thể lưu',
    'team.toolbar.revert': 'Hoàn tác về dữ liệu đã lưu',
    'team.toolbar.refreshMST': 'Tải lại dữ liệu MST',
    'team.toolbar.historyHide': 'Ẩn lịch sử',
    'team.toolbar.historyShow': 'Lịch sử cập nhật',
    'team.toolbar.historyHideTooltip': 'Ẩn bảng lịch sử thay đổi tổ đội và gán MST',
    'team.toolbar.historyShowTooltip': 'Xem lịch sử thay đổi tổ đội, team và trường MST liên quan',
    'team.toolbar.unsaved': 'Có thay đổi chưa lưu',
    'team.toolbar.readOnly': 'Chế độ chỉ xem — không thể lưu thay đổi',
    'team.toolbar.exportExcel': 'Export Excel',
    'team.readOnly.title': 'Chế độ chỉ đọc',
    'team.readOnly.desc': 'Bạn không có quyền chỉnh sửa tổ đội.',
    'team.createFirst': 'Tạo tổ đội đầu tiên',
    'team.listTitle': 'Danh sách tổ đội',
    'team.tab.members': 'Thành viên',
    'team.tab.companies': 'Doanh nghiệp',
    'team.tab.history': 'Lịch sử',
    'team.selectTeamPrompt': 'Chọn một tổ đội để xem chi tiết',
    'team.toolbar.stats': 'Tổng cộng {teams} tổ đội — {members} thành viên',

    // Team Members
    'team.members.title': 'Thành viên team {name}',
    'team.members.newPlaceholder': 'Tên thành viên mới',
    'team.members.add': 'Thêm',
    'team.members.loginRequired': 'Đăng nhập bằng tài khoản được cấp quyền để thêm thành viên mới.',
    'team.members.empty': 'Chưa có thành viên trong team này.',
    'team.members.detailTitle': 'Chi tiết nhân sự',
    'team.members.nameLabel': 'Tên thành viên',
    'team.members.teamLabel': 'Thuộc tổ đội',
    'team.members.updateName': 'Cập nhật tên',
    'team.members.remove': 'Xóa khỏi team',
    'team.members.companies': 'Thành viên đang phụ trách {count} doanh nghiệp.',
    'team.members.selectHint': 'Chọn một thành viên từ màn hình danh sách để xem chi tiết và đối chiếu.',
    'team.members.roleLead': 'Lead',
    'team.members.roleStaff': 'Staff',
    'team.members.companiesCount': '{count} DN',
    'team.members.active': 'Active',

    // Team History
    'team.history.tabTeam': 'Tổ đội',
    'team.history.tabMST': 'MST',
    'team.history.tabTeamTooltip': 'Các lần lưu chỉnh sửa tổ đội',
    'team.history.tabMSTTooltip': 'Các lần chỉnh sửa trường MST (người phụ trách, hiệu lực)',
    'team.history.actorSystem': 'Hệ thống',
    'team.history.defaultDetail': 'Cập nhật tổ đội',
    'team.history.emptyTeam': 'Chưa ghi nhận lịch sử lưu tổ đội.',
    'team.history.emptyMST': 'Chưa ghi nhận lịch sử chỉnh sửa MST.',

    // Team Companies
    'team.companies.titleMember': 'Doanh nghiệp phụ trách của {name}',
    'team.companies.titleTeam': 'Doanh nghiệp theo {name}',
    'team.companies.count': '{count} doanh nghiệp đang được gán',
    'team.companies.viewAllTeam': 'Xem toàn bộ team',
    'team.companies.emptyMember': 'Thành viên này chưa được gán doanh nghiệp nào trong bảng MST.',
    'team.companies.emptyTeam': 'Team chưa được gán doanh nghiệp nào trong bảng MST.',
    'team.companies.role': 'Vai trò',
    'team.companies.importPerson': 'Phụ trách Nhập',
    'team.companies.exportPerson': 'Phụ trách Xuất',
    'team.companies.effectiveFrom': 'Áp dụng từ',

    // MST History Labels
    'mst.personImport': 'Người phụ trách Nhập',
    'mst.personExport': 'Người phụ trách Xuất',
    'mst.effectiveFrom': 'Áp dụng từ ngày',

    // KPI Adjustments - Status
    'kpi.status.pending': 'Chờ duyệt',
    'kpi.status.approved': 'Đã duyệt',
    'kpi.status.rejected': 'Đã từ chối',

    // KPI Adjustments - Form Panel
    'kpi.form.title': 'Thêm điểm KPI +/-',
    'kpi.form.description': 'Ghi nhận cộng/trừ điểm cho từng nhân viên.',
    'kpi.form.autoApproveSaving': 'Đang cập nhật...',
    'kpi.form.autoApproveOn': 'Tắt duyệt tự động',
    'kpi.form.autoApproveOff': 'Bật duyệt tự động',
    'kpi.form.refreshReference': 'Làm mới tham chiếu',
    'kpi.form.guide': 'Hướng dẫn',
    'kpi.form.defaultSettings': 'Cấu hình mặc định',
    'kpi.form.collapse': 'Thu gọn',
    'kpi.form.openForm': 'Mở form thêm điểm',
    'kpi.form.month': 'Tháng áp dụng',
    'kpi.form.staff': 'Nhân viên',
    'kpi.form.staffPlaceholder': 'Nhập tên nhân viên',
    'kpi.form.team': 'Tổ đội',
    'kpi.form.teamPlaceholder': 'Ví dụ: Team 1',
    'kpi.form.taxCode': 'Mã số thuế',
    'kpi.form.taxCodePlaceholder': 'Ví dụ: 0312345678',
    'kpi.form.taxCodeHint': 'Chọn MST để tự điền tên công ty tương ứng.',
    'kpi.form.company': 'Công ty',
    'kpi.form.companyPlaceholder': 'Nhập tên công ty hoặc chọn từ danh sách',
    'kpi.form.companyHint': 'Khi chọn công ty, hệ thống sẽ gợi ý lại MST nếu chưa chính xác.',
    'kpi.form.category': 'Hạng mục',
    'kpi.form.license': 'Mã giấy phép',
    'kpi.form.licensePlaceholder': 'Ví dụ: ZB02',
    'kpi.form.clearLicense': 'Xóa mã giấy phép',
    'kpi.form.delete': 'Xóa',
    'kpi.form.status': 'Trạng thái',
    'kpi.form.systemDefault': 'Theo hệ thống',
    'kpi.form.defaultPoints': 'Điểm mặc định',
    'kpi.form.extraPointsUnit': 'Điểm bổ sung mỗi đơn vị',
    'kpi.form.defaultMode': 'Chế độ mặc định',
    'kpi.form.modePoints': 'Điểm chế độ {mode}',
    'kpi.form.licenseCode': 'Mã {code}',
    'kpi.form.activeSettings': 'Cấu hình đang áp dụng',
    'kpi.form.settingsHint': 'Các giá trị dưới đây được dùng làm mặc định khi chọn hạng mục hiện tại.',
    'kpi.form.editCategorySettings': 'Chỉnh cấu hình hạng mục này',
    'kpi.form.modePointsLabel': 'Điểm theo chế độ',
    'kpi.form.note': 'Mô tả / ghi chú',
    'kpi.form.notePlaceholder': 'Nhập ghi chú, lý do cộng/trừ điểm...',
    'kpi.form.references': 'Tham chiếu tờ khai / quyết định',
    'kpi.form.referencesPlaceholder': 'Nhập số tờ khai, mỗi dòng một số hoặc ngăn cách bằng dấu phẩy',
    'kpi.form.suggestions': 'Gợi ý gần đây:',
    'kpi.form.noRecentDeclarations': 'Không có tờ khai gần đây.',
    'kpi.form.refreshList': 'Làm mới danh sách',
    'kpi.form.declarationSearch': 'Tra cứu tờ khai',
    'kpi.form.searchPlaceholder': 'Tìm theo số tờ khai, MST hoặc tên công ty',
    'kpi.form.searchHint': 'Chọn kết quả để thêm tham chiếu và tự điền thông tin doanh nghiệp.',
    'kpi.form.noResults': 'Không tìm thấy tờ khai phù hợp.',
    'kpi.form.searchPrompt': 'Nhập từ khoá để tra cứu tờ khai.',
    'kpi.form.add': 'Thêm',
    'kpi.form.selectGrade': 'Chọn mức đánh giá',
    'kpi.form.calculationMode': 'Chế độ tính điểm',

    // KPI Adjustments - List Panel
    'kpi.list.title': 'Danh sách điểm KPI +/-',
    'kpi.list.description': 'Lọc và duyệt các đề xuất cộng/trừ điểm.',
    'kpi.list.filterMonth': 'Lọc theo tháng',
    'kpi.list.filterStatus': 'Trạng thái',
    'kpi.list.filterMine': 'Chỉ hiển thị điểm bổ sung của tôi',
    'kpi.list.filterMineOn': 'Đang lọc theo chính bạn',
    'kpi.list.filterMineOff': 'Đang xem tất cả',
    'kpi.list.filterStaff': 'Lọc theo nhân viên',
    'kpi.list.all': 'Tất cả',
    'kpi.list.range': 'Hiển thị {start}-{end} / {total} mục',
    'kpi.list.empty': 'Không có mục nào khớp bộ lọc hiện tại',
    'kpi.list.page': 'Trang {page} / {count}',
    'kpi.list.prevPage': 'Trang trước',
    'kpi.list.nextPage': 'Trang sau',
    'kpi.list.selected': 'Đã chọn {count} mục trên trang hiện tại',
    'kpi.list.noneSelected': 'Chưa chọn mục nào để xử lý hàng loạt',
    'kpi.list.selectHint': 'Chọn các dòng đang hiển thị rồi duyệt hoặc từ chối cùng lúc để giảm thao tác lặp lại.',
    'kpi.list.deselect': 'Bỏ chọn',
    'kpi.list.approveSelected': 'Duyệt đã chọn ({count})',
    'kpi.list.rejectSelected': 'Từ chối đã chọn ({count})',

    // KPI Adjustments - Detail Dialog
    'kpi.detail.title': 'Chi tiết điều chỉnh KPI',
    'kpi.detail.description': 'Xem nhanh chi tiết điểm KPI trước khi duyệt.',
    'kpi.detail.staff': 'Nhân viên',
    'kpi.detail.team': 'Tổ đội',
    'kpi.detail.category': 'Hạng mục',
    'kpi.detail.status': 'Trạng thái',
    'kpi.detail.company': 'Công ty',
    'kpi.detail.taxCode': 'Mã số thuế',
    'kpi.detail.openMST': 'Mở MST',
    'kpi.detail.quantity': 'Số lượng',
    'kpi.detail.unitPoints': 'Điểm mỗi đơn vị',
    'kpi.detail.totalPoints': 'Tổng điểm',
    'kpi.detail.extraQuantity': 'Số lượng bổ sung',
    'kpi.detail.extraUnitPoints': 'Điểm bổ sung mỗi đơn vị',
    'kpi.detail.extraTotal': 'Điểm bổ sung',
    'kpi.detail.license': 'Giấy phép',
    'kpi.detail.note': 'Ghi chú',
    'kpi.detail.reference': 'Tham chiếu',
    'kpi.detail.noReference': 'Không có tham chiếu.',
    'kpi.detail.history': 'Lịch sử',
    'kpi.detail.rejectReason': 'Lý do từ chối (tuỳ chọn)',
    'kpi.detail.rejectPlaceholder': 'Ghi chú lý do từ chối...',
    'kpi.detail.clearLicense': 'Xóa mã giấy phép',
    'kpi.detail.delete': 'Xoá',
    'kpi.detail.approve': 'Duyệt',
    'kpi.detail.reject': 'Từ chối',

    // KPI Adjustments - Settings Dialog
    'kpi.settings.title': 'Cấu hình điểm KPI',
    'kpi.settings.focusLabel': 'Đang chỉnh nhanh cho: {category}',
    'kpi.settings.defaultPoints': 'Điểm mặc định',
    'kpi.settings.extraUnitPoints': 'Điểm bổ sung mỗi đơn vị',
    'kpi.settings.defaultMode': 'Chế độ mặc định',
    'kpi.settings.systemDefault': 'Theo hệ thống',
    'kpi.settings.modePoints': 'Điểm chế độ {mode}',
    'kpi.settings.licenseCode': 'Mã {code}',
    'kpi.settings.save': 'Lưu cấu hình',
    'kpi.settings.reset': 'Khôi phục mặc định',
    'kpi.settings.close': 'Đóng',
    'kpi.settings.adminHint': 'Chỉ áp dụng cho Admin/Quản lý. Để trống sẽ dùng giá trị hệ thống.',

    // KPI Adjustments - Common
    'kpi.common.notAssigned': 'Chưa gán',
    'kpi.common.dash': '—',
    'kpi.common.openDeclaration': 'Mở tờ khai {ref}',

    // KPI Adjustments - Errors (for console)
    'kpi.error.formatDate': 'Không thể định dạng thời gian điều chỉnh KPI',
    'kpi.error.defaultTeam': 'Không thể lấy thông tin tổ đội mặc định cho nhân viên',

    // AI Assistant
    'ai.noAccess': 'Chưa có quyền truy cập',
    'ai.noAccessDesc': 'Tài khoản hiện chưa được cấp quyền sử dụng trợ lý AI. Vui lòng liên hệ quản trị viên để được kích hoạt quyền {permission}.',
    'ai.date.none': 'Chưa có',
    'ai.usage.prompt': 'Prompt',
    'ai.usage.completion': 'Hoàn thành',
    'ai.usage.total': 'Tổng',
    'ai.provider.custom': 'Nhà cung cấp tùy chỉnh',
    'ai.mode.business': 'Tư vấn nghiệp vụ',
    'ai.mode.businessDesc': 'Giải đáp quy trình nghiệp vụ, chính sách KPI và phối hợp giữa các bộ phận.',
    'ai.mode.analytics': 'Thống kê nhanh',
    'ai.mode.analyticsDesc': 'Thực hiện tổng hợp số liệu KPI, so sánh xu hướng và nêu điểm bất thường.',
    'ai.mode.dataEntry': 'Trợ giúp nhập liệu',
    'ai.mode.dataEntryDesc': 'Hướng dẫn chuẩn hóa tờ khai, loại trừ trùng lặp và cập nhật giấy phép nhanh chóng.',
    'ai.range.thisMonth': 'Tháng này',
    'ai.range.lastMonth': 'Tháng trước',
    'ai.range.thisQuarter': 'Quý này',
    'ai.chat.placeholder': 'Nhập câu hỏi hoặc yêu cầu phân tích...',
    'ai.chat.send': 'Gửi',
    'ai.chat.stop': 'Dừng',
    'ai.chat.clear': 'Xóa lịch sử',
    'ai.chat.thinking': 'Đang suy nghĩ...',
    'ai.chat.retry': 'Thử lại',
    'ai.chat.copy': 'Sao chép',
    'ai.chat.regenerate': 'Tạo lại',
    'ai.history.title': 'Lịch sử trò chuyện',
    'ai.history.empty': 'Chưa có lịch sử trò chuyện nào.',
    'ai.history.load': 'Tải thêm',
    'ai.history.delete': 'Xóa',
    'ai.config.title': 'Cấu hình AI',
    'ai.config.provider': 'Nhà cung cấp',
    'ai.config.model': 'Model',
    'ai.config.apiKey': 'API Key',
    'ai.config.temperature': 'Ngẫu nhiên',
    'ai.config.maxTokens': 'Tối đa tokens',
    'ai.config.save': 'Lưu cấu hình',
    'ai.status.title': 'Trạng thái hệ thống',
    'ai.status.online': 'Đang hoạt động',
    'ai.status.offline': 'Ngừng hoạt động',
    'ai.insight.title': 'Thông tin nhanh',
    'ai.insight.generate': 'Tạo thông tin',

    // Report Viewer
    'report.rule.activeBadge': 'Đang áp dụng',
    'report.rule.defaultName': 'Bộ quy tắc',
    'report.rule.systemDefault': 'Cấu hình chuẩn hệ thống',
    'report.rule.activeMessage': 'Đang xem đúng bộ quy tắc đang áp dụng.',
    'report.rule.activeLabel': 'Bộ đang áp dụng:',
    'report.unit.points': 'điểm',
    'report.unit.declarations': 'tờ khai',
    'report.filter.allStaff': 'Tất cả nhân viên ({count})',
    'report.filter.allTeams': 'Tất cả tổ đội ({count})',
    'report.status.noTeamAssigned': 'Chưa gán tổ đội',
    'report.status.none': 'Không có',
    'report.action.backToDashboard': 'Quay lại Dashboard Tổng quan',
    'report.section.explorerAria': 'Khám phá phạm vi báo cáo KPI',
    'report.section.explorerTitle': 'Khám phá phạm vi báo cáo',
    'report.section.explorerDesc': 'Đổi lát cắt theo nhân viên hoặc tổ đội, tinh chỉnh cột hiển thị và xuất đúng phần dữ liệu đang cần kiểm tra.',
    'report.section.notesTitle': 'Ghi chú báo cáo KPI',
    'report.section.notesDesc': 'Giữ lại các quy tắc tính điểm và lưu ý export ở cuối workspace để phần đọc insight không bị chìm giữa nội dung vận hành.',
    'report.notes.kpiCalculation': 'Điểm KPI được tính tự động dựa trên quy tắc trong mục "Quy tắc KPI". Khi bạn import tờ khai hợp lệ từ Excel, hệ thống sẽ áp dụng quy tắc hiện hành để tính điểm cho từng bản ghi và cộng dồn theo nhân viên, tổ đội.',
    'report.notes.excludedLicenses': 'Các loại giấy phép bị loại trừ khỏi việc tính điểm: {codes}. Bạn có thể điều chỉnh danh sách này trong phần cấu hình quy tắc.',
    'report.notes.printExport': 'Để in báo cáo, hãy chọn phạm vi thời gian và chế độ xem mong muốn, sau đó sử dụng tổ hợp phím {shortcut} (hoặc Command+P trên macOS). Khi cần lưu trữ hoặc chia sẻ, sử dụng nút "Xuất Excel" để tải file theo template chứa bảng tổng hợp và bảng chi tiết tương ứng.',

    // Data Health Dashboard
    'health.date.unknown': 'Không xác định',
    'health.title': 'Tình trạng hệ thống',
    'health.status.online': 'Hoạt động',
    'health.status.degraded': 'Giảm hiệu năng',
    'health.status.offline': 'Ngừng hoạt động',

    // HQ Agency Manager
    'hq.error.load': 'Không thể tải danh sách Đại lý HQ. Vui lòng thử lại.',
    'hq.title': 'Quản lý Đại lý HQ',
    'hq.add': 'Thêm đại lý',
    'hq.import': 'Import Excel',
    'hq.export': 'Xuất Excel',
    'hq.save': 'Lưu thay đổi',
    'hq.search': 'Tìm kiếm đại lý...',
    'hq.filter.all': 'Tất cả',
    'hq.filter.active': 'Hoạt động',
    'hq.filter.inactive': 'Ngừng',
    'hq.table.mst': 'MST',
    'hq.table.name': 'Tên đại lý',
    'hq.table.agency': 'Chi nhánh',
    'hq.table.status': 'Trạng thái',
    'hq.table.actions': 'Thao tác',
    'hq.status.active': 'Hoạt động',
    'hq.status.inactive': 'Ngừng hoạt động',
    'hq.edit': 'Chỉnh sửa',
    'hq.delete': 'Xóa',
    'hq.confirmDelete': 'Xác nhận xóa đại lý này?',
    'hq.empty': 'Không có đại lý nào',

    // KPI Calculator (Shell)
    'shell.loading': 'Đang tải {module}',
    'shell.loadingDesc': 'Shell đang khởi tạo module và giữ nguyên ngữ cảnh điều hướng hiện tại.',
    'shell.error.title': 'Không thể hiển thị {module}',
    'shell.error.desc': 'Bạn có thể thử hiển thị lại module này hoặc chuyển sang tab khác để tiếp tục công việc.',

    // MST Assignment
    'mst.title': 'Phân công MST',
    'mst.add': 'Thêm phân công',
    'mst.import': 'Import Excel',
    'mst.export': 'Xuất Excel',
    'mst.search': 'Tìm MST, tên công ty...',
    'mst.filter.staff': 'Lọc theo nhân viên',
    'mst.filter.status': 'Trạng thái',
    'mst.table.mst': 'MST',
    'mst.table.company': 'Tên công ty',
    'mst.table.staff': 'Nhân viên phụ trách',
    'mst.table.team': 'Tổ đội',
    'mst.table.status': 'Trạng thái',
    'mst.table.updated': 'Cập nhật',
    'mst.status.active': 'Đang phụ trách',
    'mst.status.inactive': 'Đã chuyển',
    'mst.empty': 'Không có phân công nào',
    'mst.history.title': 'Lịch sử thay đổi',
    'mst.history.empty': 'Chưa có lịch sử',

    // Rules Editor
    'rules.error.formatHistory': 'Không thể định dạng thời gian lịch sử quy tắc',
    'rules.title': 'Quản lý quy tắc KPI',
    'rules.add': 'Thêm quy tắc',
    'rules.save': 'Lưu quy tắc',
    'rules.apply': 'Áp dụng ngay',
    'rules.simulate': 'Mô phỏng',
    'rules.test': 'Kiểm thử',
    'rules.history': 'Lịch sử',
    'rules.name': 'Tên quy tắc',
    'rules.version': 'Phiên bản',
    'rules.status': 'Trạng thái',
    'rules.default': 'Mặc định',
    'rules.active': 'Đang áp dụng',
    'rules.inactive': 'Không áp dụng',
    'rules.license': 'Giấy phép',
    'rules.points': 'Điểm',
    'rules.exclude': 'Loại trừ',
    'rules.include': 'Bao gồm',
    'rules.confirmDelete': 'Xác nhận xóa quy tắc này?',
    'rules.empty': 'Chưa có quy tắc nào',

    // Support Center
    'support.title': 'Trung tâm hỗ trợ',
    'support.feedback': 'Góp ý',
    'support.training': 'Đào tạo',
    'support.docs': 'Tài liệu',
    'support.contact': 'Liên hệ',
    'support.rating': 'Đánh giá',
    'support.message': 'Nội dung góp ý',
    'support.send': 'Gửi góp ý',
    'support.thanks': 'Cảm ơn bạn đã góp ý!',
    'support.category': 'Danh mục',
    'support.contactPlaceholder': 'Email hoặc số điện thoại (tùy chọn)',
    'support.error.saveProgress': 'Không thể lưu tiến độ đào tạo vào localStorage',
    'support.error.loadResources': 'Không thể tải tài liệu đào tạo',
    'support.training.duration': 'Thời lượng',
    'support.training.format': 'Định dạng',
    'support.training.tags': 'Từ khóa',
    'support.training.openDoc': 'Mở tài liệu',
    'support.training.markComplete': 'Đánh dấu đã hoàn thành',
    'support.training.markIncomplete': 'Đánh dấu chưa hoàn thành',
    'support.training.completedAt': 'Hoàn thành lúc',

    // Data Importer
    'import.title': 'Import dữ liệu',
    'import.upload': 'Tải file lên',
    'import.dropzone': 'Kéo thả file vào đây hoặc click để chọn',
    'import.preview': 'Xem trước',
    'import.import': 'Import',
    'import.processing': 'Đang xử lý...',
    'import.success': 'Import thành công',
    'import.error': 'Import thất bại',
    'import.duplicate': 'Phát hiện trùng lặp',
    'import.review': 'Xem xét',
    'import.skip': 'Bỏ qua',
    'import.replace': 'Thay thế',
    'import.merge': 'Gộp',
    'import.columnMapping': 'Ánh xạ cột',
    'import.required': 'Bắt buộc',
    'import.optional': 'Tùy chọn',
    'import.stage.upload': 'Tải lên',
    'import.stage.preview': 'Xem trước',
    'import.stage.import': 'Import',
    'import.stage.done': 'Hoàn tất',
    'import.noPermission.title': 'Bạn chưa được cấp quyền tải file Import Data.',
    'import.noPermission.desc': 'Liên hệ quản lý hoặc quản trị viên để bật quyền {permission}. Nếu cần xử lý gấp, hãy gửi file cho quản trị viên để họ hỗ trợ import thay.',
    'import.readonly.view': 'Bạn đang ở chế độ chỉ xem. Đăng nhập bằng tài khoản được cấp quyền để import, chỉnh sửa và lưu dữ liệu tờ khai.',
    'import.readonly.alerts': 'Bạn có thể rà soát và đánh dấu các tờ khai thiếu thông tin nhưng không thể chỉnh sửa dữ liệu tờ khai.',
    'import.step.source.title': '1. Nạp nguồn',
    'import.step.source.desc': 'Chuẩn bị nguồn dữ liệu bằng file XLSX hoặc đồng bộ ECUS trước khi chuyển sang bước rà soát.',
    'import.step.review.title': '2. Rà soát dữ liệu',
    'import.step.review.desc.preview': 'Kiểm tra dữ liệu xem trước, xử lý bộ lọc và quyết định có import vào workspace hay không.',
    'import.step.review.desc.sync': 'Kiểm tra dữ liệu xem trước từ ECUS, áp bộ lọc rà soát, rồi quyết định có chạy đồng bộ vào workspace hay không.',
    'import.step.review.desc.workspace': 'Điều chỉnh bộ lọc và cách hiển thị để rà soát workspace trước khi chốt thay đổi.',
    'import.step.save.title': '3. Lưu và theo dõi',
    'import.step.save.desc.preview': 'Sau khi import, dữ liệu sẽ chuyển sang workspace đã lưu để tiếp tục theo dõi và xử lý hậu kiểm.',
    'import.step.save.desc.workspace': 'Chốt thay đổi, theo dõi cảnh báo sau đồng bộ, và tiếp tục giám sát dữ liệu đã lưu.',
    'import.loading.source': 'Đang tải khối nạp nguồn dữ liệu...',
    'import.loading.review': 'Đang tải khối rà soát dữ liệu...',
    'import.loading.save': 'Đang tải khối lưu và theo dõi...',
    'import.afterImport.note': 'Import xong, toàn bộ workspace đã lưu và bề mặt theo dõi cảnh báo sẽ xuất hiện ở bước này.',

    // Dashboard Landing
    'dashboard.title': 'Tổng quan KPI',
    'dashboard.ariaLabel': 'Dashboard tổng quan KPI',
    'dashboard.overview': 'Tổng quan KPI',
    'dashboard.guestMode': 'Chế độ khách',
    'dashboard.infoTooltip': 'Điểm vào ưu tiên để kiểm tra sức khỏe vận hành.',
    'dashboard.currentPeriod': 'Kỳ hiện tại: {from} — {to}',
    'dashboard.refresh': 'Làm mới',
    'dashboard.loading': 'Đang tải dữ liệu KPI...',
    'dashboard.quickActions': 'Hành động nhanh',
    'dashboard.summary.totalDeclarations': 'Tổng tờ khai',
    'dashboard.summary.importExport': 'Nhập: {importCount} • Xuất: {exportCount}',
    'dashboard.summary.totalKpiPoints': 'Tổng điểm KPI',
    'dashboard.summary.includeTypeLicense': 'Bao gồm điểm loại hình và giấy phép',
    'dashboard.summary.adjustmentPoints': 'Điểm KPI +/- bổ sung',
    'dashboard.summary.approvedPending': 'Đã duyệt: {approved} • Chờ duyệt: {pending}',
    'dashboard.summary.companyCount': 'Số công ty quản lý',
    'dashboard.summary.currentAllocation': 'Trong phân bổ tổ đội/nhân viên hiện tại',
    'dashboard.error.title': 'Lỗi dữ liệu KPI',
    'dashboard.empty.teamData.title': 'Chưa có dữ liệu phân quyền / tổ đội',
    'dashboard.empty.teamData.description': 'Không tìm thấy đủ dữ liệu tờ khai để vẽ biểu đồ phân bổ tổ đội.',
    'dashboard.quickAction.openReport': 'Mở báo cáo KPI',
    'dashboard.quickAction.openReportDetail': 'Xem insight chi tiết, nhân viên, tổ đội và lịch xuất báo cáo',

    // App Shell Frame
    'shell.defaultTabLabel': 'Bảng điều hành KPI',
    'shell.defaultDescription': 'Chọn một module để bắt đầu thao tác.',
    'shell.nav.ariaLabel': 'Điều hướng ứng dụng',
    'shell.brand.eyebrow': 'Hệ thống Điều hành',
    'shell.brand.infoTooltip': 'Điều hướng theo domain để giữ shell gọn, rõ ngữ cảnh và giảm thời gian tìm đúng workflow.',
    'shell.compact.ariaLabel': 'Tổng quan compact shell',
    'shell.compact.defaultSection': 'Điều hướng',
    'shell.hero.contextAriaLabel': 'Ngữ cảnh hiện tại',
    'shell.hero.userLabel': 'Người dùng {username}',
    'shell.hero.commandCenterAriaLabel': 'Mở Command Center (Ctrl+K)',
    'shell.hero.searchPlaceholder': 'Tìm kiếm...',
    'shell.error.description': 'Đã xảy ra lỗi khi hiển thị nội dung. Bạn có thể thử hiển thị lại hoặc chuyển sang tab khác.',
    'shell.background.ariaLabel': 'Trạng thái tác vụ nền',
    'shell.background.activeCount': 'Đang xử lý {count} tác vụ nền',

    // Destructive action confirmation (Req 4.3)
    'destructive.delete.title': 'Xác nhận xóa',
    'destructive.delete.confirm': 'Xóa',
    'destructive.overwrite.title': 'Xác nhận ghi đè',
    'destructive.overwrite.confirm': 'Ghi đè',
    'destructive.reset.title': 'Xác nhận đặt lại',
    'destructive.reset.confirm': 'Đặt lại',

    // Unsaved changes navigation guard (Req 5.1)
    'unsaved.title': 'Thay đổi chưa được lưu',
    'unsaved.message': 'Bạn có thay đổi chưa được lưu. Nếu rời đi, các thay đổi này sẽ bị mất. Bạn có chắc chắn muốn tiếp tục?',
    'unsaved.confirm': 'Rời đi',

    // MST & HQ container permission banners
    'mstHq.noPermission.title': 'Không có quyền truy cập',
    'mstHq.noPermission.desc': 'Bạn không có quyền quản lý MST và Đại lý HQ.',
    'mstHq.readonly.mst': 'Chế độ xem MST',
    'mstHq.readonly.mstDesc': 'Bạn chỉ có thể xem thông tin gán MST, không thể chỉnh sửa.',
    'mstHq.readonly.hq': 'Chế độ xem Đại lý HQ',
    'mstHq.readonly.hqDesc': 'Bạn chỉ có thể xem thông tin đại lý HQ, không thể chỉnh sửa.',
    'mstHq.history.comingSoon': 'Lịch sử thay đổi MST và Đại lý HQ sẽ hiển thị tại đây.',

    // Login
    'login.title': 'Đăng nhập hệ thống KPI',
    'login.username': 'Tài khoản',
    'login.password': 'Mật khẩu',
    'login.submit': 'Đăng nhập',
    'login.submitting': 'Đang đăng nhập...',
    'login.cancel': 'Hủy',
    'login.error': 'Không đăng nhập được',
    'login.contactAdmin': 'Liên hệ quản trị viên để được cấp tài khoản.',

    // Change Password
    'changePassword.title': 'Đổi mật khẩu',
    'changePassword.currentPassword': 'Mật khẩu hiện tại',
    'changePassword.newPassword': 'Mật khẩu mới',
    'changePassword.confirmPassword': 'Xác nhận mật khẩu mới',
    'changePassword.cancel': 'Hủy',
    'changePassword.update': 'Cập nhật',
    'changePassword.updating': 'Đang xử lý...',
    'changePassword.invalidSession': 'Phiên đăng nhập không hợp lệ',
    'changePassword.passwordMismatch': 'Xác nhận mật khẩu không khớp',
    'changePassword.success': 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại nếu được yêu cầu.',
    'changePassword.error': 'Không thể đổi mật khẩu',

    // Command Center
    'command.noResults': 'Không tìm thấy kết quả phù hợp.',
    'command.noResultsHint': 'Thử từ khóa khác hoặc quay về các thao tác được dùng nhiều bên dưới.',
    'command.searchPlaceholder': 'Tìm lệnh... (Ctrl+K)',
    'command.searchAria': 'Tìm kiếm lệnh',

    // Theme Toggle
    'theme.system': 'Theo hệ thống',
    'theme.systemDesc': 'Tự điều chỉnh theo thiết lập của Windows/macOS',
    'theme.light': 'Giao diện sáng',
    'theme.lightDesc': 'Nền sáng, phù hợp văn phòng, dễ in ấn',
    'theme.dark': 'Giao diện tối',
    'theme.darkDesc': 'Giảm chói mắt khi làm việc ban đêm',
    'theme.highContrast': 'Tương phản cao',
    'theme.highContrastDesc': 'Độ tương phản đậm, hỗ trợ người suy giảm thị lực',
    'theme.ariaLabel': 'Thay đổi theme giao diện',
    'theme.chooseStyle': 'Chọn phong cách hiển thị',
    'theme.brandPalette': 'Bảng màu thương hiệu',
    'theme.active': 'Đang dùng',

    // App Shell
    'app.skipToContent': 'Bỏ qua tới nội dung chính',
    'app.greeting': 'Xin chào, {name} ({role})',
    'app.guestNotice': 'Đang xem với quyền hạn giới hạn (khách).',
    'app.changePassword': 'Đổi mật khẩu',
    'app.logout': 'Đăng xuất',
    'app.adminLogin': 'Đăng nhập quản trị',
    'app.loadingDashboard': 'Đang tải dashboard...',

    // Export Audit Report
    'export.title': 'Lịch Sử Xuất Dữ Liệu',
    'export.description': 'Kiểm soát quy trình tải file, xuất dữ liệu và theo dõi truy cập hệ thống báo cáo.',
    'export.filter.fromDate': 'Từ ngày',
    'export.filter.toDate': 'Đến ngày',
    'export.filter.reportType': 'Loại báo cáo',
    'export.filter.allReports': 'Tất cả báo cáo',
    'export.filter.advancedSearch': 'Tìm kiếm nâng cao',
    'export.filter.searchPlaceholder': 'Tra cứu tài khoản, IP, hoặc mã yêu cầu...',
    'export.filter.submit': 'Lọc Dữ Liệu',
    'export.filter.reset': 'Mặc định',
    'export.metrics.downloadStats': 'Thống kê tải file',
    'export.metrics.latest': 'Mới nhất:',
    'export.metrics.total': 'Tổng',
    'export.metrics.tabAccess': 'Tab truy cập',
    'export.metrics.reportTypes': 'Loại Báo Cáo',
    'export.metrics.noReportTypes': 'Chưa có phân loại mẫu.',
    'export.metrics.topUsers': 'User Tích Cực',
    'export.metrics.noTopUsers': 'Chưa có dữ liệu account.',
    'export.table.title': 'Bản Ghi Giao Dịch',
    'export.table.showing': 'Hiển thị {count} / {total} bản ghi mới nhất.',
    'export.table.empty': 'Danh sách trống',
    'export.table.header.version': 'Phiên bản / Yêu cầu',
    'export.table.header.account': 'Tài khoản thao tác',
    'export.table.header.report': 'Báo cáo',
    'export.table.header.action': 'Hành động',
    'export.table.noResults': 'Chưa tìm thấy lịch sử nào ở bộ lọc hiện tại.',
    'export.table.unknownFile': 'Không rõ tên',
    'export.table.viewParams': 'Xem tham số',
    'export.table.none': 'Không có',
    'export.pagination.page': 'Trang {page} / {total}',
    'export.realtime.title': 'Truy cập Real-time',
    'export.realtime.desc': 'Log xem tab gần nhất',
    'export.realtime.noTraffic': 'Chưa có traffic.',
    'export.realtime.justNow': 'Vừa xong',
    'export.accessFilter.from': 'Từ {value}',
    'export.accessFilter.to': 'Đến {value}',
    'export.accessFilter.kind': 'Loại: {value}',
    'export.accessFilter.keyword': 'Từ khóa: {value}',
    'export.accessFilter.page': 'Trang {value}',
    'export.error.loadFailed': 'Không thể tải lịch sử export.',
    'export.error.loadFailedHttp': 'Không thể tải lịch sử export (HTTP {status}).',

    // MST Assignment (extended)
    'mst.readonlyWarning': 'Bạn đang xem bảng gán MST ở chế độ chỉ xem. Đăng nhập bằng tài khoản quản trị hoặc được cấp quyền để import, chỉnh sửa và lưu thay đổi.',
    'mst.leadViewBadge': 'Chế độ Lead-view',
    'mst.recordCount': '{count} bản ghi',
    'mst.fileLabel': 'File: {name}',
    'mst.groupByMstLocked': 'Gom theo MST (khóa bởi lead-view)',
    'mst.groupByMst': 'Gom theo MST',
    'mst.quickSearchLabel': 'Tìm nhanh MST hoặc công ty',
    'mst.quickSearchPlaceholder': 'Tìm nhanh (MST / Công ty)',
    'mst.export.xlsxFiltered': 'XLSX (lọc)',
    'mst.export.csvFiltered': 'CSV (lọc)',
    'mst.export.xlsxAll': 'XLSX (tất cả)',
    'mst.export.csvAll': 'CSV (tất cả)',
    'mst.save': 'Lưu',
    'mst.chooseFile': 'Chọn file XLSX',
    'mst.importXlsx': 'Import XLSX',
    'mst.closeAddForm': 'Đóng thêm mới',
    'mst.addNew': 'Thêm mới',
    'mst.applyFromDate': 'Áp dụng từ ngày',
    'mst.readonlyDescription': 'Xem nhanh danh sách MST, tìm kiếm, gom theo MST và xuất dữ liệu hiện tại.',
    'mst.applyFromHint': '* Thời gian "Áp dụng từ ngày" chỉ tác động vào tờ khai mới kể từ mốc này.',

    // AccountManager.tsx — additional keys
    'account.createSuccessAlert': 'Đã tạo tài khoản mới.',
    'account.staffUpdateSuccess': 'Đã cập nhật nhân viên gắn với tài khoản.',
    'account.resetPasswordPrompt': 'Nhập mật khẩu mới cho {username} (>={min} ký tự):',
    'account.resetPasswordSuccess': 'Đã đặt lại mật khẩu cho {username}.',
    'account.validation.confirmDeleteText': 'Vui lòng nhập chính xác tên tài khoản để xác nhận xoá.',
    'account.noTeamData': 'Chưa có dữ liệu tổ đội',
    'account.linkedWith': 'Đang gắn với {name}',
    'account.staffNotInList': 'Nhân viên này không còn trong danh sách KPI',
    'account.noStaffLinked': 'Chưa gắn nhân viên KPI',
    'account.saving': 'Đang lưu thay đổi…',
    'account.noPermissionConfig': 'Chưa cấu hình quyền',
    'account.noPermissionGranted': 'Chưa cấp quyền nào',
    'account.permissionGrantedCount': '{enabled}/{total} quyền được cấp',
    'account.permissionList': 'Danh sách quyền',
    'account.resetPasswordBtn': 'Đặt lại mật khẩu',
    'account.deleteAccountBtn': 'Xóa tài khoản',
    'account.emptyTitle': 'Chưa có tài khoản nào.',
    'account.emptyDescription': 'Sử dụng biểu mẫu phía trên để tạo tài khoản đầu tiên.',
    'account.noSearchResults': 'Không tìm thấy tài khoản phù hợp với từ khóa hiện tại.',
    'account.auditNote': 'Mọi thao tác đều được ghi nhận trong màn hình Giám sát.',
    'account.listTitle': 'Danh sách tài khoản',
    'account.listCount': '{visible}/{total} hiển thị',
    'account.listDescription': 'Theo dõi quyền truy cập và trạng thái gắn nhân viên.',
    'account.listAriaLabel': 'Danh sách tài khoản KPI',
    'account.listCaption': 'Danh sách {visible} trên {total} tài khoản sau khi lọc.',
    'account.staffAriaLabel': 'Nhân viên KPI cho {username}',

    // Table columns — additional
    'table.column.fullName': 'Họ tên',

    // Error messages — additional
    'error.updateRole': 'Không thể cập nhật vai trò',

    // TeamManager.tsx — additional keys
    'team.exportExcelError': 'Không thể xuất file Excel lúc này.',
    'team.memberExists': 'Team hiện đã có thành viên này.',
    'team.removeConfirm': 'Xóa {name} khỏi {team}?',
    'team.duplicateMemberName': 'Team đã có thành viên với tên tương tự.',
    'team.noSavePermission': 'Bạn không có quyền lưu thay đổi tổ đội.',
    'team.auditDetail': 'Cập nhật tổ đội từ giao diện',
    'team.auditSyncMST': 'Đồng bộ tổ đội sang bảng MST',
    'team.saveSyncSuccess': 'Đã lưu tổ đội và đồng bộ dữ liệu MST thành công.',
    'team.saveSuccess': 'Đã lưu tổ đội thành công.',
    'team.saveError': 'Không thể lưu tổ đội. Kiểm tra lại dữ liệu hoặc thử lại sau.',
    'team.readOnlyBanner': 'Bạn đang xem quản lý tổ đội ở chế độ chỉ xem. Đăng nhập bằng tài khoản quản trị hoặc được phân quyền để thêm, sửa hoặc điều chuyển thành viên.',
    'team.description': 'Quản lý danh sách tổ đội để đồng bộ với dữ liệu gán MST và báo cáo KPI. Chọn một team để xem thành viên, doanh nghiệp phụ trách và điều chỉnh.',
    'team.emptyTitle': 'Chưa có tổ đội nào',
    'team.emptyDescription': 'Hãy tạo tổ đội đầu tiên để bắt đầu quản lý.',
    'team.teamStats': '{members} thành viên · {companies} doanh nghiệp',
    'team.noDataMessage': 'Chưa có dữ liệu tổ đội để hiển thị. Hãy thêm thành viên cho một team.',
  },
};



let currentLocale = 'vi';

/**
 * Get translation for a key
 * @param {string} key - Translation key (dot notation)
 * @param {object} params - Replacement parameters
 * @returns {string} Translated string or key if not found
 */
export function t(key, params = {}) {
  const locale = translations[currentLocale];

  // Fast path: flat dotted key lookup (translations stored as 'a.b.c': 'value')
  if (locale && typeof locale === 'object' && key in locale && typeof locale[key] === 'string') {
    return locale[key].replace(/\{(\w+)\}/g, (match, paramKey) => {
      return params[paramKey] !== undefined ? String(params[paramKey]) : match;
    });
  }

  // Slow path: nested key walk (translations stored as { a: { b: { c: 'value' } } })
  const keys = key.split('.');
  let value = locale;

  for (const k of keys) {
    if (value && typeof value === 'object' && k in value) {
      value = value[k];
    } else {
      return key; // Return key as fallback
    }
  }

  if (typeof value !== 'string') {
    return key;
  }

  // Replace parameters {key} with values
  return value.replace(/\{(\w+)\}/g, (match, paramKey) => {
    return params[paramKey] !== undefined ? String(params[paramKey]) : match;
  });
}

/**
 * Set current locale
 * @param {string} locale - Locale code (e.g., 'vi', 'en')
 */
export function setLocale(locale) {
  if (locale in translations) {
    currentLocale = locale;
  }
}

/**
 * Get current locale
 * @returns {string} Current locale code
 */
export function getLocale() {
  return currentLocale;
}

/**
 * Add or extend translations for a locale
 * @param {string} locale - Locale code
 * @param {object} newTranslations - Translations object to merge
 */
export function addTranslations(locale, newTranslations) {
  if (!translations[locale]) {
    translations[locale] = {};
  }
  Object.assign(translations[locale], newTranslations);
}
