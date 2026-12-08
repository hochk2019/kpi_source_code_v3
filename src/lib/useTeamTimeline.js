import { useEffect, useMemo, useState } from "react";

import { getTeamRoster, subscribeTeamRoster } from "@/lib/store.js";
import { buildTeamTimeline } from "../../packages/domain/src/teamTimeline.js";

// Hook chung (design 4.3, spec team-roster-manager-dates): timeline tổ đội dựng từ roster trong
// store chung, tính lại khi roster thay đổi. Danh sách tờ khai, tab điểm KPI và dialog chốt sổ
// dùng để nhận biết tờ khai do quản lý làm (countOnly — chỉ đếm số tờ, không tính điểm).
export function useTeamTimeline() {
  const [roster, setRoster] = useState(() => getTeamRoster());
  useEffect(() => subscribeTeamRoster((nextRoster) => setRoster(nextRoster)), []);
  return useMemo(() => buildTeamTimeline(roster), [roster]);
}
