import { useLocalSearchParams } from "expo-router";

import { ReturnNewScreen } from "@/components/screens/return-new";

export default function ReturnNewRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ReturnNewScreen projectId={String(projectId)} />;
}
