import { useLocalSearchParams } from "expo-router";

import { ProjectEquipmentScreen } from "@/components/screens/project-equipment";

export default function Route() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectEquipmentScreen projectId={String(projectId)} />;
}
