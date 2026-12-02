import React, { useMemo, useState } from "react";
import { t } from '@/lib/i18n.js';

import { Card, CardContent } from "@/components/ui/card.tsx";

import RuleImpactDialog from "@/components/rules-editor/RuleImpactDialog.jsx";
import RuleSaveBar from "@/components/rules-editor/RuleSaveBar.jsx";
import RulesGeneralInfoPanel from "@/components/rules-editor/RulesGeneralInfoPanel.jsx";
import RulesHistoryPanel from "@/components/rules-editor/RulesHistoryPanel.jsx";
import RulesTestWorkspacePanel from "@/components/rules-editor/RulesTestWorkspacePanel.jsx";
import RuleBonusSection from "@/components/rules-editor/RuleBonusSection.jsx";
import RuleGroupsTable from "@/components/rules-editor/RuleGroupsTable.jsx";
import RuleLicenseSection from "@/components/rules-editor/RuleLicenseSection.jsx";
import RuleSetList from "@/components/rules-editor/RuleSetList.jsx";

import { getData, getHQAgencies } from "@/lib/store.js";
import useRulesConfigState from "@/components/rules-editor/hooks/useRulesConfigState.js";
import { useAgencyCatalog } from "@/components/hq-agency-catalog/useAgencyCatalog.js";
import useRulesEditorWorkflow from "@/components/rules-editor/hooks/useRulesEditorWorkflow.js";
import useRulesTestWorkspace from "@/components/rules-editor/hooks/useRulesTestWorkspace.js";
import type { AuthAccountView } from '@/types';
import { PermissionBanner } from "@/components/designSystem/primitives";
import { AlertTriangle, FileText, History, TestTube } from "lucide-react";
import { PageLayout } from "@/components/layout/PageLayout";
import { findRuleWarnings } from "@/components/rules-editor/model/ruleWarnings.js";
import { RULES_WARNINGS } from "@/components/rules-editor/rulesEditorCopy.js";

function formatHistoryTimestamp(value: string | null | undefined): string {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("vi-VN", { hour12: false });
  } catch (err) {
    console.warn(t('rules.error.formatHistory'), value, err);
    return value;
  }
}

interface RulesEditorProps {
  canEdit?: boolean;
  currentUser?: AuthAccountView | null;
}

export default function RulesEditor({ canEdit = true, currentUser = null }: RulesEditorProps) {
  const hqAgencies = useMemo(() => getHQAgencies(), []);
  const data = useMemo(() => getData(), []);
  const agencyCatalog = useAgencyCatalog();
  const {
    activeTab,
    changeCount,
    changes,
    closeImpactDialog,
    collection,
    currentVersion,
    impactDialog,
    requestSave,
    saving,
    expandedHistoryId,
    exportAllRules,
    exportCurrentRule,
    handleAddRule,
    handleDeleteRule,
    handleHistoryRefresh,
    handleReset,
    handleRestoreEntry,
    handleSave,
    handleSelectTab,
    handleSetDefault,
    handleSetDefaultButton,
    historyEntries,
    historyError,
    historyLoading,
    importAllRules,
    importCurrentRule,
    isDefaultRule,
    isReadOnly,
    restoringId,
    rule,
    savedVersion,
    setExpandedHistoryId,
    updateRule,
  } = useRulesEditorWorkflow({
    canEdit,
    currentUser,
    data,
  });
  const testWorkspace = useRulesTestWorkspace({ data, rule });



  const [mainTab, setMainTab] = useState<"active" | "history" | "test">("active");

  const {
    groups,
    typeOptions,
    licenseConfig,
    licenseOptions,
    agencyOptions,
    systemAgencyKeys,
    handleCodesChange,
    handleGroupNumber,
    handleLicenseChange,
    handleAgencyChange,
  } = useRulesConfigState({
    data,
    rule,
    hqAgencies,
    agencyCatalogItems: agencyCatalog.items,
    updateRule,
  });
  // Cảnh báo cấu hình (R6.8): đếm mã loại hình đang dùng trong dữ liệu, không chặn việc lưu.
  const typeCodeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of data) {
      const raw = row?.loai_hinh || row?.loaiHinh || row?.ma_loai_hinh || row?.maLoaiHinh || "";
      const code = String(raw || "").trim().toUpperCase();
      if (!code) continue;
      counts.set(code, (counts.get(code) || 0) + 1);
    }
    return counts;
  }, [data]);
  const warnings = useMemo(() => findRuleWarnings(rule, typeCodeCounts, systemAgencyKeys), [rule, typeCodeCounts, systemAgencyKeys]);

  const tabs = [
    { id: "active", label: "Đang áp dụng", icon: FileText },
    { id: "history", label: "Lịch sử phiên bản", icon: History },
    { id: "test", label: "Kiểm thử", icon: TestTube },
  ];

  return (
    <PageLayout title="Quy tắc KPI">
    <div className="space-y-4">
      {/* Page Header */}
      {/* Permission Banner */}
      {isReadOnly && (
        <PermissionBanner
          level="warning"
          title={t('rules.readOnly.title') || "Chế độ chỉ đọc"}
          description={
            t('rules.readOnly.desc') ||
            "Bạn không có quyền chỉnh sửa quy tắc KPI. Chỉ có thể xem và kiểm thử."
          }
        />
      )}

      {/* Main Tabs */}
      <div className="border-b border-ds-border-subtle">
        <div className="flex gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setMainTab(tab.id as typeof mainTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium transition-colors border-b-2 ${
                  mainTab === tab.id
                    ? 'border-ds-accent text-ds-accent'
                    : 'border-transparent text-ds-text-secondary hover:text-ds-text-primary'
                }`}
              >
                <Icon size={14} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div className="space-y-6">
        {mainTab === "active" && (
          <div className="grid gap-6 md:grid-cols-[240px_minmax(0,1fr)]">
            <RuleSetList
              collection={collection}
              activeTab={activeTab}
              unsaved={changeCount > 0 || savedVersion === null}
              isReadOnly={isReadOnly}
              isDefaultRule={isDefaultRule}
              onSelectTab={handleSelectTab}
              onAddRule={handleAddRule}
              onSetDefault={handleSetDefault}
              onSetDefaultButton={handleSetDefaultButton}
            />

            <div className="space-y-6">
              <RulesGeneralInfoPanel
                rule={rule}
                isReadOnly={isReadOnly}
                currentVersion={currentVersion}
                savedVersion={savedVersion}
                onRuleChange={updateRule}
              />

              <RuleGroupsTable
                groups={groups}
                typeOptions={typeOptions}
                isReadOnly={isReadOnly}
                onGroupCodesChange={handleCodesChange}
                onGroupNumberChange={handleGroupNumber}
              />

              <RuleLicenseSection
                licenseConfig={licenseConfig}
                isReadOnly={isReadOnly}
                onLicenseChange={handleLicenseChange}
                licenseOptions={licenseOptions}
                agencyOptions={agencyOptions}
                onAgencyChange={handleAgencyChange}
                excludedDeclarationsCount={data.filter(
                  (row) => (row?.licenseExcludedCodes?.length ?? 0) > 0
                ).length}
              />

              <RuleBonusSection
                rule={rule}
                isReadOnly={isReadOnly}
                onRuleChange={updateRule}
              />

              {warnings.length > 0 && (
                <section aria-label={RULES_WARNINGS.title} className="space-y-1 rounded-md border border-ds-warning-soft bg-ds-warning-soft p-3">
                  {warnings.map((warning) => (
                    <p key={warning.message} className="flex items-start gap-2 text-sm text-ds-warning-text">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      {warning.message}
                    </p>
                  ))}
                </section>
              )}

              <RuleSaveBar
                changes={changes}
                isReadOnly={isReadOnly}
                saving={saving}
                canDeleteRule={collection.sets.length > 1}
                onSave={requestSave}
                onReset={handleReset}
                onExportCurrentRule={exportCurrentRule}
                onImportCurrentRule={importCurrentRule}
                onExportAllRules={exportAllRules}
                onImportAllRules={importAllRules}
                onDeleteRule={handleDeleteRule}
              />
              <RuleImpactDialog
                open={impactDialog.open}
                saving={saving}
                impact={impactDialog.impact}
                preview={impactDialog.preview}
                applyFrom={rule.applyFrom}
                onClose={closeImpactDialog}
                onConfirm={handleSave}
              />
            </div>
          </div>
        )}

        {mainTab === "history" && (
          <Card className="border-ds-border-subtle">
            <CardContent className="p-6">
              <RulesHistoryPanel
                entries={historyEntries}
                loading={historyLoading}
                error={historyError}
                collapsed={false}
                expandedId={expandedHistoryId}
                isReadOnly={isReadOnly}
                restoringId={restoringId}
                onToggleCollapsed={() => {}}
                onRefresh={handleHistoryRefresh}
                onToggleExpanded={setExpandedHistoryId}
                onRestoreEntry={handleRestoreEntry}
                formatTimestamp={formatHistoryTimestamp}
              />
            </CardContent>
          </Card>
        )}

        {mainTab === "test" && (
          <Card className="border-ds-border-subtle">
            <CardContent className="p-6">
              <RulesTestWorkspacePanel
                workspace={testWorkspace}
                licenseOptions={licenseOptions}
                agencyOptions={agencyOptions}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
    </PageLayout>
  );
}
