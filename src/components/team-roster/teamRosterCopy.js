// Mọi câu tiếng Việt người dùng nhìn thấy trên trang Tổ đội (design 6.1 đến 6.6). Component chỉ
// lấy chữ từ đây, không viết câu trong JSX. Chỗ cần chèn giá trị dùng <tên> rồi fillCopy.

/** Thay <khoá> trong template bằng values[khoá]; khoá thiếu thì thành chuỗi rỗng. */
export function fillCopy(template, values = {}) {
  return String(template).replace(/<([a-zA-Z]+)>/g, (_, key) => (values[key] ?? "").toString());
}

export const NUMBERS_LINE = {
  teams: "Tổ",
  members: "Nhân viên",
  managers: "Quản lý",
  mstHeld: "MST đang giữ",
  declsCur: "Tờ khai tháng <m>",
  kpiCur: "Điểm tháng <m>",
  attention: "Cần xử lý",
  loadingDash: "—",
};

export const METRIC_TIP = {
  currentDecls: "Tháng <m>: <n> tờ khai",
  prevDecls: "Tháng <p>: <n> tờ khai",
  currentKpi: "Tháng <m>: <n> điểm",
  prevKpi: "Tháng <p>: <n> điểm",
  upDecls: "Tăng <n> tờ so với tháng <p>",
  downDecls: "Giảm <n> tờ so với tháng <p>",
  sameDecls: "Không đổi so với tháng <p>",
  upKpi: "Tăng <n> điểm so với tháng <p>",
  downKpi: "Giảm <n> điểm so với tháng <p>",
  sameKpi: "Không đổi so với tháng <p>",
};

export const TOOLBAR = {
  searchPlaceholder: "Tìm nhân viên…",
  showDeparted: "Hiện người đã nghỉ (<n>)",
  history: "Lịch sử",
  exportExcel: "Xuất Excel",
  addTeam: "Thêm tổ",
  addMember: "Thêm nhân viên",
  statsFailed: "Chưa tải được số liệu tờ khai và điểm.",
  reloadStats: "Tải lại",
};

export const TABLE = {
  colMember: "Nhân viên",
  colJoined: "Vào tổ từ",
  colMst: "MST đang giữ",
  colAccount: "Tài khoản",
  colNotes: "Ghi chú",
  monthHeader: "Tháng <m>",
  colDecls: "Tờ khai",
  colKpi: "Điểm",
  leadBadge: "Trưởng tổ",
  managerBadge: "Quản lý",
  countOnlyNote: "Chỉ đếm số tờ, không tính điểm",
  countOnlyTitle: "Quản lý: chỉ đếm số tờ",
  fromStart: "Từ đầu",
  noAccount: "Chưa có",
  leadOfTeam: "Trưởng tổ: <name>",
  chooseLead: "Chọn trưởng tổ",
  memberCount: "<n> nhân viên",
  rowActionsLabel: "Thao tác với <name>",
  departedGroup: "Đã nghỉ",
  leftSince: "Nghỉ từ <date>",
  lastTeamNote: "Tổ cuối: <team>",
  searchEmpty: "Không tìm thấy nhân viên nào khớp “<q>”.",
  clearSearch: "Xóa tìm kiếm",
  noTeams: "Chưa có tổ nào.",
  reportLink: "Mở báo cáo",
};

export const TEAM_MENU = {
  // Toast reorder: design 6.6 chi noi "show a toast" ma khong cho cau chu — cau nay theo mau
  // chung "Da + dong tu" cua moi toast khac; de o day de Lan doi mot cho neu muon.
  reorderedToast: "Đã sắp lại thứ tự tổ.",
  addMember: "Thêm nhân viên vào tổ này",
  rename: "Đổi tên tổ",
  chooseLead: "Chọn trưởng tổ",
  moveUp: "Đưa lên",
  moveDown: "Đưa xuống",
  remove: "Xóa tổ",
};

export const MEMBER_MENU = {
  edit: "Sửa thông tin",
  move: "Chuyển tổ",
  setLead: "Đặt làm trưởng tổ",
  unsetLead: "Bỏ trưởng tổ",
  leave: "Cho nghỉ",
  remove: "Xóa",
  return: "Cho đi làm lại",
};

export const MEMBER_PANEL = {
  secInfo: "Thông tin",
  infoTeam: "Tổ",
  infoAliases: "Tên gọi khác",
  infoNotes: "Ghi chú",
  infoAccount: "Tài khoản",
  leadSuffix: "(trưởng tổ)",
  noAliases: "Không có",
  emptyNotes: "Trống",
  departedInfo: "Đã nghỉ từ <date>",
  secTeams: "Các tổ đã qua",
  secMonths: "Hai tháng gần nhất",
  secMst: "MST đang giữ",
  teamPeriod: "<team>: từ <from> đến <to>",
  toNow: "đến nay",
  fromStart: "Từ đầu",
  monthLine: "Tháng <m>: <n> tờ khai, <x> điểm",
  openReport: "Mở báo cáo",
  viewSlips: "Xem phiếu điểm",
  viewInMst: "Xem ở Gán MST",
  edit: "Sửa thông tin",
  move: "Chuyển tổ",
  leave: "Cho nghỉ",
  return: "Cho đi làm lại",
};

export const ATTENTION = {
  empty: "Không có gì cần xử lý.",
  secDeclarations: "Tên trên tờ khai chưa thuộc tổ nào",
  declarationLine: "<name>: <n> tờ khai, gần nhất <date>",
  secDepartedMst: "MST của người đã nghỉ",
  departedMstLine: "<name>: <n> MST",
  handoverInMst: "Chuyển giao ở Gán MST",
  secUnassignedMst: "Tên trên Gán MST chưa thuộc tổ nào",
  unassignedMstLine: "<name>: <n> MST",
  addToTeam: "Thêm vào tổ",
  mergeToMember: "Gộp vào nhân viên",
  secNoLead: "Tổ chưa có trưởng tổ",
  chooseLead: "Chọn trưởng tổ",
  secNoAccount: "Nhân viên chưa có tài khoản",
  openAccounts: "Mở trang Tài khoản",
};

export const HISTORY_PANEL = {
  showMore: "Xem thêm",
  eventMeta: "<actor>, <at>",
};

export const DIALOGS = {
  saving: "Đang lưu…",
  reloadData: "Tải lại",
  addTeam: {
    fieldName: "Tên tổ",
    submit: "Thêm tổ",
    toast: "Đã thêm <name>.",
    kindLabel: "Loại",
    kindTeam: "Tổ nhân viên",
    kindManagement: "Nhóm quản lý",
    managementNote: "Thành viên chỉ đếm số tờ, không tính điểm và không xếp hạng cùng các tổ.",
    managementDefaultName: "Ban quản lý",
  },
  renameTeam: {
    fieldName: "Tên tổ",
    note: "Tên mới sẽ thay tên cũ trên tờ khai, điểm cộng trừ và gán MST.",
    submit: "Đổi tên tổ",
    toast: "Đã đổi tên tổ thành <name>.",
  },
  chooseLead: {
    noLeadOption: "Không có trưởng tổ",
    note: "Trưởng tổ chỉ để hiển thị, không đổi quyền của tài khoản.",
    submit: "Lưu trưởng tổ",
    toast: "Đã lưu trưởng tổ của <team>.",
  },
  removeTeam: {
    confirm: "Xóa <name>? Lịch sử của tổ vẫn được giữ.",
    submit: "Xóa tổ",
    toast: "Đã xóa <name>.",
  },
  addMember: {
    fieldName: "Họ tên",
    fieldTeam: "Tổ",
    fieldAliases: "Tên gọi khác",
    addAlias: "Thêm tên gọi khác",
    fieldNotes: "Ghi chú",
    aliasNote: "Cách viết khác của tên này trên tờ khai hoặc file Excel. Hệ thống coi là cùng một người.",
    submit: "Thêm nhân viên",
    toast: "Đã thêm <name> vào <team>.",
  },
  editMember: {
    fieldName: "Họ tên",
    fieldAliases: "Tên gọi khác",
    addAlias: "Thêm tên gọi khác",
    fieldNotes: "Ghi chú",
    renameNote: "Tên cũ được giữ làm tên gọi khác để tờ khai cũ vẫn tính cho người này.",
    submit: "Lưu thông tin",
    toast: "Đã lưu thông tin <name>.",
  },
  moveMember: {
    fieldTeam: "Tổ mới",
    managementSuffix: " (quản lý)",
    fieldFrom: "Chuyển từ ngày",
    updateDeclarations: "Cập nhật tổ trên <n> tờ khai từ ngày này",
    note: "Tờ khai trước ngày <date> vẫn tính cho <fromTeam>. Từ ngày này tính cho <toTeam>.",
    keepReviewed: "Giữ nguyên <m> tờ khai đã rà soát.",
    leadWarning: "<name> đang là trưởng tổ của <fromTeam>; tổ này sẽ chưa có trưởng tổ.",
    submit: "Chuyển tổ",
    toast: "Đã chuyển <name> sang <toTeam> từ <date>.",
  },
  leaveMember: {
    fieldLeftOn: "Nghỉ từ ngày",
    note: "<name> sẽ không còn trong các danh sách chọn nhân viên. Lịch sử và điểm KPI cũ được giữ.",
    mstWarning: "Đang giữ <n> MST.",
    handoverInMst: "Chuyển giao ở Gán MST",
    accountNote: "Tài khoản <username> vẫn đăng nhập được. Khóa ở trang Tài khoản nếu cần.",
    submit: "Cho nghỉ",
    toast: "Đã ghi nhận <name> nghỉ từ <date>.",
  },
  returnMember: {
    fieldTeam: "Tổ",
    fieldReturnedOn: "Đi làm lại từ ngày",
    submit: "Cho đi làm lại",
    toast: "Đã ghi nhận <name> đi làm lại ở <team>.",
  },
  removeMember: {
    confirm: "Xóa hẳn <name>? Chỉ xóa được người chưa có tờ khai, MST hay tài khoản. Người đã có dữ liệu thì dùng “Cho nghỉ”.",
    submit: "Xóa nhân viên",
    toast: "Đã xóa <name>.",
  },
  editPeriodDate: {
    titleMove: "Sửa ngày chuyển tổ",
    titleReturn: "Sửa ngày đi làm lại",
    titleStart: "Sửa ngày vào tổ",
    titleLeave: "Sửa ngày nghỉ",
    descMove: "<name> · <fromTeam> → <team>",
    descOther: "<name> · <team>",
    currentLine: "Ngày đang ghi: <date>",
    fieldDay: "Ngày đúng",
    note: "Báo cáo các tháng trước sẽ tính lại theo ngày mới.",
    updateDeclarations: "Cập nhật tổ trên <n> tờ khai từ <fromDate> đến <toDate> thành <toTeam>",
    keepReviewed: "Giữ nguyên <a> tờ đã rà soát.",
    noDeclarations: "Không có tờ khai nào cần đổi tổ.",
    cancel: "Huỷ",
    submit: "Lưu ngày mới",
    toast: "Đã sửa ngày thành <date>.",
  },
};

export const EXCEL = { fileName: "to-doi_<date>.xlsx" };
