import { useLocalSearchParams } from "expo-router";

import { ProjectOrdersScreen } from "@/components/screens/project-orders";

export default function ProjectOrdersRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectOrdersScreen projectId={String(projectId)} />;
}
