import React from "react";

import ImportWorkspacePage from "@/components/importWorkspace/ImportWorkspacePage";
import { PageLayout } from "@/components/layout/PageLayout";

interface DataImporterProps {
  currentUser?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export default function DataImporter(props: DataImporterProps) {
  return (
    <PageLayout title="Nhập liệu tờ khai">
      <ImportWorkspacePage {...(props as React.ComponentProps<typeof ImportWorkspacePage>)} />
    </PageLayout>
  );
}
