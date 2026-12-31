import React, { useMemo, useState } from "react";
import { t } from '@/lib/i18n.js';

import { Card, CardContent } from "@/components/ui/card.tsx";

import RuleImpactDialog from "@/components/rules-editor/RuleImpactDialog.jsx";
import RuleEffectiveDateDialog from "@/components/rules-editor/RuleEffectiveDateDialog.jsx";
import RuleSaveBar from "@/components/rules-editor/RuleSaveBar.jsx";
import RulesGeneralInfoPanel from "@/components/rules-editor/RulesGeneralInfoPanel.jsx";
import RulesHistoryPanel from "@/components/rules-editor/RulesHistoryPanel.jsx";
import RulesTestWorkspacePanel from "@/components/rules-editor/RulesTestWorkspacePanel.jsx";
import RuleBonusSection from "@/components/rules-editor/RuleBonusSection.jsx";
import RuleGroupsTable from "@/components/rules-editor/RuleGroupsTable.jsx";
import RuleLicenseSection from "@/components/rules-editor/RuleLicenseSection.jsx";
import RuleSetList from "@/components/rules-editor/RuleSetList.jsx";
import RuleSetOverview, { RuleSetHeading } from "@/components/rules-editor/RuleSetOverview.jsx";
import RuleSetExportDialog from "@/components/rules-editor/RuleSetExportDialog.jsx";
import { savedRuleEdition } from "@/components/rules-editor/model/savedRuleEdition.js";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { canEditKpiRules } from "@/hooks/useKpiPermissions.js";

import { getHQAgencies } from "@/lib/store.js";
import useRuleEditorCatalog from "@/components/rules-editor/hooks/useRuleEditorCatalog.js";
import useRuleEditorTestDeclarations from "@/components/rules-editor/hooks/useRuleEditorTestDeclarations.js";
import useRulesConfigState from "@/components/rules-editor/hooks/useRulesConfigState.js";
import { useAgencyCatalog } from "@/components/hq-agency-catalog/useAgencyCatalog.js";
import useRulesEditorWorkflow from "@/components/rules-editor/hooks/useRulesEditorWorkflow.js";
import useRulesTestWorkspace from "@/components/rules-editor/hooks/useRulesTestWorkspace.js";
import type { AuthAccountView } from '@/types';
import { PermissionBanner } from "@/components/designSystem/primitives";
import { AlertTriangle, Download, FileText, History, Pencil, TestTube } from "lucide-react";
import { PageLayout } from "@/components/layout/PageLayout";
import { findRuleWarnings } from "@/components/rules-editor/model/ruleWarnings.js";
import { RULES_WARNINGS, EDIT_MODE } from "@/components/rules-editor/rulesEditorCopy.js";
import { UnknownTypeCodesPanel } from "@/components/rules-editor/UnknownTypeCodesPanel.jsx";
import { useUnknownTypeCodes } from "@/lib/useUnknownTypeCodes.js";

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

export default function RulesEditor({ canEdit: editAllowed = true, currentUser = null }: RulesEditorProps) {
  const canEdit = editAllowed && canEditKpiRules(currentUser);
  const requestedMst = new URLSearchParams(window.location.search).get("licenseMst") || "";
  const hqAgencies = useMemo(() => getHQAgencies(), []);
  const catalog = useRuleEditorCatalog();
  const agencyCatalog = useAgencyCatalog();
  const {
    activeTab,
    changeCount,
    changes,
    closeEffectiveDateDialog,
    closeImpactDialog,
    collection,
    confirmEffectiveDateDialog,
    confirmImpactDialog,
    currentVersion,
    impactDialog,
    inForceApplyLabel,
    requestSave,
    requestSetDefault,
    savedRuleForRow,
    saving,
    setEffectiveFrom,
    exportAllRules,
    exportCurrentRule,
    handleAddRule,
    handleDeleteRule,
    handleHistoryRefresh,
    handleReset,
    handleRestoreEntry,
    handleSelectTab,
    hasSavedCollection,
    effectiveDateDialog,
    historyEntries,
    historyError,
    historyLoading,
    importAllRules,
    importCurrentRule,
    isDefaultRule,
    isReadOnly,
    editMode,
    enterEditMode,
    exitEditMode,
    restoringId,
    rule,
    savedSnapshot,
    savedVersion,
    updateRule,
  } = useRulesEditorWorkflow({
    canEdit,
    currentUser,
  });
  const [mainTab, setMainTab] = useState<"active" | "history" | "test">("active");
  const [exportOpen, setExportOpen] = useState(false);
  const testDeclarations = useRuleEditorTestDeclarations(mainTab === "test");
  const testWorkspace = useRulesTestWorkspace({
    data: testDeclarations.rows,
    loading: testDeclarations.loading,
    error: testDeclarations.error,
    rule,
    savedRule: savedSnapshot,
    resolveSavedRule: savedRuleForRow,
  });

  const {
    groups,
    typeOptions,
    licenseConfig,
    licenseOptions,
    agencyOptions,
    systemAgencyKeys,
    handleCodesChange,
    handleGroupNumber,
    handleAddGroup,
    handleLicenseChange,
    handleAgencyChange,
  } = useRulesConfigState({
    catalog,
    rule,
    hqAgencies,
    agencyCatalogItems: agencyCatalog.items,
    updateRule,
  });
  // spec unknown-type-codes: cảnh báo mã chưa thuộc nhóm không còn suy ra từ dữ liệu client —
  // khối riêng đầu trang nạp từ máy chủ (UnknownTypeCodesPanel). Lỗi 403 (tài khoản chỉ đọc)
  // bị nuốt thành danh sách rỗng nên khối tự ẩn với người không có quyền.
  // ui-refresh 4.3 (R1.4, R9.2): endpoint chi cho quyen sua quy tac hoac quan ly tai khoan —
  // khach va tai khoan chi doc khong goi (truoc day an 401/403 roi nuot).
  const unknownTypeCodes = useUnknownTypeCodes({ enabled: canEdit });
  const warnings = useMemo(() => findRuleWarnings(rule, systemAgencyKeys), [rule, systemAgencyKeys]);
  const tryException = (entry: Parameters<typeof testWorkspace.tryException>[0]) => {
    testWorkspace.tryException(entry);
    setMainTab("test");
  };

  const tabs = [
    { id: "active", label: "Bộ quy tắc", icon: FileText },
    { id: "history", label: "Lịch sử phiên bản", icon: History },
    { id: "test", label: "Thử tính điểm", icon: TestTube },
  ];
  const selectedSavedRule = collection.sets.find((item: { id: string }) => item.id === activeTab);
  const edition = selectedSavedRule ? savedRuleEdition(selectedSavedRule, collection) : null;
  const editAction = canEdit && (
    <Button type="button" size="sm" variant={mainTab === "active" ? "outline" : "default"}
      className="pointer-coarse:min-h-11" onClick={editMode ? () => void exitEditMode() : enterEditMode}>
      {!editMode && <Pencil className="size-4" aria-hidden="true" />}
      {editMode ? EDIT_MODE.exit : EDIT_MODE.enter}
    </Button>
  );

  return (
    <PageLayout title="Quy tắc KPI">
    <Tabs value={mainTab} onValueChange={(value) => setMainTab(value as typeof mainTab)} className="block space-y-4">
      {/* Page Header */}
      {/* Permission Banner — chỉ hiện khi thật sự không có quyền */}
      {!canEdit && (
        <PermissionBanner
          level="warning"
          title={t('rules.readOnly.title') || "Chế độ chỉ đọc"}
          description={t('rules.readOnly.desc')}
        />
      )}

      {/* Main Tabs + nút chuyển chế độ xem/chỉnh sửa */}
      <div className="border-b border-ds-border-subtle">
        <div className="flex items-end justify-between gap-3">
          <TabsList unstyled aria-label="Các mục quy tắc KPI" className="flex flex-wrap gap-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  unstyled
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ds-accent-ring ${
                    mainTab === tab.id
                      ? 'border-ds-accent text-ds-accent'
                      : 'border-transparent text-ds-text-secondary hover:text-ds-text-primary'
                  }`}
                >
                  <Icon size={14} aria-hidden="true" />
                  {tab.label}
                </TabsTrigger>
              );
            })}
          </TabsList>
          {mainTab === "history" && editAction && <div className="shrink-0 pb-1.5">{editAction}</div>}
        </div>
      </div>

      {/* Tab Content */}
      <div className="space-y-6">
        <RuleImpactDialog
          open={impactDialog.open}
          saving={saving}
          impact={impactDialog.impact}
          preview={impactDialog.preview}
          requiresHistoryApproval={impactDialog.requiresHistoryApproval}
          previewPending={impactDialog.previewPending}
          applyFrom={impactDialog.effectiveFrom}
          effectiveFrom={impactDialog.effectiveFrom}
          warnings={impactDialog.warnings}
          confirmLabel={impactDialog.confirmLabel}
          onEffectiveFromChange={setEffectiveFrom}
          onClose={closeImpactDialog}
          onConfirm={confirmImpactDialog}
        />
        <RuleEffectiveDateDialog
          open={effectiveDateDialog.open}
          title={effectiveDateDialog.title}
          description={effectiveDateDialog.description}
          confirmLabel={effectiveDateDialog.confirmLabel}
          onConfirm={confirmEffectiveDateDialog}
          onClose={closeEffectiveDateDialog}
        />
        {exportOpen && <RuleSetExportDialog collection={collection} initialId={activeTab} onClose={() => setExportOpen(false)} />}
        <TabsContent value="active" className="focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
          <div className="grid items-start gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
            <aside className="min-w-0 rounded-lg border border-ds-border-subtle bg-ds-surface-card p-3">
            <RuleSetList
              collection={collection}
              activeTab={activeTab}
              unsaved={changeCount > 0 || savedVersion === null}
              isReadOnly={isReadOnly}
              isDefaultRule={isDefaultRule}
              onSelectTab={handleSelectTab}
              onAddRule={handleAddRule}
              onSetDefaultButton={requestSetDefault}
            />
            </aside>

            <div className="min-w-0 space-y-3">
              <RuleSetHeading rule={edition?.snapshot ?? rule} edition={edition} editing={!isReadOnly} actions={<>
                {editAction}
                <Button type="button" size="sm" className="pointer-coarse:min-h-11"
                  disabled={!hasSavedCollection || collection.sets.length === 0}
                  title={!hasSavedCollection ? "Cần tải bộ quy tắc đã lưu từ máy chủ" : undefined}
                  onClick={() => setExportOpen(true)}>
                  <Download className="size-4" aria-hidden="true" /> Xuất Excel để in
                </Button>
              </>} />
              {canEdit && isReadOnly && /^\d{10}(?:-?\d{3})?$/.test(requestedMst) &&
                <Button type="button" disabled={!hasSavedCollection} onClick={enterEditMode}>
                  Thêm ngoại lệ giấy phép cho MST {requestedMst}
                </Button>}
              {!isReadOnly && <div className="rounded-lg border border-ds-border-subtle bg-ds-surface-card px-4 py-3">
              <RulesGeneralInfoPanel
                rule={rule}
                isReadOnly={isReadOnly}
                currentVersion={currentVersion}
                savedVersion={savedVersion}
                inForceApplyLabel={inForceApplyLabel}
                onRuleChange={updateRule}
                showAssistant={false}
              />
              </div>}

              <UnknownTypeCodesPanel
                items={unknownTypeCodes.items}
                groups={groups}
                canEdit={canEdit && !isReadOnly}
                onAddToGroup={(code, groupKey) => {
                  const current = Array.isArray(groups?.[groupKey]?.codes) ? groups[groupKey].codes : [];
                  handleCodesChange(groupKey, [...current, code]);
                }}
              />

              {isReadOnly ? <RuleSetOverview key={activeTab} groups={groups} license={licenseConfig} bonuses={rule.bonuses} onTry={tryException} /> : <>
              <RuleGroupsTable
                groups={groups}
                typeOptions={typeOptions}
                isReadOnly={isReadOnly}
                onGroupCodesChange={handleCodesChange}
                onGroupNumberChange={handleGroupNumber}
                onAddGroup={handleAddGroup}
              />

              <RuleLicenseSection
                onTry={tryException}
                licenseConfig={licenseConfig}
                isReadOnly={isReadOnly}
                onLicenseChange={handleLicenseChange}
                licenseOptions={licenseOptions}
                agencyOptions={agencyOptions}
                companyOptions={catalog.companyOptions}
                catalogStatus={catalog.status}
                onRefreshCatalog={catalog.reload}
                onAgencyChange={handleAgencyChange}
                excludedDeclarationsCount={catalog.excludedDeclarationsCount}
              />

              <RuleBonusSection
                rule={rule}
                isReadOnly={isReadOnly}
                onRuleChange={updateRule}
              />
              </>}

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
                saving={saving || warnings.some(warning => warning.kind === "license_exception")}
                canDeleteRule={collection.sets.length > 1}
                isDefaultRule={isDefaultRule}
                onSave={requestSave}
                onReset={handleReset}
                onExportCurrentRule={exportCurrentRule}
                onImportCurrentRule={importCurrentRule}
                onExportAllRules={exportAllRules}
                onImportAllRules={importAllRules}
                onDeleteRule={handleDeleteRule}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="history" className="focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
          <Card className="border-ds-border-subtle">
            <CardContent>
              <RulesHistoryPanel
                entries={historyEntries}
                loading={historyLoading}
                error={historyError}
                isReadOnly={isReadOnly}
                restoringId={restoringId}
                ruleSets={collection.sets}
                activeRuleId={activeTab}
                onRefresh={handleHistoryRefresh}
                onRestoreEntry={handleRestoreEntry}
                formatTimestamp={formatHistoryTimestamp}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="test" className="focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
          <Card className="border-ds-border-subtle">
            <CardContent>
            <RulesTestWorkspacePanel workspace={testWorkspace} agencyOptions={agencyOptions}
              declarationSearch={testDeclarations.search} onDeclarationSearch={testDeclarations.setSearch} />
            </CardContent>
          </Card>
        </TabsContent>
      </div>
    </Tabs>
    </PageLayout>
  );
}
