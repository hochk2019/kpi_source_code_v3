import { useCallback, useEffect, useState } from "react";
import { Building2, FileSpreadsheet } from "lucide-react";
import { PageLayout } from "@/components/layout/PageLayout";
import { PermissionBanner } from "@/components/designSystem/primitives";
import { t } from "@/lib/i18n.js";
import type { AuthAccountView } from "@/types";
import {
  readMstPeriodsUrlState,
  writeMstPeriodsUrlState,
} from "@/components/mst-periods/model/urlState.js";
import MstPeriodsTab from "@/components/mst-periods/MstPeriodsTab.jsx";

import HQAgencyManager from "./HQAgencyManager";

interface MstHqContainerProps {
  currentUser: AuthAccountView | null;
  canManageMst?: boolean;
  canManageHq?: boolean;
}

// Tab con của trang "Gán MST và Đại lý" (design 6.3): điều khiển bằng tham số URL `mstTab`
// (mặc định `mst`). Tab "Lịch sử" đã bị xoá — lịch sử nằm trong panel của từng MST (R8.4).
// MSTAssignment.tsx cũ vẫn còn trên disk nhưng không còn được render (xoá file ở task D7).
const tabs = [
  { id: "mst", label: "Gán MST", icon: FileSpreadsheet },
  { id: "hq", label: "Đại lý HQ", icon: Building2 },
] as const;

type MstHqTabId = (typeof tabs)[number]["id"];

export default function MstHqContainer({
  currentUser,
  canManageMst = true,
  canManageHq = true,
}: MstHqContainerProps) {
  const [activeTab, setActiveTab] = useState<MstHqTabId>(() => {
    const state = readMstPeriodsUrlState(window.location.search);
    return state.mstTab === "hq" ? "hq" : "mst";
  });

  useEffect(() => {
    const onPopState = () => {
      const state = readMstPeriodsUrlState(window.location.search);
      setActiveTab(state.mstTab === "hq" ? "hq" : "mst");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const selectTab = useCallback((tabId: MstHqTabId) => {
    writeMstPeriodsUrlState({ mstTab: tabId });
    setActiveTab(tabId);
  }, []);

  // Determine permission message
  let permissionBanner = null;
  if (!canManageMst && !canManageHq) {
    permissionBanner = {
      level: "warning" as const,
      title: t("mstHq.noPermission.title") || "Không có quyền truy cập",
      description:
        t("mstHq.noPermission.desc") ||
        "Bạn không có quyền quản lý MST và Đại lý HQ.",
    };
  } else if (!canManageMst && activeTab === "mst") {
    permissionBanner = {
      level: "info" as const,
      title: t("mstHq.readonly.mst") || "Chế độ xem MST",
      description:
        t("mstHq.readonly.mstDesc") ||
        "Bạn chỉ có thể xem thông tin gán MST, không thể chỉnh sửa.",
    };
  } else if (!canManageHq && activeTab === "hq") {
    permissionBanner = {
      level: "info" as const,
      title: t("mstHq.readonly.hq") || "Chế độ xem Đại lý HQ",
      description:
        t("mstHq.readonly.hqDesc") ||
        "Bạn chỉ có thể xem thông tin đại lý HQ, không thể chỉnh sửa.",
    };
  }

  return (
    <PageLayout title="Gán MST và Đại lý">
    <div className="mst-hq-container space-y-2">
      {permissionBanner && (
        <PermissionBanner
          level={permissionBanner.level}
          title={permissionBanner.title}
          description={permissionBanner.description}
        />
      )}

      {/* Page Tabs */}
      <div className="border-b border-ds-border-subtle">
        <div className="flex gap-1" role="tablist" aria-label="Gán MST và Đại lý">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={selected}
                onClick={() => selectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-sm font-medium transition-colors border-b-2 ${
                  selected
                    ? "border-ds-accent text-ds-accent"
                    : "border-transparent text-ds-text-secondary hover:text-ds-text-primary"
                }`}
              >
                <Icon size={14} aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === "mst" && (
          <MstPeriodsTab currentUser={currentUser} canEdit={canManageMst} />
        )}

        {activeTab === "hq" && (
          <HQAgencyManager currentUser={currentUser} canEdit={canManageHq} />
        )}
      </div>
    </div>
    </PageLayout>
  );
}
