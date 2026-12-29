import { useLocalSearchParams } from "expo-router";

import { ProjectTeamScreen } from "@/components/screens/project-team";

export default function ProjectTeamRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectTeamScreen projectId={String(projectId)} />;
}
