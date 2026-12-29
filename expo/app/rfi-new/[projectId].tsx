import { useLocalSearchParams } from "expo-router";

import { RfiNewScreen } from "@/components/screens/rfi-new";

export default function RfiNewRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <RfiNewScreen projectId={String(projectId)} />;
}
