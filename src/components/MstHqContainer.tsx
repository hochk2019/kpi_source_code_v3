import { useCallback, useEffect, useState } from "react";
import { Building2, FileSpreadsheet, Monitor, ContactRound, UsersRound } from "lucide-react";
import { PageLayout } from "@/components/layout/PageLayout";
import { PermissionBanner } from "@/components/designSystem/primitives";
import { t } from "@/lib/i18n.js";
import type { AuthAccountView } from "@/types";
import {
  readMstPeriodsUrlState,
  writeMstPeriodsUrlState,
} from "@/components/mst-periods/model/urlState.js";
import MstPeriodsTab from "@/components/mst-periods/MstPeriodsTab.jsx";

import HqAgencyCatalogTab from "@/components/hq-agency-catalog/HqAgencyCatalogTab.jsx";
import MachinesTab from "@/components/ecus-machines/MachinesTab.jsx";
import ServiceCustomersTab from "@/components/service-customers/ServiceCustomersTab.jsx";
import OperatorSignalsTab from "@/components/mst-periods/OperatorSignalsTab.jsx";

interface MstHqContainerProps {
  currentUser: AuthAccountView | null;
  canManageMst?: boolean;
  canManageHq?: boolean;
}

// Tab con của trang "Gán MST và Đại lý" (design 6.3): điều khiển bằng tham số URL `mstTab`
// (mặc định `mst`). Tab "Lịch sử" đã bị xoá — lịch sử nằm trong panel của từng MST (R8.4).
const tabs = [
  { id: "mst", label: "Gán MST", icon: FileSpreadsheet },
  { id: "hq", label: "Đại lý HQ", icon: Building2 },
  { id: "machines", label: "Máy tính", icon: Monitor },
  { id: "customers", label: "Khách dịch vụ", icon: ContactRound },
  { id: "signals", label: "Cần xem phân công", icon: UsersRound },
] as const;

type MstHqTabId = (typeof tabs)[number]["id"];

export default function MstHqContainer({
  currentUser,
  canManageMst = true,
  canManageHq = true,
}: MstHqContainerProps) {
  const [activeTab, setActiveTab] = useState<MstHqTabId>(() =>
    readMstPeriodsUrlState(window.location.search).mstTab as MstHqTabId,
  );
  const canSeeSignals = canManageMst && Boolean(currentUser?.permissions?.mstEdit || currentUser?.permissions?.accountManage);

  useEffect(() => {
    const onPopState = () => {
      setActiveTab(readMstPeriodsUrlState(window.location.search).mstTab as MstHqTabId);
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
  if (!canManageMst && activeTab === "mst") {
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
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Gán MST và Đại lý">
          {tabs.map((tab) => {
            if (tab.id === "customers" && !currentUser) return null;
            if (tab.id === "signals" && !canSeeSignals) return null;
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
        {activeTab === "signals" && (canSeeSignals ? <OperatorSignalsTab /> :
          <p className="text-sm text-ds-text-secondary">Cần quyền gán MST để xem cảnh báo phân công.</p>)}
        {activeTab === "customers" && (
          currentUser ? <ServiceCustomersTab canEdit={canManageMst} /> :
            <p className="text-sm text-ds-text-secondary">Đăng nhập để xem khách dịch vụ.</p>
        )}
        {activeTab === "mst" && (
          <MstPeriodsTab currentUser={currentUser} canEdit={canManageMst} />
        )}

        {activeTab === "hq" && (
          <HqAgencyCatalogTab currentUser={currentUser} canEdit={canManageHq} />
        )}

        {/* Spec ecus-operator-attribution design 6.1: người làm thực tế từ máy truyền ECUS. */}
        {activeTab === "machines" && (
          <MachinesTab
            canEdit={Boolean(currentUser) && canManageMst}
            canRefetch={Boolean(currentUser?.permissions?.accountManage)}
          />
        )}
      </div>
    </div>
    </PageLayout>
  );
}
