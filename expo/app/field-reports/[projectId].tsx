import { useLocalSearchParams } from "expo-router";

import { ProjectFieldReportsScreen } from "@/components/screens/project-field-reports";

export default function ProjectFieldReportsRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectFieldReportsScreen projectId={String(projectId)} />;
}
