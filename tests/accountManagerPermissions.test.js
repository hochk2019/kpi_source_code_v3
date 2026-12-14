import { describe, expect, it } from "vitest";

import {
  buildGroupedPermissions,
  buildPermissionDefinitions,
} from "@/components/account-manager/accountManagerPermissions.js";

describe("accountManagerPermissions", () => {
  it("buildPermissionDefinitions dùng metadata và đẩy quyền không rõ xuống cuối", () => {
    const definitions = buildPermissionDefinitions([
      "accountManage",
      "alertsManage",
      "customPermission",
    ]);

    expect(definitions.map((item) => item.key)).toEqual([
      "alertsManage",
      "accountManage",
      "customPermission",
    ]);
    expect(definitions[2]).toEqual(
      expect.objectContaining({
        key: "customPermission",
        label: "customPermission",
        category: "Khác",
      })
    );
  });

  it("buildGroupedPermissions nhóm theo category và sắp xếp label trong từng nhóm", () => {
    // admin-area-upgrade A2: nhóm quyền mới theo design 3.1 — "Tờ khai" đứng trước "Báo cáo".
    const groups = buildGroupedPermissions([
      { key: "b", label: "Báo cáo B", description: "", category: "Báo cáo" },
      { key: "a", label: "Báo cáo A", description: "", category: "Báo cáo" },
      { key: "c", label: "Cảnh báo", description: "", category: "Tờ khai" },
    ]);

    expect(groups.map((group) => group.category)).toEqual([
      "Tờ khai",
      "Báo cáo",
    ]);
    expect(groups[1].items.map((item) => item.label)).toEqual(["Báo cáo A", "Báo cáo B"]);
  });
});
