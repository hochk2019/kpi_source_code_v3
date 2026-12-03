// Câu thông báo sau khi lưu và câu xem trước đối chiếu của hộp thoại tác động (design 7.4, R6.4, R6.5).
// Chỉ nói điều máy chủ thật sự đã làm (F5): số tờ đối chiếu lấy từ licenseReconcile máy chủ trả về.

function formatYmd(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

function reconciledTotal(summary) {
  return (summary.changed || 0) + (summary.stamped || 0) + (summary.alreadyCurrent || 0);
}

export function buildRuleSaveMessage({ name, licenseReconcile, applyFrom, effectiveFrom }) {
  const saved = `Đã lưu bộ quy tắc ${name}`;
  // design 6.2 spec kpi-date-effective-scoring: co ngay hieu luc thi cau ket thuc bang "Ap dung tu dd/mm/yyyy."
  const effectiveDate = formatYmd(effectiveFrom);
  const ending = effectiveDate ? ` Áp dụng từ ${effectiveDate}.` : "";
  if (!licenseReconcile) return `${saved}.${ending}`;
  if (licenseReconcile.failed) {
    return `${saved}, nhưng chưa đối chiếu lại được giấy phép: ${licenseReconcile.failed} Vào Tờ khai › Công cụ › Đối chiếu lại kỳ này.${ending}`;
  }
  const date = formatYmd(applyFrom);
  const from = date && !effectiveDate ? ` từ ${date}` : "";
  return `${saved}. Đã đối chiếu lại ${reconciledTotal(licenseReconcile)} tờ khai${from}, ${licenseReconcile.changed || 0} tờ đổi số giấy phép.${ending}`;
}

export function buildReconcilePreviewText(summary, applyFrom) {
  const date = formatYmd(applyFrom);
  const from = date ? ` từ ${date}` : "";
  return (
    `Sẽ đối chiếu lại ${reconciledTotal(summary)} tờ khai${from} (${summary.changed || 0} tờ đổi số giấy phép). ` +
    `Giữ nguyên: ${summary.skippedReviewed || 0} đã rà soát, ${summary.skippedManual || 0} đã sửa tay, ` +
    `${summary.skippedBeforeApplyFrom || 0} trước ngày áp dụng.`
  );
}

export function buildReconcilePreviewError(reason) {
  return `Chưa xem trước được phần đối chiếu: ${reason}`;
}

export function buildDiscardChangesQuestion(count) {
  return `Bỏ ${count} thay đổi chưa lưu?`;
}
