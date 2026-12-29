import { useLocalSearchParams } from "expo-router";

import { ProjectInfoScreen } from "@/components/screens/project-info";

export default function ProjectInfoRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectInfoScreen projectId={String(projectId)} />;
}
