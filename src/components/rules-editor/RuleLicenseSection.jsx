import React, { useId } from "react";
import LicenseExceptions from "./LicenseExceptions.jsx";
import RuleLicenseLayout from "./RuleLicenseLayout.jsx";

import CodeMultiSelect from "@/components/rules-editor/controls/CodeMultiSelect.jsx";
import InfoHint from "@/components/rules-editor/controls/InfoHint.jsx";
import AgencyExcludeEditor from "@/components/rules-editor/controls/AgencyExcludeEditor.jsx";
import LicensePointTable from "@/components/rules-editor/controls/LicensePointTable.jsx";
import RuleNumberInput from "@/components/rules-editor/controls/RuleNumberInput.jsx";
import { RULE_LICENSE_SECTION } from "@/components/rules-editor/rulesEditorCopy.js";

export default function RuleLicenseSection({
  licenseConfig,
  isReadOnly,
  onLicenseChange,
  licenseOptions,
  agencyOptions,
  companyOptions,
  catalogStatus,
  onRefreshCatalog,
  onAgencyChange,
  excludedDeclarationsCount,
  onTry = undefined,
}) {
  const id = useId();
  return (
    <RuleLicenseLayout
      defaultPoints={
        <div className="space-y-1">
            <div className="flex items-center gap-1">
              <label className="text-sm font-medium" htmlFor={id + "-points"}>{RULE_LICENSE_SECTION.defaultPoints}</label>
              <InfoHint label={RULE_LICENSE_SECTION.defaultPoints} text={RULE_LICENSE_SECTION.hintDefaultPoints} />
            </div>
            <div className="flex items-center gap-2">
              <div className="w-24">
                <RuleNumberInput id={id + "-points"} value={licenseConfig.defaultPoints} disabled={isReadOnly}
                  onChange={value => onLicenseChange({ ...licenseConfig, defaultPoints: value })}
                  ariaLabel={RULE_LICENSE_SECTION.defaultPoints} />
              </div>
              <span className="text-xs text-ds-text-secondary">điểm / mã đủ điều kiện</span>
            </div>
        </div>
      }
      commonExclusions={
        <div className="space-y-1">
          <label className="text-sm font-medium" htmlFor={id + "-excluded"}>
            {RULE_LICENSE_SECTION.excludedCodes}
          </label>
          <CodeMultiSelect
              triggerId={id + "-excluded"}
              value={licenseConfig.exclude?.codes || []}
              onChange={(codes) =>
                onLicenseChange({
                  ...licenseConfig,
                  exclude: {
                    ...licenseConfig.exclude,
                    codes,
                    agencies: licenseConfig.exclude?.agencies || [],
                  },
                })
              }
              options={licenseOptions}
              disabled={isReadOnly}
              placeholder="Chọn giấy phép"
              searchPlaceholder="Tìm mã giấy phép"
              listHeading="Mã đã ghi nhận"
              emptyLabel="Không có."
              addLabel="Thêm"
              tooltipTitle={RULE_LICENSE_SECTION.excludedCodesTooltip}
          />
          {excludedDeclarationsCount > 0 && (
            <div className="text-xs text-ds-text-secondary">
              {RULE_LICENSE_SECTION.countLine(excludedDeclarationsCount)}
              {" · "}
              <a className="text-ds-accent underline-offset-2 hover:underline" href="?tab=import&importTab=list">
                {RULE_LICENSE_SECTION.viewLink}
              </a>
            </div>
          )}
        </div>
      }
      codePoints={<LicensePointTable config={licenseConfig} onChange={onLicenseChange} disabled={isReadOnly} options={licenseOptions} />}
      agencyExclusions={<AgencyExcludeEditor agencies={licenseConfig.exclude?.agencies || []}
        onChange={onAgencyChange} disabled={isReadOnly} agencyOptions={agencyOptions} codeOptions={licenseOptions} />}
      exceptions={<LicenseExceptions license={licenseConfig} onChange={isReadOnly ? undefined : onLicenseChange}
        agencyOptions={agencyOptions} licenseOptions={licenseOptions} onTry={onTry}
        companyOptions={companyOptions} catalogStatus={catalogStatus} onRefreshCatalog={onRefreshCatalog} />}
    />
  );
}
