import { Button } from "@/components/ui/button.tsx";
import { X } from "lucide-react";
import AgencyInput from "@/components/rules-editor/controls/AgencyInput.jsx";
import CodeMultiSelect from "@/components/rules-editor/controls/CodeMultiSelect.jsx";

export default function AgencyExcludeEditor({
  agencies,
  onChange,
  disabled,
  agencyOptions = [],
  codeOptions = [],
}) {
  const list = Array.isArray(agencies) ? agencies : [];

  const updateEntry = (index, key, value) => {
    const next = list.map((entry, idx) =>
      idx === index
        ? {
            ...entry,
            [key]:
              key === "codes"
                ? Array.isArray(value)
                  ? value
                      .map((code) => String(code || "").trim().toUpperCase())
                      .filter(Boolean)
                  : String(value || "")
                      .split(",")
                      .map((code) => code.trim().toUpperCase())
                      .filter(Boolean)
                : String(value || "").trim(),
          }
        : entry
    );
    if (key === "agency") {
      const matched = agencyOptions.find(item => item.value === next[index].agency);
      if (matched?.taxCode) next[index].taxCode = matched.taxCode;
      else delete next[index].taxCode;
    }
    onChange(next);
  };

  const addEntry = () => {
    onChange([...list, { agency: "", codes: [] }]);
  };

  const deleteEntry = (index) => {
    onChange(list.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">Loại trừ theo đại lý</h3>
      {list.length === 0 && disabled ? (
        <div className="text-sm text-ds-text-secondary">Không có đại lý bị loại trừ.</div>
      ) : (
        <table aria-label="Loại trừ theo đại lý" className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-secondary">
              <th className="py-1.5 pr-3 font-medium">Đại lý</th>
              <th className="py-1.5 pr-3 font-medium">Mã giấy phép</th>
              <th className="w-10 py-1.5" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {list.map((entry, index) => (
              // Key theo chỉ số: nếu key chứa chữ đang gõ thì mỗi ký tự dựng lại dòng và mất con trỏ (F10).
              <tr key={index} className="border-b border-ds-border-subtle align-middle">
                <td className="py-1.5 pr-3">
                  <AgencyInput
                    value={entry.agency || ""}
                    onChange={(val) => updateEntry(index, "agency", val)}
                    options={agencyOptions}
                    placeholder="Ví dụ: G&B"
                    disabled={disabled}
                  />
                  {entry.taxCode ? <p className="text-xs text-ds-text-secondary">MST {entry.taxCode}</p> :
                    !disabled && agencyOptions.some(option => option.value === entry.agency && option.taxCode) &&
                    <Button variant="link" size="sm" type="button" className="px-0" onClick={() => updateEntry(index, "agency", entry.agency)}>
                      Gắn MST {agencyOptions.find(option => option.value === entry.agency)?.taxCode}
                    </Button>}
                </td>
                <td className="py-1.5 pr-3">
                  <CodeMultiSelect
                    value={Array.isArray(entry.codes) ? entry.codes : []}
                    onChange={(codes) => updateEntry(index, "codes", codes)}
                    options={codeOptions}
                    disabled={disabled}
                    placeholder="Chọn mã giấy phép"
                    searchPlaceholder="Tìm mã giấy phép"
                    listHeading="Mã giấy phép đã ghi nhận"
                    emptyLabel="Không tìm thấy mã giấy phép phù hợp."
                    addLabel="Thêm mã giấy phép"
                    showChips={false}
                    triggerLabel={entry.codes?.join(", ") || undefined}
                    wrapTriggerLabel
                    tooltipTitle={entry.agency || "Đại lý"}
                  />
                </td>
                <td className="py-1.5">
                  {!disabled && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Xóa đại lý ${entry.agency || ""}`}
                      onClick={() => deleteEntry(index)}
                    >
                      <X className="size-4" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!disabled && (
        <Button variant="outline" onClick={addEntry}>
          Thêm đại lý loại trừ
        </Button>
      )}
    </div>
  );
}
