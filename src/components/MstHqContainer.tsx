import { useCallback, useEffect, useState } from "react";
import { Building2, FileSpreadsheet, Monitor, UsersRound } from "lucide-react";
import { PageLayout } from "@/components/layout/PageLayout";
import { PermissionBanner } from "@/components/designSystem/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  { id: "hq", label: "Đối tác dịch vụ", icon: Building2 },
  { id: "machines", label: "Máy tính", icon: Monitor },
  { id: "signals", label: "Cần xem phân công", icon: UsersRound },
] as const;

type MstHqTabId = (typeof tabs)[number]["id"];

function readActiveTab(): MstHqTabId {
  const { mstTab } = readMstPeriodsUrlState(window.location.search);
  return mstTab === "customers" ? "hq" : mstTab as MstHqTabId;
}

export default function MstHqContainer({
  currentUser,
  canManageMst = true,
  canManageHq = true,
}: MstHqContainerProps) {
  const [activeTab, setActiveTab] = useState<MstHqTabId>(readActiveTab);
  const canSeeSignals = canManageMst && Boolean(currentUser?.permissions?.mstEdit || currentUser?.permissions?.accountManage);

  useEffect(() => {
    const onPopState = () => {
      setActiveTab(readActiveTab());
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
  } else if (!currentUser && activeTab === "hq") {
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
      <Tabs value={activeTab} onValueChange={(value) => selectTab(value as MstHqTabId)} className="gap-0">
      <div className="border-b border-ds-border-subtle">
        <TabsList unstyled className="flex flex-wrap gap-1" aria-label="Gán MST và Đại lý">
          {tabs.map((tab) => {
            if (tab.id === "signals" && !canSeeSignals) return null;
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                unstyled
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ds-accent-ring ${
                  selected
                    ? "border-ds-accent text-ds-accent"
                    : "border-transparent text-ds-text-secondary hover:text-ds-text-primary"
                }`}
              >
                <Icon size={14} aria-hidden="true" />
                {tab.label}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </div>

      {/* Tab Content */}
      <TabsContent value="signals" className="focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
        {canSeeSignals ? <OperatorSignalsTab /> :
          <p className="text-sm text-ds-text-secondary">Cần quyền gán MST để xem cảnh báo phân công.</p>}
      </TabsContent>
      <TabsContent value="mst" className="focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
          <MstPeriodsTab currentUser={currentUser} canEdit={canManageMst} />
      </TabsContent>

      <TabsContent value="hq" className="focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
        {currentUser
          ? <ServiceCustomersTab currentUser={currentUser} canEdit={canManageMst} canManageHq={canManageHq} />
          : <HqAgencyCatalogTab currentUser={null} canEdit={false} />}
      </TabsContent>

      <TabsContent value="machines" className="focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
        <MachinesTab
          canEdit={Boolean(currentUser) && canManageMst}
          canRefetch={Boolean(currentUser?.permissions?.accountManage)}
        />
      </TabsContent>
      </Tabs>
    </div>
    </PageLayout>
  );
}
