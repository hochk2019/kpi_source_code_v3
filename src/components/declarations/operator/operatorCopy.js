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
});

export function fillOperatorCopy(template, values = {}) {
  return String(template ?? "").replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match));
}
