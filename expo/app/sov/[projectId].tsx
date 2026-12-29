import { useLocalSearchParams } from "expo-router";

import { ProjectScheduleScreen } from "@/components/screens/project-schedule";

export default function ProjectScheduleRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectScheduleScreen projectId={String(projectId)} />;
}
