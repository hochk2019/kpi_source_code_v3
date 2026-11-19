import useDataImporterCoMismatches from "@/components/dataImporter/useDataImporterCoMismatches.js";
import useDataImporterWorkflowSession from "@/components/dataImporter/useDataImporterWorkflowSession.js";

export default function useDataImporterSessionSyncBundle({
  fetchWithAuth,
  ...workflowSessionProps
}) {
  const coMismatches = useDataImporterCoMismatches({ fetchWithAuth });

  const workflowSession = useDataImporterWorkflowSession({
    ...workflowSessionProps,
    fetchWithAuth,
  });

  return {
    ...coMismatches,
    ...workflowSession,
  };
}
