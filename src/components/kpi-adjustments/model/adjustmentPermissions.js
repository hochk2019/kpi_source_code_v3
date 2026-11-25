// Luật hiện nút cho phiếu điểm KPI +/-; máy chủ kiểm lại đúng các luật này (QĐ-02, QĐ-03).
const userKey = (value) => String(value ?? '').trim().toLowerCase();

export function isOwnAdjustment(item, username) {
  const owner = userKey(item?.createdBy);
  return Boolean(owner) && owner === userKey(username);
}

/** Duyệt hoặc từ chối: cần quyền duyệt và không phải phiếu do chính mình tạo. */
export function canDecideAdjustment(item, { username, permissions } = {}) {
  return permissions?.adjustApprove === true && !isOwnAdjustment(item, username);
}

/** Xóa: người duyệt xóa mọi phiếu; người tạo chỉ xóa phiếu của mình khi còn chờ duyệt. */
export function canDeleteAdjustment(item, { username, permissions } = {}) {
  if (permissions?.adjustApprove === true) return true;
  return permissions?.adjustSubmit === true && isOwnAdjustment(item, username) && item?.status === 'pending';
}
