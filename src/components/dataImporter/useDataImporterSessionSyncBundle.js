import useDataImporterCoMismatches from "@/components/dataImporter/useDataImporterCoMismatches.js";
import useDataImporterWorkflowSession from "@/components/dataImporter/useDataImporterWorkflowSession.js";

export default function useDataImporterSessionSyncBundle({
  fetchWithAuth,
  canManageSync = false,
  ...workflowSessionProps
}) {
  const coMismatches = useDataImporterCoMismatches({ fetchWithAuth, enabled: canManageSync });

  const workflowSession = useDataImporterWorkflowSession({
    ...workflowSessionProps,
    fetchWithAuth,
    canManageSync,
  });

  return {
    ...coMismatches,
    ...workflowSession,
  };
}
