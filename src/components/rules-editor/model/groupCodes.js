// Model thuần: một mã loại hình chỉ thuộc một nhóm (R8.9, design 7.6).
// Chỉ các mã VỪA THÊM vào nhóm đích mới bị gỡ khỏi nhóm khác; mã đã trùng từ trước
// (ví dụ nhập từ file) giữ nguyên để cảnh báo "nằm ở cả" vẫn hiện.

export function assignGroupCodes(groups, groupKey, codes) {
  const source = groups || {};
  const before = new Set(source[groupKey]?.codes || []);
  const added = codes.filter((code) => !before.has(code));
  const moved = [];
  const next = {};

  for (const [key, group] of Object.entries(source)) {
    if (key === groupKey) {
      next[key] = { ...group, codes };
      continue;
    }
    const taken = added.filter((code) => (group?.codes || []).includes(code));
    if (taken.length === 0) {
      next[key] = group;
      continue;
    }
    for (const code of taken) moved.push({ code, fromKey: key, fromTitle: group.title || key });
    next[key] = { ...group, codes: group.codes.filter((code) => !taken.includes(code)) };
  }
  if (!next[groupKey]) next[groupKey] = { codes };

  return { groups: next, moved };
}

export function movedCodesMessage(moved, targetTitle) {
  const bySource = new Map();
  for (const entry of moved) {
    if (!bySource.has(entry.fromTitle)) bySource.set(entry.fromTitle, []);
    bySource.get(entry.fromTitle).push(entry.code);
  }
  return Array.from(bySource, ([fromTitle, list]) => `Đã chuyển ${list.join(", ")} từ ${fromTitle} sang ${targetTitle}.`).join(" ");
}
