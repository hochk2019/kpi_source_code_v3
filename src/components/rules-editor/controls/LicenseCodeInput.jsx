import React from "react";

import OptionCombobox from "@/components/rules-editor/controls/OptionCombobox.jsx";

export default function LicenseCodeInput({
  value,
  onChange,
  options = [],
  placeholder = "Ví dụ: ZB02",
  disabled = false,
  excludeValues = [],
}) {
  return (
    <OptionCombobox
      value={value || ""}
      onChange={(next) => onChange?.(String(next ?? "").trim().toUpperCase())}
      options={options}
      placeholder={placeholder}
      searchPlaceholder="Tìm mã giấy phép"
      emptyLabel="Không tìm thấy mã giấy phép phù hợp."
      addLabel="Thêm mã"
      listHeading="Mã giấy phép đã ghi nhận"
      allowCustom
      excludeValues={excludeValues}
      disabled={disabled}
    />
  );
}