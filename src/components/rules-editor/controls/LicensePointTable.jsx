import { Button } from "@/components/ui/button.tsx";
import { X } from "lucide-react";
import LicenseCodeInput from "@/components/rules-editor/controls/LicenseCodeInput.jsx";
import RuleNumberInput from "@/components/rules-editor/controls/RuleNumberInput.jsx";
import InfoHint from "@/components/rules-editor/controls/InfoHint.jsx";
import { RULE_LICENSE_SECTION } from "@/components/rules-editor/rulesEditorCopy.js";

export default function LicensePointTable({
  config,
  onChange,
  disabled,
  options = [],
}) {
  const entries = Array.isArray(config?.codePoints) ? config.codePoints : [];
  // Các mã đã có dòng riêng không xuất hiện lại trong gợi ý của các dòng khác (R8.2).
  const excludeValues = entries.map((entry) => entry?.code).filter(Boolean);

  const updateEntry = (index, key, value) => {
    const next = entries.map((entry, idx) =>
      idx === index
        ? {
            ...entry,
            [key]:
              key === "code"
                ? String(value || "").trim().toUpperCase()
                : value,
          }
        : entry
    );
    onChange({ ...config, codePoints: next });
  };

  const addEntry = () => {
    onChange({
      ...config,
      codePoints: [...entries, { code: "", points: config?.defaultPoints ?? 0 }],
    });
  };

  const deleteEntry = (index) => {
    onChange({
      ...config,
      codePoints: entries.filter((_, idx) => idx !== index),
    });
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">Điểm theo mã</h3>
      {entries.length === 0 && disabled ? (
        <div className="text-sm text-ds-text-secondary">
          Không có cấu hình riêng cho mã giấy phép.
        </div>
      ) : (
        <table aria-label="Điểm theo mã" className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-secondary">
              <th className="py-1.5 pr-3 font-medium">Mã giấy phép</th>
              <th className="w-28 py-1.5 pr-3 font-medium">Điểm <InfoHint label="Điểm theo mã giấy phép" text={RULE_LICENSE_SECTION.hintCodePoints} /></th>
              <th className="w-10 py-1.5" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {entries.map((entry, index) => (
              // Key theo chỉ số: nếu key chứa chữ đang gõ thì mỗi ký tự dựng lại dòng và mất con trỏ (F10).
              <tr key={index} className="border-b border-ds-border-subtle align-middle">
                <td className="py-1.5 pr-3">
                  <LicenseCodeInput
                    value={entry.code || ""}
                    onChange={(nextValue) => updateEntry(index, "code", nextValue)}
                    options={options}
                    placeholder="Ví dụ: ZB02"
                    disabled={disabled}
                    excludeValues={excludeValues}
                  />
                </td>
                <td className="py-1.5 pr-3">
                  <RuleNumberInput
                    value={entry.points}
                    onChange={(val) => updateEntry(index, "points", val)}
                    disabled={disabled}
                  />
                </td>
                <td className="py-1.5">
                  {!disabled && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Xóa mã ${entry.code || ""}`}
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
          Thêm mã giấy phép
        </Button>
      )}
    </div>
  );
}
