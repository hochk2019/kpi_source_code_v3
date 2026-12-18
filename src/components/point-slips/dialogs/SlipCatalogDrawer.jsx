import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Search, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { toast } from "@/shared/toast";
import {
  cloneCatalog,
  createCustomKey,
  diffSlipCatalog,
  formatCatalogDateTime,
  isValidCatalogUnit,
  normalizeCatalogSpaces,
  parseUnitInput,
  validateGroupName,
} from "../model/slipCatalogModel.js";
import { CATALOG as copy, fillCopy } from "../pointSlipsCopy.js";
import SlipCatalogGroupList from "./SlipCatalogGroupList.jsx";
import SlipCatalogHistoryTab from "./SlipCatalogHistoryTab.jsx";
import SlipTypeDialog from "./SlipTypeDialog.jsx";

function buildUnitInputMaps(catalog) {
  const units = {};
  const extras = {};
  for (const type of catalog?.types ?? []) {
    if (type.kind === "quantity") {
      units[type.key] = String(type.unit ?? 0);
      if (type.extraUnit !== null && type.extraUnit !== undefined) {
        extras[type.key] = String(type.extraUnit);
      }
    }
  }
  return { units, extras };
}

export default function SlipCatalogDrawer({
  open = false,
  api = null,
  onClose = () => {},
  onSaved = () => {},
}) {
  const [activeTab, setActiveTab] = useState("catalog");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [serverCatalog, setServerCatalog] = useState(null);
  const [draft, setDraft] = useState(null);
  const [canManage, setCanManage] = useState(false);
  const [canEditPoints, setCanEditPoints] = useState(false);

  const [unitInputs, setUnitInputs] = useState({});
  const [extraInputs, setExtraInputs] = useState({});
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const [typeDialog, setTypeDialog] = useState({ open: false, mode: "add", groupKey: "", type: null });
  const [addGroupOpen, setAddGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupError, setNewGroupError] = useState("");

  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveNote, setSaveNote] = useState("");
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveConflict, setSaveConflict] = useState(false);

  const [versions, setVersions] = useState([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState("");

  const closingRef = useRef(false);

  const loadCatalog = useCallback(async () => {
    if (!api?.getCatalog) return;
    setLoading(true);
    setLoadError("");
    try {
      const res = await api.getCatalog();
      const cat = cloneCatalog(res?.catalog);
      setServerCatalog(cat);
      setDraft(cloneCatalog(cat));
      const maps = buildUnitInputMaps(cat);
      setUnitInputs(maps.units);
      setExtraInputs(maps.extras);
      setCanManage(Boolean(res?.canManage));
      setCanEditPoints(Boolean(res?.canEditPoints));
    } catch (err) {
      setLoadError(err?.message ?? String(err));
    } finally {
      setLoading(false);
    }
  }, [api]);

  const loadVersions = useCallback(async () => {
    if (!api?.getCatalogVersions) return;
    setVersionsLoading(true);
    setVersionsError("");
    try {
      const res = await api.getCatalogVersions();
      setVersions(Array.isArray(res?.versions) ? res.versions : []);
    } catch (err) {
      setVersionsError(err?.message ?? String(err));
    } finally {
      setVersionsLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (!open) return;
    setActiveTab("catalog");
    setSearchQuery("");
    setShowArchived(false);
    setSaveDialogOpen(false);
    setAddGroupOpen(false);
    setTypeDialog({ open: false, mode: "add", groupKey: "", type: null });
    void loadCatalog();
  }, [open, loadCatalog]);

  useEffect(() => {
    if (open && activeTab === "history") {
      void loadVersions();
    }
  }, [open, activeTab, loadVersions]);

  const hasInvalidPointInput = useMemo(() => {
    for (const type of draft?.types ?? []) {
      if (type.kind !== "quantity") continue;
      const raw = unitInputs[type.key];
      if (raw !== undefined && !isValidCatalogUnit(parseUnitInput(raw))) return true;
      if (type.extraUnit !== null && type.extraUnit !== undefined) {
        const extraRaw = extraInputs[type.key];
        if (extraRaw !== undefined && !isValidCatalogUnit(parseUnitInput(extraRaw))) return true;
      }
    }
    return false;
  }, [draft, unitInputs, extraInputs]);

  const changes = useMemo(() => {
    if (!serverCatalog || !draft) return [];
    return diffSlipCatalog(serverCatalog, draft);
  }, [serverCatalog, draft]);

  const hasChanges = changes.length > 0;
  const canEditAny = canManage || canEditPoints;

  const guard = useUnsavedChangesGuard({
    dirty: open && hasChanges,
    title: copy.discardTitle,
    message: copy.discardMessage,
    confirmLabel: copy.discardConfirm,
    guardBrowserUnload: false,
  });

  const requestClose = async () => {
    if (saveBusy || closingRef.current) return;
    closingRef.current = true;
    try {
      await guard.guardNavigation(() => onClose());
    } finally {
      closingRef.current = false;
    }
  };

  const resetDraft = () => {
    if (!serverCatalog) return;
    const copyCat = cloneCatalog(serverCatalog);
    setDraft(copyCat);
    const maps = buildUnitInputMaps(copyCat);
    setUnitInputs(maps.units);
    setExtraInputs(maps.extras);
  };

  const handleUnitChange = (key, raw) => {
    setUnitInputs((prev) => ({ ...prev, [key]: raw }));
    const parsed = parseUnitInput(raw);
    if (!isValidCatalogUnit(parsed)) return;
    const rounded = Math.round(parsed * 100) / 100;
    setDraft((prev) => ({
      ...prev,
      types: prev.types.map((t) => (t.key === key ? { ...t, unit: rounded } : t)),
    }));
  };

  const handleExtraChange = (key, raw) => {
    setExtraInputs((prev) => ({ ...prev, [key]: raw }));
    const parsed = parseUnitInput(raw);
    if (!isValidCatalogUnit(parsed)) return;
    const rounded = Math.round(parsed * 100) / 100;
    setDraft((prev) => ({
      ...prev,
      types: prev.types.map((t) => (t.key === key ? { ...t, extraUnit: rounded } : t)),
    }));
  };

  const handleRenameGroup = (groupKey, nextName) => {
    setDraft((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => (g.key === groupKey ? { ...g, name: nextName } : g)),
    }));
  };

  const handleDeleteGroup = (groupKey) => {
    setDraft((prev) => ({
      ...prev,
      groups: prev.groups.filter((g) => g.key !== groupKey),
    }));
  };

  const handleAddGroupSubmit = (event) => {
    event.preventDefault();
    const err = validateGroupName(newGroupName, draft?.groups ?? []);
    if (err) {
      setNewGroupError(err);
      return;
    }
    const clean = normalizeCatalogSpaces(newGroupName);
    const nextOrder = Math.max(-1, ...(draft?.groups ?? []).map((g) => Number(g.order) || 0)) + 1;
    setDraft((prev) => ({
      ...prev,
      groups: [...prev.groups, { key: createCustomKey("group"), name: clean, order: nextOrder, system: false }],
    }));
    setAddGroupOpen(false);
    setNewGroupName("");
    setNewGroupError("");
  };

  const handleRenameType = (typeKey, nextName) => {
    setDraft((prev) => ({
      ...prev,
      types: prev.types.map((t) => (t.key === typeKey ? { ...t, name: nextName } : t)),
    }));
  };

  const handleSaveTypeDialog = (fields) => {
    if (typeDialog.mode === "edit" && typeDialog.type) {
      const targetKey = typeDialog.type.key;
      setDraft((prev) => {
        const oldType = prev.types.find((t) => t.key === targetKey);
        const groupChanged = oldType && oldType.group !== fields.group;
        const maxOrderInNextGroup = Math.max(
          -1,
          ...prev.types.filter((t) => t.group === fields.group).map((t) => Number(t.order) || 0),
        );
        return {
          ...prev,
          types: prev.types.map((t) => {
            if (t.key !== targetKey) return t;
            return {
              ...t,
              name: fields.name,
              group: t.system ? t.group : fields.group,
              order: groupChanged ? maxOrderInNextGroup + 1 : t.order,
              unit: t.kind === "grade" ? null : fields.unit,
              extraUnit: fields.extraUnit,
              needsDeclaration: t.system ? t.needsDeclaration : fields.needsDeclaration,
              fault: t.system ? t.fault : fields.fault,
              noteRequired: t.system ? t.noteRequired : fields.noteRequired,
            };
          }),
        };
      });
      if (typeDialog.type.kind === "quantity") {
        setUnitInputs((prev) => ({ ...prev, [targetKey]: String(fields.unit) }));
        if (fields.extraUnit !== null && fields.extraUnit !== undefined) {
          setExtraInputs((prev) => ({ ...prev, [targetKey]: String(fields.extraUnit) }));
        }
      }
    } else {
      const newKey = createCustomKey("custom");
      const maxOrder = Math.max(
        -1,
        ...(draft?.types ?? []).filter((t) => t.group === fields.group).map((t) => Number(t.order) || 0),
      );
      const created = {
        key: newKey,
        category: newKey,
        group: fields.group,
        name: fields.name,
        kind: "quantity",
        unit: fields.unit,
        extraUnit: null,
        licenseCode: null,
        needsDeclaration: fields.needsDeclaration,
        fault: fields.fault,
        noteRequired: fields.noteRequired,
        deductDeclarationPoints: false,
        system: false,
        status: "active",
        order: maxOrder + 1,
        aliases: [],
        usage: 0,
      };
      setDraft((prev) => ({
        ...prev,
        types: [...prev.types, created],
      }));
      setUnitInputs((prev) => ({ ...prev, [newKey]: String(fields.unit) }));
    }
    setTypeDialog({ open: false, mode: "add", groupKey: "", type: null });
  };

  const handleMoveType = (typeKey, delta) => {
    setDraft((prev) => {
      const target = prev.types.find((t) => t.key === typeKey);
      if (!target) return prev;
      const groupTypes = prev.types
        .filter((t) => t.group === target.group)
        .sort((a, b) => a.order - b.order);
      const idx = groupTypes.findIndex((t) => t.key === typeKey);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= groupTypes.length) return prev;
      const reordered = [...groupTypes];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(nextIdx, 0, moved);
      const orderByKey = new Map(reordered.map((t, i) => [t.key, i]));
      return {
        ...prev,
        types: prev.types.map((t) => (orderByKey.has(t.key) ? { ...t, order: orderByKey.get(t.key) } : t)),
      };
    });
  };

  const handleToggleArchiveType = (typeKey) => {
    setDraft((prev) => ({
      ...prev,
      types: prev.types.map((t) =>
        t.key === typeKey ? { ...t, status: t.status === "archived" ? "active" : "archived" } : t,
      ),
    }));
  };

  const handleDeleteType = (typeKey) => {
    setDraft((prev) => ({
      ...prev,
      types: prev.types.filter((t) => t.key !== typeKey),
    }));
  };

  const openSaveDialog = () => {
    setSaveNote("");
    setSaveError("");
    setSaveConflict(false);
    setSaveDialogOpen(true);
  };

  const submitSave = async (event) => {
    event.preventDefault();
    if (!draft || !serverCatalog || saveBusy) return;
    setSaveBusy(true);
    setSaveError("");
    setSaveConflict(false);
    try {
      const payload = {
        baseVersion: serverCatalog.version,
        groups: draft.groups,
        types: draft.types.map((type) => {
          const rest = { ...type };
          delete rest.usage;
          return rest;
        }),
        note: saveNote.trim(),
      };
      const res = await api.saveCatalog(payload);
      const nextCat = cloneCatalog(res?.catalog);
      setServerCatalog(nextCat);
      setDraft(cloneCatalog(nextCat));
      const maps = buildUnitInputMaps(nextCat);
      setUnitInputs(maps.units);
      setExtraInputs(maps.extras);
      setSaveDialogOpen(false);
      const ver = res?.version?.version ?? nextCat.version;
      toast.success(fillCopy(copy.toastSaved, { version: ver }), { prefix: false });
      void loadVersions();
      onSaved();
    } catch (err) {
      const isConflict = err?.status === 409 || err?.code === "catalog_conflict";
      setSaveConflict(isConflict);
      setSaveError(isConflict ? (err?.message || copy.conflictError) : (err?.message ?? String(err)));
    } finally {
      setSaveBusy(false);
    }
  };

  const handleRestored = (res) => {
    if (res?.catalog) {
      const nextCat = cloneCatalog(res.catalog);
      setServerCatalog(nextCat);
      setDraft(cloneCatalog(nextCat));
      const maps = buildUnitInputMaps(nextCat);
      setUnitInputs(maps.units);
      setExtraInputs(maps.extras);
    } else {
      void loadCatalog();
    }
    void loadVersions();
    onSaved();
  };

  const subtitle = serverCatalog
    ? serverCatalog.savedAt
      ? fillCopy(copy.subtitle, {
          version: serverCatalog.version,
          at: formatCatalogDateTime(serverCatalog.savedAt),
          actor: serverCatalog.savedBy ?? "",
        })
      : fillCopy(copy.subtitleNoTime, {
          version: serverCatalog.version,
          actor: serverCatalog.savedBy ?? "",
        })
    : "";

  const permissionNotice = !canManage
    ? canEditPoints
      ? copy.noticePointsOnly
      : copy.noticeReadOnly
    : "";

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => (!next ? void requestClose() : null)}>
        <DialogContent
          hideClose
          className="fixed inset-y-0 top-0 right-0 left-auto flex h-full w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 border-ds-border-subtle bg-ds-surface-overlay p-0 text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-[720px] sm:border-l"
          aria-label={copy.title}
        >
          <div className="flex items-start justify-between gap-3 border-b border-ds-border-subtle px-5 pt-4 pb-3">
            <div className="min-w-0">
              <DialogTitle className="text-lg font-semibold text-ds-text-primary">
                {copy.title}
              </DialogTitle>
              {subtitle ? (
                <p className="mt-0.5 text-sm text-ds-text-secondary">{subtitle}</p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label={copy.closeAria}
              onClick={() => void requestClose()}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ds-text-secondary hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            >
              <XIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 flex-1 flex-col gap-0">
            <div className="border-b border-ds-border-subtle px-5 pt-2">
              <TabsList unstyled className="flex items-center gap-4">
                <TabsTrigger
                  unstyled
                  value="catalog"
                  className="min-h-9 border-b-2 border-transparent px-1 pb-2 text-sm font-medium text-ds-text-secondary transition-colors hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring data-[state=active]:border-ds-accent data-[state=active]:font-semibold data-[state=active]:text-ds-accent-strong"
                >
                  {copy.tabCatalog}
                </TabsTrigger>
                <TabsTrigger
                  unstyled
                  value="history"
                  className="min-h-9 border-b-2 border-transparent px-1 pb-2 text-sm font-medium text-ds-text-secondary transition-colors hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring data-[state=active]:border-ds-accent data-[state=active]:font-semibold data-[state=active]:text-ds-accent-strong"
                >
                  {copy.tabHistory}
                </TabsTrigger>
              </TabsList>
            </div>

            {permissionNotice ? (
              <p className="border-b border-ds-border-subtle bg-ds-surface-muted/50 px-5 py-2 text-sm text-ds-text-muted">
                {permissionNotice}
              </p>
            ) : null}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
              <TabsContent value="catalog" className="mt-0 flex flex-col gap-3">
                {loading && !draft ? (
                  <p className="py-6 text-sm text-ds-text-muted">{copy.loading}</p>
                ) : loadError && !draft ? (
                  <div className="flex flex-col items-start gap-2 py-4">
                    <p role="alert" className="text-sm text-ds-destructive-text">
                      {loadError}
                    </p>
                    <Button type="button" variant="outline" size="sm" onClick={() => void loadCatalog()}>
                      {copy.reload}
                    </Button>
                  </div>
                ) : draft ? (
                  <>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="relative min-w-[180px] flex-1">
                        <Search
                          className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-ds-text-muted"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          aria-label={copy.searchPlaceholder}
                          placeholder={copy.searchPlaceholder}
                          value={searchQuery}
                          onChange={(event) => setSearchQuery(event.target.value)}
                          className="h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card pr-3 pl-8 text-sm text-ds-text-primary placeholder:text-ds-text-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
                        />
                      </div>
                      <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm text-ds-text-secondary">
                        <Checkbox
                          checked={showArchived}
                          onCheckedChange={(checked) => setShowArchived(Boolean(checked))}
                          aria-label={copy.showArchived}
                        />
                        <span>{copy.showArchived}</span>
                      </label>
                      {canManage ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setNewGroupName("");
                            setNewGroupError("");
                            setAddGroupOpen(true);
                          }}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          {copy.addGroup}
                        </Button>
                      ) : null}
                    </div>

                    <SlipCatalogGroupList
                      serverCatalog={serverCatalog}
                      draft={draft}
                      searchQuery={searchQuery}
                      showArchived={showArchived}
                      canManage={canManage}
                      canEditPoints={canEditPoints}
                      unitInputs={unitInputs}
                      extraInputs={extraInputs}
                      onUnitChange={handleUnitChange}
                      onExtraChange={handleExtraChange}
                      onRenameGroup={handleRenameGroup}
                      onDeleteGroup={handleDeleteGroup}
                      onRenameType={handleRenameType}
                      onAddType={(groupKey) => setTypeDialog({ open: true, mode: "add", groupKey, type: null })}
                      onEditType={(type) => setTypeDialog({ open: true, mode: "edit", groupKey: type.group, type })}
                      onMoveType={handleMoveType}
                      onToggleArchiveType={handleToggleArchiveType}
                      onDeleteType={handleDeleteType}
                    />
                  </>
                ) : null}
              </TabsContent>

              <TabsContent value="history" className="mt-0">
                <SlipCatalogHistoryTab
                  versions={versions}
                  loading={versionsLoading}
                  error={versionsError}
                  currentVersion={serverCatalog?.version ?? 0}
                  baseVersion={serverCatalog?.version ?? 0}
                  canManage={canManage}
                  hasChanges={hasChanges}
                  onRetry={() => void loadVersions()}
                  onFetchVersion={(ver) => api.getCatalogVersion(ver)}
                  onRestoreVersion={(ver, body) => api.restoreCatalogVersion(ver, body)}
                  onRestored={handleRestored}
                  onReloadCatalog={() => void loadCatalog()}
                />
              </TabsContent>
            </div>
          </Tabs>

          {canEditAny && draft ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ds-border-subtle bg-ds-surface-overlay px-5 py-3">
              <p className="min-w-0 flex-1 text-xs text-ds-text-muted">{copy.saveBarNote}</p>
              <div className="flex shrink-0 items-center gap-2">
                {hasChanges ? (
                  <span className="text-xs font-medium text-ds-text-secondary tabular-nums">
                    {fillCopy(copy.unsavedCount, { n: changes.length })}
                  </span>
                ) : null}
                <Button type="button" variant="outline" size="sm" disabled={!hasChanges} onClick={resetDraft}>
                  {copy.undo}
                </Button>
                <Button type="button" size="sm" disabled={!hasChanges || hasInvalidPointInput} onClick={openSaveDialog}>
                  {copy.save}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <SlipTypeDialog
        open={typeDialog.open}
        mode={typeDialog.mode}
        initialGroup={typeDialog.groupKey}
        editingType={typeDialog.type}
        groups={draft?.groups ?? []}
        allTypes={draft?.types ?? []}
        onClose={() => setTypeDialog({ open: false, mode: "add", groupKey: "", type: null })}
        onSave={handleSaveTypeDialog}
      />

      <Dialog open={addGroupOpen} onOpenChange={(next) => (!next ? setAddGroupOpen(false) : null)}>
        <DialogContent className="sm:max-w-[420px]" aria-label={copy.addGroupTitle}>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">
            {copy.addGroupTitle}
          </DialogTitle>
          <form className="flex flex-col gap-3" onSubmit={handleAddGroupSubmit}>
            <div className="flex flex-col gap-1">
              <label htmlFor="catalog-new-group-name" className="text-sm font-medium text-ds-text-primary">
                {copy.groupNameLabel}
              </label>
              <input
                id="catalog-new-group-name"
                type="text"
                maxLength={60}
                value={newGroupName}
                aria-invalid={Boolean(newGroupError)}
                onChange={(event) => {
                  setNewGroupName(event.target.value);
                  if (newGroupError) setNewGroupError("");
                }}
                className="h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
              />
              {newGroupError ? (
                <p role="alert" className="text-xs text-ds-destructive-text">
                  {newGroupError}
                </p>
              ) : null}
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setAddGroupOpen(false)}>
                {copy.cancel}
              </Button>
              <Button type="submit" size="sm">
                {copy.addToDraft}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={saveDialogOpen} onOpenChange={(next) => (!next && !saveBusy ? setSaveDialogOpen(false) : null)}>
        <DialogContent className="sm:max-w-[480px]" aria-label={copy.saveDialogTitle}>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">
            {copy.saveDialogTitle}
          </DialogTitle>
          <DialogDescription className="sr-only">{copy.saveBarNote}</DialogDescription>
          <form className="flex flex-col gap-3" onSubmit={submitSave}>
            <ul className="flex max-h-[280px] flex-col gap-1 overflow-y-auto rounded-md border border-ds-border-subtle bg-ds-surface-muted/40 p-3 text-sm text-ds-text-primary">
              {changes.map((line, index) => (
                <li key={`diff-${index}`}>{line}</li>
              ))}
            </ul>
            <div className="flex flex-col gap-1">
              <label htmlFor="catalog-save-note" className="text-sm font-medium text-ds-text-primary">
                {copy.versionNoteLabel}
              </label>
              <input
                id="catalog-save-note"
                type="text"
                maxLength={200}
                value={saveNote}
                onChange={(event) => setSaveNote(event.target.value)}
                className="h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
              />
            </div>

            {saveError ? (
              <div className="flex flex-col gap-2">
                <p role="alert" className="text-sm text-ds-destructive-text">
                  {saveError}
                </p>
                {saveConflict ? (
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSaveDialogOpen(false);
                        void loadCatalog();
                      }}
                    >
                      {copy.reloadCatalog}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saveBusy}
                onClick={() => setSaveDialogOpen(false)}
              >
                {copy.backToEdit}
              </Button>
              <Button type="submit" size="sm" disabled={saveBusy}>
                {saveBusy ? copy.saving : copy.saveVersionBtn}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
