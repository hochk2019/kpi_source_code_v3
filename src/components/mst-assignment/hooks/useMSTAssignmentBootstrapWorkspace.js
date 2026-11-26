import { useEffect, useMemo, useState } from "react";

import {
  getMSTMap,
  getTeamRoster,
  subscribeTeamRoster,
  MST_KEY,
  MST_HISTORY_KEY,
  TEAM_KEY,
} from "@/lib/store.js";
import { refreshSharedKeys } from "@/lib/storageClient.js";
import { buildStaffComboboxTeams } from "@/components/shared/staffComboboxOptions.js";
import { sortMSTRows } from "@/components/mst-assignment/model/displaySelectors.js";

// Stable fallback functions defined at module scope to prevent new references on every render.
const _defaultLogError = (...args) => console.error(...args);
const _defaultBuildRosterTeams = buildStaffComboboxTeams;
const _defaultLoadMstMap = getMSTMap;
const _defaultLoadTeamRoster = getTeamRoster;
const _defaultSortRows = sortMSTRows;
const _defaultSubscribeRoster = subscribeTeamRoster;
const _defaultRefreshWorkspaceKeys = refreshSharedKeys;

// Khóa cần nạp lại từ máy chủ khi mở trang (cache chỉ ở trong bộ nhớ).
const WORKSPACE_REFRESH_KEYS = [MST_KEY, MST_HISTORY_KEY, TEAM_KEY];

export default function useMSTAssignmentBootstrapWorkspace({
  createRowState,
  makeRowKey,
  setRows,
  setOriginalRows,
  deps = {},
}) {
  const {
    buildRosterTeams = _defaultBuildRosterTeams,
    loadMstMap = _defaultLoadMstMap,
    loadTeamRoster = _defaultLoadTeamRoster,
    logError = _defaultLogError,
    sortRows = _defaultSortRows,
    subscribeRoster = _defaultSubscribeRoster,
    refreshWorkspaceKeys = _defaultRefreshWorkspaceKeys,
  } = deps;

  const [rosterSnapshot, setRosterSnapshot] = useState(() => loadTeamRoster());
  const [refreshToken, setRefreshToken] = useState(0);

  const rosterTeams = useMemo(() => buildRosterTeams(rosterSnapshot), [buildRosterTeams, rosterSnapshot]);

  useEffect(() => {
    const unsubscribe = subscribeRoster((next) => {
      setRosterSnapshot(next);
    });

    return () => {
      if (typeof unsubscribe === "function") {
        unsubscribe();
      }
    };
  }, [subscribeRoster]);

  // Cache chỉ ở trong bộ nhớ: mở trang phải nạp lại gán MST/roster từ máy chủ trước khi quyết định "trống".
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => refreshWorkspaceKeys(WORKSPACE_REFRESH_KEYS))
      .catch((error) => logError("Không thể tải dữ liệu gán MST từ máy chủ:", error))
      .then(() => {
        if (cancelled) return;
        setRosterSnapshot(loadTeamRoster());
        setRefreshToken((value) => value + 1);
      });
    return () => {
      cancelled = true;
    };
  }, [loadTeamRoster, logError, refreshWorkspaceKeys]);

  useEffect(() => {
    try {
      const currentRows = loadMstMap() || [];
      const prepared = sortRows(currentRows).map((row) =>
        createRowState(row, { originalKey: makeRowKey(row), isNew: false })
      );

      setRows(prepared);
      setOriginalRows(prepared);
    } catch (error) {
      logError("getMSTMap error:", error);
    }
  }, [createRowState, loadMstMap, logError, makeRowKey, refreshToken, setOriginalRows, setRows, sortRows]);


  return {
    rosterSnapshot,
    rosterTeams,
  };
}
