import { useLocalSearchParams } from "expo-router";

import { ProjectInvoicesScreen } from "@/components/screens/project-invoices";

export default function ProjectInvoicesRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectInvoicesScreen projectId={String(projectId)} />;
}
