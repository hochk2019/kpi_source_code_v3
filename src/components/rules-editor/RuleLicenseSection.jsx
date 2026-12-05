import React from "react";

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
  onAgencyChange,
  excludedDeclarationsCount,
}) {
  return (
    <section aria-label={RULE_LICENSE_SECTION.title} className="space-y-3">
      <div className="space-y-2 rounded-md border border-ds-border-subtle ds-subwell p-3">
        <h2 className="text-base font-semibold text-ds-text-primary">{RULE_LICENSE_SECTION.title}</h2>

        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="text-sm text-ds-text-secondary" htmlFor="license-default-points">
              {RULE_LICENSE_SECTION.defaultPoints}{" "}
              <InfoHint label={RULE_LICENSE_SECTION.defaultPoints} text={RULE_LICENSE_SECTION.hintDefaultPoints} />
            </label>
            <RuleNumberInput
              value={licenseConfig.defaultPoints}
              onChange={(value) => onLicenseChange({ ...licenseConfig, defaultPoints: value })}
              disabled={isReadOnly}
              ariaLabel={RULE_LICENSE_SECTION.defaultPoints}
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-sm text-ds-text-secondary" htmlFor="license-excluded-codes">
              {RULE_LICENSE_SECTION.excludedCodes}
            </label>
            <CodeMultiSelect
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
          </div>
        </div>

        {excludedDeclarationsCount > 0 && (
          <div className="text-sm text-ds-text-secondary">
            {RULE_LICENSE_SECTION.countLine(excludedDeclarationsCount)}
            {" · "}
            <a className="text-ds-accent underline-offset-2 hover:underline" href="?tab=import&importTab=list">
              {RULE_LICENSE_SECTION.viewLink}
            </a>
          </div>
        )}
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <div className="rounded-md border border-ds-border-subtle ds-subwell p-3">
          <LicensePointTable
            config={licenseConfig}
            onChange={onLicenseChange}
            disabled={isReadOnly}
            options={licenseOptions}
          />
        </div>
        <div className="rounded-md border border-ds-border-subtle ds-subwell p-3">
          <AgencyExcludeEditor
            agencies={licenseConfig.exclude?.agencies || []}
            onChange={onAgencyChange}
            disabled={isReadOnly}
            agencyOptions={agencyOptions}
            codeOptions={licenseOptions}
          />
        </div>
      </div>
    </section>
  );
}