import { describe, expect, it } from "vitest";

import { buildTodoRows } from "../src/components/reporting/overview/todoRows.js";

const ALL_ALLOWED = { assign: true, reviewAlerts: true, reviewAdjustments: true };

describe("buildTodoRows", () => {
  it("returns no rows when every count is zero", () => {
    expect(
      buildTodoRows({
        unassignedStaff: 0,
        unassignedTeam: 0,
        unreviewedAlerts: 0,
        pendingAdjustments: 0,
        can: ALL_ALLOWED,
      }),
    ).toEqual([]);
  });

  it("returns four rows in order with counts when everything is allowed", () => {
    const rows = buildTodoRows({
      unassignedStaff: 12,
      unassignedTeam: 5,
      unreviewedAlerts: 3,
      pendingAdjustments: 2,
      can: ALL_ALLOWED,
    });
    expect(rows.map((row) => row.id)).toEqual([
      "unassigned-staff",
      "unassigned-team",
      "unreviewed-alerts",
      "pending-adjustments",
    ]);
    expect(rows.map((row) => row.count)).toEqual([12, 5, 3, 2]);
    for (const row of rows) {
      expect(row).toMatchObject({
        tone: expect.any(String),
        text: expect.any(String),
        linkLabel: expect.any(String),
      });
      expect(row.target).toBeTruthy();
    }
  });

  it("returns one row when only unassigned staff is above zero", () => {
    const rows = buildTodoRows({
      unassignedStaff: 12,
      unassignedTeam: 0,
      unreviewedAlerts: 0,
      pendingAdjustments: 0,
      can: ALL_ALLOWED,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "unassigned-staff", count: 12 });
  });

  it("drops the alerts row when can.reviewAlerts is false", () => {
    const rows = buildTodoRows({
      unassignedStaff: 0,
      unassignedTeam: 0,
      unreviewedAlerts: 3,
      pendingAdjustments: 0,
      can: { ...ALL_ALLOWED, reviewAlerts: false },
    });
    expect(rows.find((row) => row.id === "unreviewed-alerts")).toBeUndefined();
  });

  it("drops the adjustments row when can.reviewAdjustments is false", () => {
    const rows = buildTodoRows({
      unassignedStaff: 0,
      unassignedTeam: 0,
      unreviewedAlerts: 0,
      pendingAdjustments: 2,
      can: { ...ALL_ALLOWED, reviewAdjustments: false },
    });
    expect(rows).toEqual([]);
  });

  it("keeps unassigned rows for guests but without link or target", () => {
    const rows = buildTodoRows({
      unassignedStaff: 12,
      unassignedTeam: 5,
      unreviewedAlerts: 3,
      pendingAdjustments: 2,
      can: {},
    });
    expect(rows.map((row) => row.id)).toEqual(["unassigned-staff", "unassigned-team"]);
    for (const row of rows) {
      expect(row.linkLabel).toBeNull();
      expect(row.target).toBeNull();
    }
  });

  it("ignores negative, NaN and fractional counts", () => {
    expect(
      buildTodoRows({
        unassignedStaff: -4,
        unassignedTeam: Number.NaN,
        unreviewedAlerts: 0,
        pendingAdjustments: 0,
        can: ALL_ALLOWED,
      }),
    ).toEqual([]);
    const rows = buildTodoRows({ unassignedStaff: 3.9, can: ALL_ALLOWED });
    expect(rows[0].count).toBe(3);
  });

  it("treats a missing input object as all zero", () => {
    expect(buildTodoRows()).toEqual([]);
  });
});
