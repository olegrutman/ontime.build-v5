import { useLocalSearchParams } from "expo-router";

import { CreateScreen } from "@/components/screens/create";

export default function CreateRoute() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  return <CreateScreen projectId={projectId ? String(projectId) : null} />;
}
