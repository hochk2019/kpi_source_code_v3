// Câu chữ "người làm thực tế" trên trang Tờ khai (spec ecus-operator-attribution, design 6.2 và 6.3).

export const OPERATOR_COPY = Object.freeze({
  strip: {
    mismatch: "<n> lệch người làm",
    pendingMachine: "<n> máy chờ quy đổi",
  },
  badges: {
    mismatch: "Lệch người làm",
    pending_machine: "Máy chờ quy đổi",
    external: "XML từ máy ngoài",
    settled_actual: "Làm hộ",
    auto_split: "Tự chia",
    shared_only: "Chỉ có máy chung",
  },
  block: {
    title: "Người truyền",
    personWithMachine: "{name} (máy {pc})",
    sources: {
      official: "khai chính thức",
      draft: "nhập nháp",
      provisional: "khai tạm",
    },
    machineOfficial: "Khai chính thức: {pc} {at}",
    machineProvisional: "Khai tạm: {pc} {at}",
    machineDraft: "Nhập nháp: {pc} ({n} trường)",
    xmlImport: "Tờ nhập từ XML",
    pendingLink: "Quy đổi máy {pc} ở tab Máy tính",
    suggestion: "Gợi ý: {name} (máy {pc})",
    assign: "Gán cho {name}",
    assigning: "Đang gán…",
    assigned: "Đã gán tờ khai cho {name}.",
  },
  sync: {
    line: "Người truyền: đã ghi nhận {n} tờ khai, {m} máy mới chờ quy đổi",
    split: ", tự chia {k} tờ theo người truyền",
    review: ", tự xử lý lệch {k} tờ",
    end: ".",
  },
  settle: {
    bulkButton: "Xử lý lệch",
    title: "Xử lý {n} tờ khai lệch người làm",
    choicesLabel: "Cách xử lý",
    choices: {
      actual: "Tính cho người làm thực tế (làm hộ)",
      keep: "Giữ người được gán",
      clear: "Bỏ quyết định đã chốt",
    },
    previewing: "Đang xem trước…",
    summary: "{n} tờ sẽ đổi",
    kept: " · Giữ nguyên: {parts}",
    keptReviewed: "{n} đã rà soát",
    keptNotMismatch: "{n} không lệch",
    keptNotSettled: "{n} chưa chốt",
    nothing: "Không có tờ nào để đổi.",
    managerNote: "{n} tờ do quản lý truyền. Tính cho quản lý thì các tờ này không còn điểm KPI.",
    columns: {
      number: "Số tờ khai",
      people: "Người được gán → Người làm thực tế",
      machine: "Máy",
    },
    handoverTitle: "Chuyển giao hẳn MST cho người làm thực tế:",
    handoverLine: "{mst} · {n} tờ do {name} truyền",
    handoverLink: "Mở Gán MST",
    cancel: "Để nguyên",
    apply: "Áp dụng {n} tờ",
    applying: "Đang áp dụng…",
    done: {
      actual: "Đã tính {n} tờ khai cho người làm thực tế.",
      keep: "Đã giữ người được gán cho {n} tờ khai.",
      clear: "Đã bỏ quyết định của {n} tờ khai.",
    },
  },
});

export function fillOperatorCopy(template, values = {}) {
  return String(template ?? "").replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match));
}
