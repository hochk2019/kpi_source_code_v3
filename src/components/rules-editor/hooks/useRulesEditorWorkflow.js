import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppDialog } from "@/hooks/useAppDialog";

import { toast } from "@/shared/toast";
import {
  addRuleSet,
  createRuleTemplate,
  deleteRule,
  exportRuleCollection,
  fetchRulesHistoryFromServer,
  getRulesHistory,
  loadRuleSets,
  loadRules,
  restoreRuleCollection,
  restoreRuleVersion,
  saveRules,
  setDefaultRule,
  computeKPI,
  previewRuleReconcile,
  buildInForceApplyLabel,
  loadRuleTimeline,
  rulesForRow,
} from "@/lib/rules.js";
import { applyPlannedEntry, isYmd, planSupersede, vietnamYmd } from "../../../../packages/domain/src/ruleTimeline.js";
import { RULE_IMPACT_WARNINGS } from "@/components/rules-editor/rulesEditorCopy.js";
import { RULES_KEY } from "@/lib/store.js";
import { refreshSharedKeys } from "@/lib/storageClient.js";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { diffRuleSets } from "@/components/rules-editor/model/ruleDiff.js";
import { summarizeRuleImpact } from "@/components/rules-editor/model/ruleImpact.js";
import {
  buildDiscardChangesQuestion,
  buildRuleSaveMessage,
} from "@/components/rules-editor/model/ruleSaveMessage.js";

function downloadJson(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export default function useRulesEditorWorkflow({ canEdit = true, currentUser = null, data = [] }) {
  const { alert, confirm } = useAppDialog();
  const actor = currentUser?.username || "guest";
  // Chế độ chỉnh sửa: dù có quyền, mặc định trang ở dạng chỉ xem;
  // người dùng phải bấm "Chỉnh sửa" mới mở khóa form (tránh sửa nhầm).
  const [editMode, setEditMode] = useState(false);
  const isReadOnly = !canEdit || !editMode;

  const [version, setVersion] = useState(0);
  const [collection, setCollection] = useState(() => loadRuleSets());
  const [activeTab, setActiveTab] = useState(collection.activeId);
  const [rule, setRule] = useState(() => loadRules(collection.activeId));
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  const collectionRef = useRef(collection);
  useEffect(() => {
    collectionRef.current = collection;
  }, [collection]);

  const [historyEntries, setHistoryEntries] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyReloadToken, setHistoryReloadToken] = useState(0);
  const [restoringId, setRestoringId] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const writeCountRef = useRef(0);

  // Mỗi lúc chỉ một lệnh ghi: đang chờ máy chủ thì bỏ qua lần bấm tiếp theo (trả null).
  // Trả { ok: true, value } khi máy chủ xác nhận, { ok: false, error } khi lỗi; nơi gọi chỉ đổi màn hình khi ok.
  const runWrite = useCallback(async (work) => {
    if (savingRef.current) return null;
    savingRef.current = true;
    setSaving(true);
    writeCountRef.current += 1;
    try {
      return { ok: true, value: await work() };
    } catch (error) {
      console.error(error);
      return { ok: false, error };
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, []);

  const [configTab, setConfigTab] = useState("groups");

  const [simResult, setSimResult] = useState(null);
  const [simError, setSimError] = useState("");
  const [simRunning, setSimRunning] = useState(false);

  // Cache chỉ ở trong bộ nhớ: mở trang phải nạp lại bộ quy tắc từ máy chủ.
  // Chỉ nạp lại khi GET thành công và dữ liệu thật sự khác; đang sửa (dirty)
  // hoặc đang chờ lưu thì không ghi đè lên bản nháp.
  useEffect(() => {
    let cancelled = false;
    refreshSharedKeys([RULES_KEY])
      .catch((error) => console.warn('Không thể tải quy tắc KPI từ máy chủ', error))
      .then((results) => {
        if (cancelled || dirtyRef.current || savingRef.current) return;
        if (writeCountRef.current !== 0) return;
        if (!Object.hasOwn(results ?? {}, RULES_KEY)) return;
        const next = loadRuleSets();
        if (JSON.stringify(next) === JSON.stringify(collectionRef.current)) return;
        setVersion((value) => value + 1);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const nextCollection = loadRuleSets();
    setCollection(nextCollection);
    const currentTabValid = nextCollection.sets.some((entry) => entry.id === activeTab);
    const tabId = currentTabValid ? activeTab : nextCollection.activeId;

    if (tabId !== activeTab) {
      setActiveTab(tabId);
    }

    setRule(loadRules(tabId));
    setDirty(false);
  }, [version, activeTab]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    setHistoryLoading(true);

    fetchRulesHistoryFromServer({ signal: controller.signal })
      .then((entries) => {
        if (cancelled) return;
        const list = Array.isArray(entries) && entries.length > 0 ? entries : getRulesHistory();
        setHistoryEntries(list);
        setHistoryError("");
      })
      .catch((error) => {
        if (cancelled) return;
        const fallback = getRulesHistory();
        setHistoryEntries(fallback);

        if (!controller.signal.aborted) {
          setHistoryError(error?.message || "Không thể tải lịch sử quy tắc KPI từ máy chủ.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setHistoryLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [historyReloadToken, version]);

  const handleHistoryRefresh = useCallback(() => {
    setHistoryReloadToken((token) => token + 1);
  }, []);

  // `version` đổi sau mỗi lần lưu/nạp lại: bản đã lưu phải đọc lại từ cache, nếu không số thay đổi sẽ sai sau khi lưu.
  const savedSnapshot = useMemo(() => {
    try {
      return rule?.id ? loadRules(rule.id) : null;
    } catch (error) {
      console.warn("Không thể đọc snapshot bộ quy tắc hiện tại", error);
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version đánh dấu cache đã đổi sau khi lưu/nạp lại, phải đọc lại
  }, [rule?.id, version]);

  const changes = useMemo(() => (savedSnapshot ? diffRuleSets(savedSnapshot, rule) : []), [savedSnapshot, rule]);
  const changeCount = changes.length;
  // Rời trang (tải lại, đóng tab) khi còn thay đổi chưa lưu: trình duyệt hỏi lại.
  useUnsavedChangesGuard({ dirty: changeCount > 0 && !isReadOnly });

  const [impactOpen, setImpactOpen] = useState(false);
  const [impactPreview, setImpactPreview] = useState({ status: "idle", data: null, error: "" });
  const previewRequestRef = useRef(0);
  // Ngày hiệu lực của lần lưu (design 6.2 spec kpi-date-effective-scoring): mặc định hôm nay giờ Việt,
  // reset mỗi lần mở hộp thoại. Máy chủ ghi mốc lịch theo ngày này.
  const [effectiveFrom, setEffectiveFrom] = useState(() => vietnamYmd(new Date()));

  // Bản xem trước tác động theo lịch: mỗi tờ khai chấm bằng bộ quy tắc của ngày tờ khai,
  // trước và sau khi áp bản nháp từ effectiveFrom. Lịch rỗng thì tự tổng hợp mốc gốc từ bản đã lưu
  // — y hệt máy chủ làm trong giao dịch lưu đầu tiên (T4), nếu không các tờ trước ngày áp dụng bị tính sai.
  const impactPlan = useMemo(() => {
    if (!impactOpen) return null;
    const today = vietnamYmd(new Date());
    const timeline = loadRuleTimeline();
    const baseTimeline = timeline.length > 0
      ? timeline
      : savedSnapshot
        ? [{ id: "baseline-preview", effectiveFrom: null, rules: savedSnapshot, savedAt: "z" }]
        : [];
    const planned = applyPlannedEntry(baseTimeline, {
      id: "draft",
      effectiveFrom,
      rules: rule,
      savedAt: "z",
    });
    const before = (row) => rulesForRow(row, { timeline: baseTimeline, fallback: savedSnapshot, today });
    const after = (row) => rulesForRow(row, { timeline: planned, fallback: rule, today });
    return { baseTimeline, before, after, today };
  }, [impactOpen, effectiveFrom, rule, savedSnapshot]);

  const impact = useMemo(
    () => (impactPlan ? summarizeRuleImpact(data, impactPlan.before, impactPlan.after, computeKPI) : null),
    [impactPlan, data]
  );

  // Cảnh báo (design 6.2): thay thế mốc đang áp dụng; ngày quá khứ làm N tờ đổi điểm; ngày tương lai.
  const impactWarnings = useMemo(() => {
    if (!impactPlan || !isYmd(effectiveFrom)) return [];
    const { baseTimeline, before, after, today } = impactPlan;
    const warnings = [];
    const supersededIds = planSupersede(baseTimeline, effectiveFrom);
    if (supersededIds.length > 0) {
      const earliest = baseTimeline
        .filter((entry) => supersededIds.includes(entry.id) && isYmd(entry.effectiveFrom))
        .map((entry) => entry.effectiveFrom)
        .sort()[0];
      if (earliest) warnings.push(RULE_IMPACT_WARNINGS.supersede(earliest));
    }
    if (effectiveFrom < today) {
      let changed = 0;
      for (const row of data || []) {
        const beforePoint = computeKPI(row, before(row));
        const afterPoint = computeKPI(row, after(row));
        if (Math.round(afterPoint * 10) / 10 !== Math.round(beforePoint * 10) / 10) changed += 1;
      }
      if (changed > 0) warnings.push(RULE_IMPACT_WARNINGS.rowsChanged(changed, effectiveFrom));
    }
    if (effectiveFrom > today) {
      warnings.push(RULE_IMPACT_WARNINGS.future(effectiveFrom));
    }
    return warnings;
  }, [impactPlan, effectiveFrom, data]);

  const impactDialog = useMemo(
    () => ({ open: impactOpen, impact, preview: impactPreview, effectiveFrom, warnings: impactWarnings }),
    [impactOpen, impact, impactPreview, effectiveFrom, impactWarnings]
  );

  // Nhãn "Đang áp dụng từ…" của bộ đang áp dụng (design 6.4): theo mốc lịch phủ hôm nay; bộ khác thì không hiển thị.
  const inForceApplyLabel = useMemo(() => {
    if (collection.activeId !== rule?.id) return null;
    return buildInForceApplyLabel({
      timeline: loadRuleTimeline(),
      applyFrom: savedSnapshot?.applyFrom || rule?.applyFrom || "",
      today: vietnamYmd(new Date()),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version đổi sau khi lưu/nạp lại thì lịch đã đổi, phải tính lại nhãn
  }, [collection.activeId, rule?.id, savedSnapshot?.applyFrom, rule?.applyFrom, version]);

  const currentVersion = Number.isFinite(Number(rule?.version)) ? Number(rule.version) : null;
  const savedVersion = Number.isFinite(Number(savedSnapshot?.version))
    ? Number(savedSnapshot.version)
    : null;

  const runSimulation = useCallback(() => {
    if (!data.length) {
      setSimError("Không có dữ liệu tờ khai để mô phỏng.");
      setSimResult(null);
      return;
    }

    setSimRunning(true);
    setSimError("");

    try {
      const summarize = (targetRule) => {
        if (!targetRule) return null;

        let total = 0;
        for (const row of data) {
          total += computeKPI(row, targetRule);
        }

        return {
          version: Number(targetRule.version) || 0,
          total,
          average: data.length ? total / data.length : 0,
          count: data.length,
          name: targetRule.name || targetRule.id || "Bộ quy tắc",
        };
      };

      const preview = summarize(rule);
      const baseline = savedSnapshot ? summarize(savedSnapshot) : null;

      setSimResult({
        preview,
        baseline,
        difference: baseline && preview ? preview.total - baseline.total : null,
      });
    } catch (error) {
      console.error("DEBUG: runSimulation Error:", error);
      setSimError(error?.message || "Không thể mô phỏng KPI với bộ quy tắc hiện tại.");
      setSimResult(null);
    } finally {
      setSimRunning(false);
    }
  }, [data, rule, savedSnapshot]);

  const enterEditMode = useCallback(() => {
    if (!canEdit) return;
    setEditMode(true);
  }, [canEdit]);

  // Thoát chế độ chỉnh sửa: có thay đổi chưa lưu thì hỏi xác nhận, đồng ý là hủy bản nháp.
  const exitEditMode = useCallback(async () => {
    if (!editMode) return;
    if (changeCount > 0) {
      const proceed = await confirm(buildDiscardChangesQuestion(changeCount), {
        confirmLabel: "Bỏ thay đổi",
        cancelLabel: "Ở lại",
        variant: "destructive",
      });
      if (!proceed) return;
    }
    setRule(loadRules(activeTab));
    setDirty(false);
    setEditMode(false);
  }, [editMode, changeCount, confirm, activeTab]);

  const handleRestoreEntry = useCallback(async (entry) => {
    if (isReadOnly) {
      await alert("Bạn không có quyền khôi phục phiên bản quy tắc.");
      return;
    }

    if (!entry?.snapshot) {
      await alert("Phiên bản lịch sử không hợp lệ.");
      return;
    }

    const targetName = entry.snapshot.name || entry.snapshot.id || "Bộ quy tắc";
    const targetVersion = entry.snapshot.version || "—";
    const confirmMessage = `Khôi phục phiên bản ${targetVersion} của ${targetName}?`;

    if (!await confirm(confirmMessage)) {
      return;
    }

    const identifier = entry.id || entry.snapshot.id || `${entry.updatedAt || ""}`;
    const outcome = await runWrite(async () => {
      setRestoringId(identifier);
      try {
        return await restoreRuleVersion(entry.snapshot, {
          actor,
          setAsDefault: collection.activeId === (entry.snapshot.id || ""),
        });
      } finally {
        setRestoringId("");
      }
    });
    if (!outcome) return;
    if (!outcome.ok) {
      await alert(outcome.error?.message || "Không thể khôi phục phiên bản đã chọn.");
      return;
    }

    const restored = outcome.value;
    setVersion((prev) => prev + 1);
    setDirty(false);
    toast.success(`Đã khôi phục phiên bản ${restored.version} của ${restored.name}.`);
  }, [actor, collection.activeId, isReadOnly, alert, confirm, runWrite]);

  const handleSelectTab = useCallback(async (ruleId) => {
    if (ruleId === activeTab) return;

    if (changeCount > 0 && !isReadOnly) {
      const proceed = await confirm(buildDiscardChangesQuestion(changeCount), {
        confirmLabel: "Bỏ thay đổi",
        cancelLabel: "Ở lại",
        variant: "destructive",
      });
      if (!proceed) return;
    }

    setActiveTab(ruleId);
    setRule(loadRules(ruleId));
    setDirty(false);
  }, [activeTab, changeCount, isReadOnly, confirm]);

  const updateRule = useCallback((updater) => {
    setRule((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      return next;
    });
    setDirty(true);
  }, []);

  // Ghi thật lên máy chủ ("Lưu và áp dụng" của hộp thoại tác động, hoặc "Lưu" của bộ không đang áp dụng).
  const handleSave = useCallback(async () => {
    if (isReadOnly) {
      await alert("Bạn không có quyền chỉnh sửa quy tắc KPI.");
      return;
    }

    const outcome = await runWrite(() =>
      saveRules(rule, {
        actor,
        setAsDefault: collection.activeId === rule.id,
        returnResult: true,
        effectiveFrom: collection.activeId === rule.id ? effectiveFrom : undefined,
      })
    );
    if (!outcome) return;
    if (!outcome.ok) {
      // Lỗi: giữ nguyên bản nháp đang sửa để người dùng thử lại.
      await alert(outcome.error?.message || "Không thể lưu bộ quy tắc.");
      return;
    }

    setImpactOpen(false);
    setVersion((prev) => prev + 1);
    setEditMode(false);
    await alert(
      buildRuleSaveMessage({
        name: rule.name,
        licenseReconcile: outcome.value?.licenseReconcile ?? null,
        applyFrom: rule.applyFrom,
        effectiveFrom: collection.activeId === rule.id ? effectiveFrom : undefined,
      })
    );
  }, [actor, collection.activeId, isReadOnly, rule, alert, runWrite, effectiveFrom]);

  // Nút "Lưu": bộ đang áp dụng thì mở hộp thoại tác động và xem trước đối chiếu trên máy chủ; bộ khác thì lưu thẳng.
  const requestSave = useCallback(async () => {
    if (isReadOnly) {
      await alert("Bạn không có quyền chỉnh sửa quy tắc KPI.");
      return;
    }
    if (collection.activeId !== rule.id) {
      await handleSave();
      return;
    }

    const requestId = ++previewRequestRef.current;
    setEffectiveFrom(vietnamYmd(new Date()));
    setImpactOpen(true);
    setImpactPreview({ status: "loading", data: null, error: "" });
    try {
      const data = await previewRuleReconcile(rule);
      if (previewRequestRef.current !== requestId) return;
      setImpactPreview({ status: "ready", data, error: "" });
    } catch (error) {
      if (previewRequestRef.current !== requestId) return;
      setImpactPreview({ status: "error", data: null, error: error?.message || "Máy chủ không trả lời." });
    }
  }, [collection.activeId, isReadOnly, rule, alert, handleSave]);

  const closeImpactDialog = useCallback(() => {
    previewRequestRef.current += 1;
    setImpactOpen(false);
  }, []);

  const handleReset = useCallback(() => {
    if (isReadOnly) return;
    setRule(loadRules(activeTab));
    setDirty(false);
  }, [activeTab, isReadOnly]);

  const handleSetDefaultButton = useCallback(async () => {
    if (collection.activeId === rule.id) return;
    const outcome = await runWrite(() => setDefaultRule(rule.id, { actor }));
    if (!outcome) return;
    if (!outcome.ok) {
      await alert(outcome.error?.message || "Không thể đặt bộ quy tắc mặc định.");
      return;
    }

    setCollection(outcome.value);
    await alert(`Đã đặt "${rule.name}" làm bộ quy tắc mặc định.`);
  }, [actor, collection.activeId, rule.id, rule.name, alert, runWrite]);

  const handleDeleteRule = useCallback(async () => {
    if (isReadOnly || !rule?.id) return;
    if (collection.sets.length <= 1) {
      await alert("Không thể xóa bộ quy tắc cuối cùng.");
      return;
    }

    const confirmMessage = `Bạn chắc chắn muốn xóa bộ quy tắc "${rule.name || rule.id}"?`;
    if (!await confirm(confirmMessage, { variant: "destructive", confirmLabel: "Xóa" })) {
      return;
    }

    const removedName = rule.name || rule.id;
    const outcome = await runWrite(() => deleteRule(rule.id, { actor }));
    if (!outcome) return;
    if (!outcome.ok) {
      await alert(outcome.error?.message || "Không thể xóa bộ quy tắc.");
      return;
    }

    const updated = outcome.value;
    setCollection(updated);
    const nextActiveId = updated.activeId || updated.sets[0]?.id || null;
    if (nextActiveId) {
      setActiveTab(nextActiveId);
      setRule(loadRules(nextActiveId));
    } else {
      setRule(loadRules());
    }
    setDirty(false);
    setVersion((prev) => prev + 1);
    await alert(`Đã xóa bộ quy tắc ${removedName}.`);
  }, [actor, collection.sets.length, isReadOnly, rule, alert, confirm, runWrite]);

  const exportCurrentRule = useCallback(() => {
    downloadJson(`${rule.name || "kpi_rules"}.json`, rule);
  }, [rule]);

  const importCurrentRule = useCallback((event) => {
    if (isReadOnly) {
      toast.error("Bạn không có quyền import quy tắc.");
      return;
    }

    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        let parsed = null;
        try {
          parsed = JSON.parse(reader.result);
        } catch (error) {
          console.error(error);
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          toast.error("File JSON không hợp lệ.");
          return;
        }

        const outcome = await runWrite(() => saveRules({ ...parsed, id: rule.id }, { actor, action: "import" }));
        if (!outcome) return;
        if (!outcome.ok) {
          toast.error(outcome.error?.message || "Không thể import bộ quy tắc.", { prefix: false });
          return;
        }
        setVersion((prev) => prev + 1);
        toast.success("Đã import và áp dụng dữ liệu cho bộ quy tắc hiện tại.");
      } finally {
        input.value = "";
      }
    };
    reader.onerror = () => {
      toast.error("Không thể đọc file JSON.");
      input.value = "";
    };
    reader.readAsText(file);
  }, [actor, isReadOnly, rule.id, runWrite]);


const exportAllRules = useCallback(() => {
    const exportedCollection = exportRuleCollection();
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    downloadJson(`kpi-rules-backup-${timestamp}.json`, exportedCollection);
  }, []);

  const importAllRules = useCallback((event) => {
    if (isReadOnly) {
      toast.error("Bạn không có quyền khôi phục quy tắc.");
      return;
    }

    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        let parsed = null;
        try {
          parsed = JSON.parse(reader.result);
        } catch (error) {
          console.error(error);
        }
        // File không có bộ quy tắc nào thì không gửi: tránh thay toàn bộ quy tắc bằng bộ mặc định.
        if (!Array.isArray(parsed?.sets) || parsed.sets.length === 0) {
          toast.error("File sao lưu không hợp lệ.");
          return;
        }

        const proceed = await confirm(
          "Khôi phục toàn bộ bộ quy tắc từ file sẽ ghi đè dữ liệu hiện tại. Bạn có chắc chắn?",
          { variant: "destructive", confirmLabel: "Khôi phục" }
        );
        if (!proceed) {
          return;
        }

        const outcome = await runWrite(() => restoreRuleCollection(parsed, { actor }));
        if (!outcome) return;
        if (!outcome.ok) {
          toast.error(outcome.error?.message || "Không thể khôi phục bộ quy tắc.", { prefix: false });
          return;
        }

        const restored = outcome.value;
        setCollection(restored);
        setActiveTab(restored.activeId);
        setRule(loadRules(restored.activeId));
        setDirty(false);
        setVersion((prev) => prev + 1);
        toast.success("Đã khôi phục toàn bộ bộ quy tắc từ file sao lưu.");
      } finally {
        input.value = "";
      }
    };
    reader.onerror = () => {
      toast.error("Không thể đọc file sao lưu.");
      input.value = "";
    };
    reader.readAsText(file);
  }, [actor, isReadOnly, confirm, runWrite]);

  const handleAddRule = useCallback(async () => {
    if (isReadOnly) return;
    const template = createRuleTemplate(rule, {
      name: `Rule mới ${collection.sets.length + 1}`,
    });
    // Chờ máy chủ tạo xong rồi mới chuyển sang tab của bộ mới.
    const outcome = await runWrite(() => addRuleSet(template, { actor }));
    if (!outcome) return;
    if (!outcome.ok) {
      await alert(outcome.error?.message || "Không thể thêm bộ quy tắc.");
      return;
    }

    setActiveTab(outcome.value.id);
    setVersion((prev) => prev + 1);
  }, [actor, collection.sets.length, isReadOnly, rule, alert, runWrite]);

  const isDefaultRule = collection.activeId === rule.id;

  return {
    activeTab,
    changeCount,
    changes,
    closeImpactDialog,
    editMode,
    enterEditMode,
    exitEditMode,
    impactDialog,
    requestSave,
    collection,
    configTab,
    currentVersion,
    dirty,
    handleAddRule,
    handleDeleteRule,
    handleHistoryRefresh,
    handleReset,
    handleRestoreEntry,
    handleSave,
    handleSelectTab,
    handleSetDefaultButton,
    historyEntries,
    historyError,
    historyLoading,
    impactWarnings,
    importAllRules,
    importCurrentRule,
    inForceApplyLabel,
    isDefaultRule,
    isReadOnly,
    restoringId,
    rule,
    runSimulation,
    saving,
    savedSnapshot,
    setEffectiveFrom,
    savedVersion,
    setActiveTab,
    setConfigTab,
    simError,
    simResult,
    simRunning,
    updateRule,
    exportAllRules,
    exportCurrentRule,
  };
}
