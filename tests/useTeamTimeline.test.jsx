import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

import { useTeamTimeline } from "@/lib/useTeamTimeline.js";
import { resolveTeamMember } from "../packages/domain/src/teamTimeline.js";
import { TEAM_KEY } from "@/lib/store.js";
import { resetStorageClientForTests, updateCachedItem } from "@/lib/storageClient.js";

// Test hook useTeamTimeline (design 4.3, spec team-roster-manager-dates): hook tra ve
// buildTeamTimeline(roster) cua store chung, va tinh lai khi roster thay doi (subscribe).
// Fixture: Lan o To 3 toi het 03/12/2026, sang Ban quan ly (management) tu 04/12/2026.

const ROSTER_V1 = {
  version: 1,
  teams: [
    { id: "team-ban-quan-ly", name: "Ban quản lý", kind: "management", members: [{ id: "lan", name: "Đỗ Thị Lan" }] },
    { id: "team-t3", name: "Tổ 3", members: [] },
  ],
  memberships: [
    { memberId: "lan", teamId: "team-t3", from: null, to: "2026-12-03" },
    { memberId: "lan", teamId: "team-ban-quan-ly", from: "2026-12-04", to: null },
  ],
};

const ROSTER_V2 = {
  ...ROSTER_V1,
  memberships: [
    { memberId: "lan", teamId: "team-t3", from: null, to: null },
  ],
};

function Probe({ staff, date }) {
  const timeline = useTeamTimeline();
  const resolved = resolveTeamMember(timeline, staff, date);
  return <span data-testid="probe">{resolved.countOnly ? "count-only" : "normal"}</span>;
}

afterEach(() => {
  cleanup();
  resetStorageClientForTests();
});

describe("useTeamTimeline — design 4.3", () => {
  it("trả timeline của roster trong store: quản lý đúng ngày thì countOnly, trước đó thì không", () => {
    resetStorageClientForTests();
    updateCachedItem(TEAM_KEY, ROSTER_V1);

    const { unmount } = render(<Probe staff="Đỗ Thị Lan" date="2026-12-04" />);
    expect(screen.getByTestId("probe").textContent).toBe("count-only");
    unmount();

    render(<Probe staff="Đỗ Thị Lan" date="2026-12-03" />);
    expect(screen.getByTestId("probe").textContent).toBe("normal");
  });

  it("roster trong store thay đổi thì timeline tính lại theo roster mới", () => {
    resetStorageClientForTests();
    updateCachedItem(TEAM_KEY, ROSTER_V1);
    render(<Probe staff="Đỗ Thị Lan" date="2026-12-04" />);
    expect(screen.getByTestId("probe").textContent).toBe("count-only");

    act(() => {
      updateCachedItem(TEAM_KEY, ROSTER_V2);
    });

    expect(screen.getByTestId("probe").textContent).toBe("normal");
  });
});
