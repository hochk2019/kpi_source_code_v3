import { useMemo } from "react";

import { assignGroupCodes, movedCodesMessage } from "@/components/rules-editor/model/groupCodes.js";
import { parseAgencyList } from "@/lib/store.js";
import { toast } from "@/shared/toast";
import { normalizeAgencyKey } from "../../../../packages/domain/src/licenseSummary.js";

const EMPTY_GROUP_MAP = Object.freeze({});
const DEFAULT_LICENSE_CONFIG = Object.freeze({
  defaultPoints: 0,
  codePoints: [],
  exclude: { codes: [], agencies: [] },
});

function seedCountedOptions(counter, options = []) {
  for (const entry of options) {
    const value = String(entry?.value || entry?.code || "").trim().toUpperCase();
    if (!value) continue;
    const count = Number(entry?.count) || 0;
    const normalized = counter.get(value) || { value, count: 0, hint: "", keywords: [] };
    normalized.count += count;
    counter.set(value, normalized);
  }
}

export default function useRulesConfigState({
  data = [],
  catalog = null,
  rule,
  hqAgencies,
  agencyCatalogItems = [],
  updateRule,
}) {
  const groups = useMemo(() => {
    if (rule?.groups && typeof rule.groups === "object") {
      return rule.groups;
    }

    return EMPTY_GROUP_MAP;
  }, [rule?.groups]);

  const typeOptions = useMemo(() => {
    const counter = new Map();

    if (catalog?.typeOptions?.length) {
      seedCountedOptions(counter, catalog.typeOptions);
    }

    data.forEach((row) => {
      const raw =
        row?.loai_hinh ||
        row?.loaiHinh ||
        row?.ma_loai_hinh ||
        row?.maLoaiHinh ||
        row?.loai_hinh_tm ||
        "";

      const code = String(raw || "").trim().toUpperCase();
      if (!code) return;

      const current = counter.get(code) || { value: code, count: 0 };
      current.count += 1;
      counter.set(code, current);
    });

    Object.values(groups).forEach((group) => {
      (group?.codes || []).forEach((code) => {
        const upper = String(code || "").trim().toUpperCase();
        if (!upper || counter.has(upper)) return;

        counter.set(upper, { value: upper, count: 0 });
      });
    });

    return Array.from(counter.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.value.localeCompare(b.value);
    });
  }, [catalog?.typeOptions, data, groups]);

  const licenseConfig = useMemo(
    () => rule?.license || DEFAULT_LICENSE_CONFIG,
    [rule?.license]
  );

  const licenseOptions = useMemo(() => {
    const counter = new Map();

    const pushCode = (value, weight = 1) => {
      const code = String(value || "")
        .trim()
        .toUpperCase();
      if (!code) return;

      const current = counter.get(code) || { value: code, count: 0 };
      current.count += weight;
      counter.set(code, current);
    };

    const extractCodes = (source) => {
      if (!source) return [];
      if (Array.isArray(source)) {
        return source;
      }
      if (typeof source === "string") {
        return source
          .split(/[\s,;|]+/)
          .map((item) => item.trim())
          .filter(Boolean);
      }

      return [];
    };

    if (catalog?.licenseOptions?.length) {
      catalog.licenseOptions.forEach((entry) => pushCode(entry?.value, Number(entry?.count) || 0));
    }

    data.forEach((row) => {
      const candidates = [
        row?.licenseCodes,
        row?.licenseSourceCodes,
        row?.licenseExcludedCodes,
        row?.licensesList,
      ];

      candidates.forEach((value) => {
        extractCodes(value).forEach((code) => pushCode(code));
      });
    });

    (licenseConfig.codePoints || []).forEach((entry) => pushCode(entry?.code));
    (licenseConfig.exclude?.codes || []).forEach((code) => pushCode(code));
    (licenseConfig.exclude?.agencies || []).forEach((entry) => {
      (entry?.codes || []).forEach((code) => pushCode(code));
    });
    (licenseConfig.exceptions || []).forEach((entry) => {
      (entry?.codes || []).forEach((code) => pushCode(code, 0));
    });

    return Array.from(counter.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.value.localeCompare(b.value);
    });
  }, [catalog?.licenseOptions, data, licenseConfig]);

  const agencyOptions = useMemo(() => {
    const counter = new Map();

    const record = (value, hint = "", keywords = []) => {
      const key = String(value || "").trim();
      if (!key) return;

      const current = counter.get(key) || { value: key, count: 0, hint: "", keywords: [] };
      current.count += 1;
      if (!current.hint && hint) {
        current.hint = hint;
      }
      for (const keyword of keywords) {
        const text = String(keyword || "").trim();
        if (text && !current.keywords.includes(text)) current.keywords.push(text);
      }
      counter.set(key, current);
    };

    const recordList = (value, hint = "") => {
      if (Array.isArray(value)) {
        value.forEach((item) => record(item, hint));
        return;
      }

      parseAgencyList(value).forEach((item) => record(item, hint));
    };

    (catalog?.agencyOptions || []).forEach((entry) => {
      record(entry?.value, entry?.hint || "", []);
      const current = counter.get(String(entry?.value || "").trim());
      if (current && Number(entry?.count) > 0) {
        current.count = Math.max(current.count, Number(entry.count));
      }
    });

    data.forEach((row) => {
      const hint = row?.company || row?.cong_ty || row?.customer || "";
      recordList(row?.agency, hint);
      recordList(row?.dai_ly, hint);
      recordList(row?.hqAgency, hint);
      recordList(row?.agent, hint);
    });

    hqAgencies.forEach((entry) => {
      const hint = entry?.company || "";
      record(entry?.agent, hint);
      recordList(entry?.agents, hint);
    });

    // Danh mục "Gán MST và Đại lý": tìm được theo tên tắt, tên đầy đủ và MST (R8.3).
    (Array.isArray(agencyCatalogItems) ? agencyCatalogItems : []).forEach((entry) => {
      record(
        entry?.label,
        entry?.fullName || "Danh mục đại lý",
        [entry?.fullName, entry?.shortName, entry?.taxCode].filter(Boolean)
      );
      const option = counter.get(String(entry?.label || "").trim());
      if (option && entry.taxCode) {
        const id = String(entry.taxCode).replace("-", "");
        option.taxCode = option.taxCode === undefined || option.taxCode === id ? id : "";
      }
    });

    (licenseConfig.exclude?.agencies || []).forEach((entry) => record(entry?.agency));

    return Array.from(counter.values())
      .map((item) => ({
        value: item.value,
        label: item.value,
        hint: item.hint,
        count: item.count,
        keywords: item.keywords,
        ...(item.taxCode ? { taxCode: item.taxCode } : {}),
      }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.value.localeCompare(b.value, "vi", { sensitivity: "base" });
      });
  }, [catalog?.agencyOptions, data, hqAgencies, agencyCatalogItems, licenseConfig.exclude?.agencies]);

  // Các đại lý hệ thống thật sự biết (danh mục + gán MST + tờ khai), KHÔNG gồm tên chỉ có trong
  // bộ quy tắc — dùng cho cảnh báo agency_unknown (R8.4), cùng kiểu chuẩn hóa với luật khớp.
  const systemAgencyKeys = useMemo(() => {
    const keys = new Set();
    const add = (value) => {
      const key = normalizeAgencyKey(value);
      if (key) keys.add(key);
    };
    (Array.isArray(agencyCatalogItems) ? agencyCatalogItems : []).forEach((entry) => {
      add(entry?.label);
      add(entry?.shortName);
      add(entry?.fullName);
    });
    hqAgencies.forEach((entry) => {
      add(entry?.agent);
      (Array.isArray(entry?.agents) ? entry.agents : parseAgencyList(entry?.agents)).forEach(add);
    });
    (catalog?.agencyOptions || []).forEach((entry) => add(entry?.value));
    data.forEach((row) => {
      add(row?.agency);
      add(row?.dai_ly);
      add(row?.hqAgency);
      add(row?.agent);
    });
    return keys;
  }, [agencyCatalogItems, catalog?.agencyOptions, hqAgencies, data]);

  const updateGroup = (groupKey, updater) => {
    updateRule((prev) => {
      const group = prev.groups?.[groupKey] || {};
      const nextGroup = typeof updater === "function" ? updater(group) : updater;

      return {
        ...prev,
        groups: {
          ...prev.groups,
          [groupKey]: nextGroup,
        },
      };
    });
  };

  const handleCodesChange = (groupKey, codes) => {
    const normalized = Array.isArray(codes)
      ? codes.map((code) => String(code || "").trim().toUpperCase()).filter(Boolean)
      : [];
    const unique = Array.from(new Set(normalized));

    const { moved } = assignGroupCodes(rule?.groups, groupKey, unique);
    updateRule((prev) => ({ ...prev, groups: assignGroupCodes(prev.groups, groupKey, unique).groups }));
    if (moved.length > 0) {
      const targetTitle = rule?.groups?.[groupKey]?.title || groupKey;
      toast.success(movedCodesMessage(moved, targetTitle), { prefix: false });
    }
  };

  const handleGroupNumber = (groupKey, key, value) => {
    if (key === "tiers" && Array.isArray(value) && value.length > 0) {
      const current = rule?.groups?.[groupKey];
      if ((Number(current?.perItem) || 0) !== 0) {
        updateGroup(groupKey, (group) => ({ ...group, tiers: value, perItem: 0 }));
        toast.success(`Đã đưa điểm "Mỗi mục hàng" của ${current?.title || groupKey} về 0 để tính theo bậc.`, { prefix: false });
        return;
      }
    }
    updateGroup(groupKey, (group) => ({ ...group, [key]: value }));
  };

  const handleAddGroup = () => {
    updateRule((prev) => {
      const existing = Object.keys(prev.groups || {});
      let n = existing.length + 1;
      while (existing.includes(`group${n}`)) n += 1;
      const key = `group${n}`;
      return {
        ...prev,
        groups: {
          ...prev.groups,
          [key]: {
            key,
            title: `Nhóm ${n}`,
            description: "",
            codes: [],
            base: 0,
            perItem: 0,
            tierMode: "per_item",
            tiers: [],
          },
        },
      };
    });
  };

  const handleLicenseChange = (updater) => {
    updateRule((prev) => ({
      ...prev,
      license: typeof updater === "function" ? updater(prev.license || {}) : updater,
    }));
  };

  const handleAgencyChange = (nextList) => {
    handleLicenseChange((license) => ({
      ...license,
      exclude: {
        codes: license.exclude?.codes || [],
        agencies: nextList,
      },
    }));
  };

  return {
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
  };
}
