import React from "react";

import { PageLayout } from "@/components/layout/PageLayout";
import TeamRosterPage from "@/components/team-roster/TeamRosterPage.jsx";
import type { AuthAccountView } from "@/types";

// Vỏ bọc mỏng của trang Tổ đội (design 6.9): lazy import và tên chunk trong
// src/build/chunkStrategy.js giữ nguyên; toàn bộ màn hình nằm trong team-roster/.
function TeamManager({ canEdit = false, currentUser = null }: { canEdit?: boolean; currentUser?: AuthAccountView | null }) {
  return (
    <PageLayout title="Tổ đội">
      <TeamRosterPage canEdit={canEdit} currentUser={currentUser} />
    </PageLayout>
  );
}

export default TeamManager;
