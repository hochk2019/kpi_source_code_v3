import React from "react";

import OptionCombobox from "@/components/rules-editor/controls/OptionCombobox.jsx";

export default function AgencyInput({
  value,
  onChange,
  options = [],
  placeholder = "Ví dụ: G&B",
  disabled = false,
}) {
  return (
    <OptionCombobox
      value={value || ""}
      onChange={onChange}
      options={options}
      placeholder={placeholder}
      searchPlaceholder="Tìm đại lý"
      emptyLabel="Không tìm thấy đại lý phù hợp."
      addLabel="Thêm đại lý"
      listHeading="Đại lý đã ghi nhận"
      allowCustom
      disabled={disabled}
    />
  );
}