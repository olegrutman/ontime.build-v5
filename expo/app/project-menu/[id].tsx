import { useLocalSearchParams } from "expo-router";

import { ProjectMenuScreen } from "@/components/screens/project-menu";

export default function ProjectMenuRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProjectMenuScreen id={String(id)} />;
}
