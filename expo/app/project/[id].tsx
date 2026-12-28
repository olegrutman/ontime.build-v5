import { useLocalSearchParams } from "expo-router";

import { ProjectScreen } from "@/components/screens/project";

export default function ProjectRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProjectScreen id={String(id)} />;
}
