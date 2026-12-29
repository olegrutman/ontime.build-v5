import { useLocalSearchParams } from "expo-router";

import { ProjectReturnsScreen } from "@/components/screens/project-returns";

export default function ProjectReturnsRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectReturnsScreen projectId={String(projectId)} />;
}
