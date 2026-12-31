import React from "react";
import { RULE_LICENSE_SECTION } from "./rulesEditorCopy.js";

const columns = "grid items-start gap-x-6 gap-y-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]";

export default function RuleLicenseLayout({ defaultPoints, commonExclusions, codePoints, agencyExclusions, exceptions }) {
  return (
    <section aria-label={RULE_LICENSE_SECTION.title}
      className="min-w-0 rounded-lg border border-ds-border-subtle bg-ds-surface-card">
      <header className="border-b border-ds-border-subtle px-4 py-3">
        <h2 className="text-base font-semibold text-ds-text-primary">{RULE_LICENSE_SECTION.title}</h2>
      </header>
      <div className="divide-y divide-ds-border-subtle px-3 sm:px-4">
        <div className={columns + " py-3"}>
          <div className="min-w-0">{defaultPoints}</div>
          <div className="min-w-0">{commonExclusions}</div>
        </div>
        <div className={columns + " py-3"}>
          <div className="min-w-0">{codePoints}</div>
          <div className="min-w-0">{agencyExclusions}</div>
        </div>
        <div className="min-w-0 py-3">{exceptions}</div>
      </div>
    </section>
  );
}
