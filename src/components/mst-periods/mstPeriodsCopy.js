// Mọi câu tiếng Việt của tab Gán MST (design 6.4). Placeholder giữ nguyên dạng `{n}`, `{mst}`...;
// điền qua `fillCopyTemplate` hoặc hàm riêng cho mẫu có hai placeholder cùng tên.

const deepFreeze = (value) => {
  if (value && typeof value === "object") {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    Object.freeze(value);
  }
  return value;
};

export const MST_PERIODS_COPY = deepFreeze({
  strip: {
    all: "Tất cả",
    pending: "Chờ gán",
    review: "Cần kiểm tra",
    not_required: "Không cần gán",
    partial: "Thiếu người",
    expired: "Hết giai đoạn",
    conflict: "Xung đột",
    unassignedDeclarations: "Tờ khai chưa có người phụ trách",
    buttonName: "Lọc: {label}, {n} MST",
  },
  search: {
    placeholder: "Tìm MST, công ty, nhân viên",
  },
  toolbar: {
    filters: "Bộ lọc",
    display: "Hiển thị",
    tools: "Công cụ",
    addMst: "Thêm MST",
  },
  filters: {
    staff: "Nhân viên",
    team: "Tổ",
    origin: "Nguồn",
    originValues: {
      import: "Tự thêm từ import",
      manual: "Thêm tay",
    },
    changedWithin: "Thay đổi trong",
    changedValues: {
      7: "7 ngày",
      30: "30 ngày",
    },
    all: "Tất cả",
  },
  display: {
    pageSizeLabel: "Dòng mỗi trang",
    rowsOption: "{n} dòng",
  },
  footer: {
    total: "{n} MST",
    perPage: "{n} dòng mỗi trang",
    prev: "Trước",
    next: "Sau",
    pageOf: "Trang {page}/{pages}",
  },
  agency: {
    empty: "Chưa có đại lý",
  },
  bulkBar: {
    selected: "Đã chọn {n} MST",
    assign: "Gán nhân viên",
    clear: "Bỏ chọn",
  },
  rowActions: {
    assign: "Gán cho MST",
    handover: "Chuyển giao",
    profile: "Xem hồ sơ",
  },
  selection: {
    row: "Chọn {mst}",
    all: "Chọn tất cả",
  },
  columns: {
    mst: "MST",
    company: "Công ty",
    personImport: "Phụ trách nhập",
    personExport: "Phụ trách xuất",
    team: "Tổ",
    state: "Trạng thái",
    effectiveFrom: "Áp dụng từ",
    period: "Giai đoạn",
    declarations: "Tờ khai",
    agency: "Bên thuê / đại lý",
    actions: "Thao tác",
  },
  declarationsCell: {
    total: "{total}",
    unassigned: "{n} chưa gán",
  },
  states: {
    assigned: "Đã gán",
    pending: "Chờ gán",
    review: "Cần kiểm tra",
    not_required: "Không cần gán",
    partialImport: "Thiếu người nhập",
    partialExport: "Thiếu người xuất",
    expired: "Hết giai đoạn",
    conflict: "Xung đột",
  },
  notice: {
    unknownTaxCodes: "{n} MST trong tờ khai chưa có trong danh sách.",
    scan: "Quét MST từ tờ khai",
  },
  empty: {
    title: "Chưa có MST nào.",
    action: "Thêm MST",
    filteredTitle: "Không có MST khớp bộ lọc.",
    filteredAction: "Xóa bộ lọc",
  },
  loading: "Đang tải…",
  error: {
    text: "Không tải được danh sách gán MST. Kiểm tra mạng rồi bấm Tải lại.",
    retry: "Tải lại",
  },
  panel: {
    serviceOnly: "MST chỉ làm dịch vụ và chưa có tờ khai.",
    serviceReview: "MST chỉ làm dịch vụ nhưng đã có tờ khai. Kiểm tra tờ khai và phạm vi công việc trước khi phân công.",
    viewDeclarations: "Tìm tờ khai theo MST",
    sections: {
      periods: "Giai đoạn",
      history: "Lịch sử thay đổi",
    },
    range: {
      pattern: "{from} → {to}",
      fromStart: "Từ đầu",
      toNow: "nay",
    },
    gap: "Không có người phụ trách: {range}, {n} tờ khai",
    periodLines: {
      importPerson: "Nhập: {name}",
      exportPerson: "Xuất: {name}",
      team: "Tổ: {team}",
      declarations: "{n} tờ khai",
      unassigned: "{n} chưa gán",
      empty: "—",
    },
    actions: {
      handover: "Chuyển giao",
      edit: "Sửa giai đoạn",
      end: "Kết thúc giai đoạn",
      delete: "Xóa giai đoạn",
      reapply: "Áp dụng lại cho tờ khai",
    },
    history: {
      emptyValue: "trống",
      changeLine: "{label} đổi từ {from} thành {to}",
      originLine: "{label}: {value}",
      periodSuffix: "(giai đoạn {range})",
    },
    error: {
      text: "Không tải được chi tiết MST. Kiểm tra mạng rồi bấm Tải lại.",
      retry: "Tải lại",
    },
    agency: {
      title: "Đại lý HQ (KPI)",
      bindingCompany: "Công ty: {company}",
      suggestedCompany: "Công ty trong tờ khai: {company}",
      assign: "Gán đại lý…",
    },
    close: "Đóng",
  },
  agencyMultiSelect: {
    placeholder: "Chọn đại lý…",
    selectedCount: "{n} đại lý đã chọn",
    removeChip: "Bỏ {label}",
    searchPlaceholder: "Tìm đại lý",
    searchAriaLabel: "Tìm đại lý trong danh mục",
    empty: "Không có đại lý phù hợp.",
    loading: "Đang tải danh mục đại lý…",
    loadError: "Không tải được danh mục đại lý.",
    addLink: "Thêm tên đại lý HQ trong Đối tác dịch vụ",
  },
  assignDialog: {
    titles: {
      add: "Thêm MST",
      assign: "Gán nhân viên cho {n} MST",
      handover: "Chuyển giao MST {mst}",
      agency: "Gán đại lý cho MST {mst}",
    },
    fields: {
      mst: "MST",
      company: "Tên công ty",
      personImport: "Phụ trách nhập",
      personExport: "Phụ trách xuất",
      effectiveFrom: "Áp dụng từ",
      agency: "Đại lý",
      dateInput: "Ngày áp dụng",
    },
    sections: {
      persons: "Nhân viên phụ trách",
      agency: "Đại lý HQ",
      required: "(bắt buộc)",
      optional: "(không bắt buộc)",
    },
    agencyHint: "gợi ý từ tờ khai",
    agencyNote: "MST hết trạng thái \"Chờ gán\" khi đã có nhân viên. Có thể để trống đại lý và bổ sung sau.",
    agencyOnlyNote: "Phần nhân viên phụ trách không thay đổi.",
    mstExistsWarning: "MST này đã có trong danh sách. Kiểm tra lại mã, hoặc mở MST hiện có để xem và chỉnh sửa.",
    mstExistsAction: "Xem MST hiện có",
    staffEmptyActionLabel: "Thêm nhân viên trong Quản lý tổ đội",
    fromChoices: {
      beginning: "Từ đầu",
      firstDeclaration: "Từ tờ khai đầu tiên {date}",
      pickDate: "Chọn ngày",
    },
    handoverNote: "Giai đoạn hiện tại ({names}) kết thúc ngày {date}. Giai đoạn mới bắt đầu ngày {date}.",
    retryAgency: "Thử lại phần đại lý",
    cancel: "Hủy",
    saving: "Đang lưu…",
    errors: {
      invalidMst: "Nhập MST gồm 10, 12 hoặc 13 chữ số.",
      fromRequired: "Chọn ngày bắt đầu áp dụng.",
      agencyRequired: "Chọn đại lý hoặc bấm Hủy.",
      unknownSuggestedAgency: "Tờ khai ghi đại lý \"{name}\" — chưa có trong danh mục.",
      refusalsHeading: "Không gán được {n} MST",
    },
  },
  editPeriodDialog: {
    title: "Sửa giai đoạn",
    effectiveFrom: "Áp dụng từ",
    effectiveTo: "Đến hết ngày",
    emptyEnd: "Để trống nếu giai đoạn đang chạy.",
  },
  endPeriodDialog: {
    title: "Kết thúc giai đoạn",
    endDate: "Ngày kết thúc",
  },
  saveButtons: {
    add: "Thêm MST",
    assign: "Gán nhân viên",
    handover: "Chuyển giao",
    agency: "Lưu đại lý",
    agencyRemove: "Gỡ đại lý",
    editPeriod: "Lưu giai đoạn",
    endPeriod: "Kết thúc giai đoạn",
  },
  toasts: {
    added: "Đã thêm MST {mst}",
    assigned: "Đã gán nhân viên cho {n} MST",
    handedOver: "Đã chuyển giao MST {mst}",
    agencySaved: "Đã lưu đại lý cho MST {mst}",
    agencyRemoved: "Đã gỡ đại lý của MST {mst}",
    periodSaved: "Đã lưu giai đoạn",
    periodEnded: "Đã kết thúc giai đoạn",
    periodDeleted: "Đã xóa giai đoạn",
  },
  deleteConfirm: {
    text: "Xóa giai đoạn {range} của MST {mst}? Lịch sử thay đổi vẫn được giữ.",
    confirm: "Xóa giai đoạn",
  },
  reapply: {
    title: "Áp dụng lại cho tờ khai",
    periodLabel: "Giai đoạn áp dụng",
    willChange: "{n} tờ khai đang ghi người phụ trách khác với giai đoạn.",
    skipped: "Không đổi: {a} đã duyệt, {b} đã sửa tay, {c} ngoài giai đoạn.",
    skippedWithOperator: "Không đổi: {a} đã duyệt, {b} đã sửa tay, {c} ngoài giai đoạn, {d} làm hộ đã chốt.",
    columns: {
      declaration: "Số tờ khai",
      date: "Ngày",
      current: "Đang ghi",
      next: "Sẽ đổi thành",
    },
    apply: "Áp dụng lại cho {n} tờ khai",
    applying: "Đang áp dụng…",
    keep: "Để nguyên",
    toast: "Đã áp dụng lại cho {n} tờ khai",
    nothingToDo: "Tờ khai đã khớp với giai đoạn.",
    nothingChanged: "Chưa có tờ khai nào được đổi.",
    overrideManual: "Ghi đè cả {n} tờ khai đã sửa tay",
    overrideManualHint: "Tờ khai đã duyệt luôn được giữ nguyên.",
    editedByHand: "đã sửa tay",
    stale: "Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi áp dụng.",
  },
  tools: {
    importExcel: "Nhập danh sách từ Excel",
    exportExcelFiltered: "Xuất Excel (đang lọc)",
    exportExcelAll: "Xuất Excel (tất cả)",
    exportCsvFiltered: "Xuất CSV (đang lọc)",
    exportCsvAll: "Xuất CSV (tất cả)",
    scan: "Quét MST từ tờ khai",
    exportEmpty: "Không có dữ liệu để xuất báo cáo.",
    exportError: "Không thể xuất báo cáo lúc này.",
  },
  scan: {
    confirm: "Thêm {n} MST có trong tờ khai vào danh sách chờ gán?",
    confirmButton: "Thêm {n} MST",
    toast: "Đã thêm {n} MST vào danh sách chờ gán",
    none: "Mọi MST trong tờ khai đã có trong danh sách.",
  },
  importErrors: {
    badDate: "Dòng {line}: không đọc được ngày \"{text}\"",
    usDate: "Dòng {line}: không đọc được ngày \"{text}\" theo kiểu ngày/tháng/năm. Nếu đây là kiểu Mỹ (tháng trước ngày), hãy viết lại là \"{fixed}\".",
    endBeforeStart: "Dòng {line}: ngày kết thúc trước ngày bắt đầu",
    missingMst: "Dòng {line}: thiếu MST",
    invalidMst: "Dòng {line}: MST \"{text}\" không hợp lệ (cần 10, 12 hoặc 13 chữ số)",
    noTaxCodeMst: "Dòng {line}: \"{text}\" là mã Không có MST, không đăng ký được",
    refused: "Dòng {line}: {reason}",
    unknownAgency: "Dòng {line}: không tìm thấy đại lý \"{text}\" trong danh mục",
    heading: "{n} dòng không nhập được",
    saveValid: "Tiếp tục với {n} dòng hợp lệ",
    saveAll: "Nhập {n} dòng",
    allInvalid: "Không có dòng nào hợp lệ — chưa ghi gì.",
  },
  importDialog: {
    title: "Nhập danh sách từ Excel",
    fileLabel: "File Excel",
    applyFromLabel: "Áp dụng từ",
    applyFromHint: "Dùng cho dòng thiếu ngày trong file; để trống nghĩa là từ đầu.",
    pickFileHint: "Chọn file Excel có các cột MST, Công ty, Đại lý, Người phụ trách, Áp dụng từ ngày.",
    downloadTemplate: "Tải file mẫu",
    templateError: "Không tạo được file mẫu. Thử lại sau.",
    summaryCounts: "{newCount} mới, {handoverCount} chuyển giao, {unchangedCount} không đổi",
    validHeading: "{n} dòng hợp lệ",
    columns: {
      line: "Dòng",
      mst: "MST",
      persons: "Phụ trách",
      agency: "Đại lý",
      from: "Áp dụng từ",
      result: "Kết quả",
    },
    resolution: {
      new: "Mới",
      handover: "Chuyển giao",
      unchanged: "Không đổi",
    },
    cancel: "Hủy",
    saving: "Đang lưu…",
    readError: "Không đọc được file Excel. Kiểm tra lại định dạng.",
    emptyFile: "Không thấy dữ liệu trong file.",
    allUnchanged: "Mọi dòng đều khớp giai đoạn hiện tại — chưa ghi gì.",
    catalogLoadError: "Không tải được danh mục đại lý. Thử lại sau.",
    agencyCount: ", {count} cập nhật đại lý",
    agencySaveFailed: "Đã nhập giai đoạn. Chưa lưu được đại lý: {message}",
    agencyStepsFailed: "Đã nhập giai đoạn. {message}",
    retryAgency: "Lưu lại đại lý",
    toast: "Đã nhập {n} MST từ Excel",
    agencyToast: "Đã cập nhật đại lý cho {n} MST",
  },
  historyFields: {
    person_import: "Phụ trách nhập",
    person_export: "Phụ trách xuất",
    effective_from: "Áp dụng từ",
    effective_to: "Đến hết ngày",
    origin: "Nguồn",
    originValues: {
      "import:ecus": "Tự thêm từ import ECUS",
      "import:file": "Tự thêm từ import Excel",
      scan: "Tự thêm khi quét tờ khai",
    },
  },
});

/** Thay `{name}` bằng giá trị; số định dạng vi-VN; placeholder thiếu giữ nguyên. */
export function fillCopyTemplate(template, vars = {}) {
  return String(template ?? "").replace(/\{(\w+)\}/g, (match, key) => {
    if (!Object.prototype.hasOwnProperty.call(vars, key)) return match;
    const value = vars[key];
    return typeof value === "number" ? value.toLocaleString("vi-VN") : String(value);
  });
}

/** Mẫu ghi chú chuyển giao có hai placeholder cùng tên `{date}`: ngày đầu là ngày kết thúc giai đoạn cũ, ngày sau là ngày bắt đầu giai đoạn mới. */
export function handoverNoteText(names, endDate, startDate) {
  return MST_PERIODS_COPY.assignDialog.handoverNote
    .replace("{names}", names)
    .replace("{date}", endDate)
    .replace("{date}", startDate);
}
