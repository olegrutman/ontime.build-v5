import { useLocalSearchParams } from "expo-router";

import { ProjectOwnerScreen } from "@/components/screens/project-owner";

export default function Route() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectOwnerScreen projectId={String(projectId)} />;
}
