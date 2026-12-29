import { useLocalSearchParams } from "expo-router";

import { ProjectRfisScreen } from "@/components/screens/project-rfis";

export default function ProjectRfisRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectRfisScreen projectId={String(projectId)} />;
}
