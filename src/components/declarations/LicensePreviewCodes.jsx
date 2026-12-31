import React from "react";

// Máy chủ lưu mã chờ xác nhận cùng các mã chưa tính. Tách ra khi xem trước
// để người duyệt nhận biết mã nào vẫn có thể được cộng sau khi rõ bên thuê.
export default function LicensePreviewCodes({ item }) {
  const pending = item.pendingCodes ?? [];
  const excluded = (item.excludedCodes ?? []).filter(code => !pending.includes(code));
  const included = item.includedCodes ?? [];
  if (!included.length && !excluded.length && !pending.length) return null;
  return (
    <div className="mt-1 grid gap-0.5 text-xs whitespace-normal text-ds-text-secondary">
      {included.length > 0 && <span>{item.countOnly ? "Đủ điều kiện" : "Tính điểm"} · {included.join(", ")}</span>}
      {excluded.length > 0 && <span>Loại trừ · {excluded.join(", ")}</span>}
      {pending.length > 0 && <span className="text-ds-warning-text">Chờ xác nhận · {pending.join(", ")}</span>}
    </div>
  );
}
