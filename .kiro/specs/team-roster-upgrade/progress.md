# Progress: team roster upgrade

Epic bead: `cng-2kqj`. Ledger of the run, newest entry on top. After every task append: task id,
bead id, commit hash, the last lines of each Verify command, decisions taken under rule 5 of
`tasks.md`, and anything left open.

## 2026-12-03 - spec written (not started, waiting for Lan's approval)

- Files: `requirements.md`, `design.md`, `tasks.md`, `mockup.html` (open it in a browser; a
  screenshot of it is in `.tmp/team-before/mockup-1440.png`, not tracked).
- Lan's decisions (2026-12-03): L1 a move asks the day and past declarations stay with the old
  team; L2 a person who stops working is marked "Đã nghỉ từ ngày", not deleted; L3 a lead per team,
  display only; L4 numbers of the current month on the page; L5 the list "Cần xử lý"; L6 other
  spellings of a name ("tên gọi khác"). Lan did not choose the Excel import of the roster.
- Review facts (read only): code of `src/components/TeamManager.tsx`, `src/components/team-manager/*`,
  `server-v4/src/modules/teams/*`, `packages/domain/src/reportingLegacyMath.js`; test stack
  `kpi_cutover`: 3 teams, 6 members, no duplicate name, no notes; 119 MST rows, 71 linked to a
  member, 18 naming a person who is not a member; 375 declarations, 24 without staff, 29 without
  team; staff names in no team: "Linh" 5, "Hà Bé" 1; 0 of 4 accounts linked to a member;
  adjustments use team names "Tổ 1/2/3" (12 each). Screenshots of the page as it is:
  `.tmp/team-before/` (first member row at 312px; English labels "Active", "Staff", "Export Excel").
- Technical decisions T1 to T21 are in `requirements.md` section 2. The ones that change what
  users see, reported to Lan with the spec:
  - T4: the day of a move, a leave or a return cannot be in the future.
  - T13: renaming a member keeps the old name as "tên gọi khác".
  - T14: renaming a team rewrites the team name stored on declarations, adjustments and accounts.
  - T15: a move may rewrite the team stored on declarations from that day (checkbox, preview
    count, reviewed rows never changed).
  - T17: a team can be removed only when empty; a member can be deleted only when never used.
  - T21: one table grouped by team instead of the list of teams on the left.
- Things found and left out on purpose (requirements section 4): bead `cng-c25` (permission of the
  legacy storage path) stays open; the built-in roster "Team 1/2/3" on other pages; edit rights of
  the declarations list still match the account's display name, not the account link.
- Order of other work decided by Lan on 2026-12-03: this spec first, then "Điểm cộng trừ" (task
  3.6 of ui-refresh-2026); `ecus-operator-attribution` waits and its spec must be updated before it
  starts (it names migration 019, which is taken; this spec takes 020, so it becomes 021); the
  lock-date bead `cng-1bj5` is paused.
- 2026-12-03, later the same day: Lan read the clickable `mockup.html` and approved the spec, with
  one addition, L7: show the previous month next to the current month (the data of a month is
  often complete only after it ends). Requirements L7, T18, R8.10; design 6.1, 6.2, 6.3, 6.9;
  tasks C1, C2, C7 and the mockup were updated. Copy fix found while clicking the mockup: team
  names are never prefixed with the word "tổ" (design 4.3).
- Execution is handed to a lower model with `handoff-prompt.md`. Tasks A4 and B2 are the hard
  ones; if the run gets stuck there, Lan calls the spec author back.
- 2026-12-03, last change before the handoff: Lan chose a header of two levels for the month
  columns ("Tháng 11" / "Tháng 12" above "Tờ khai" / "Điểm") instead of four long labels.
  Requirements R8.10, design 6.2, task C2 and the mockup were updated.
- Next: task A1.
