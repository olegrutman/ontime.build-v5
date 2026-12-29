import { useLocalSearchParams } from "expo-router";

import { ReturnScreen } from "@/components/screens/return";

export default function ReturnRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ReturnScreen id={String(id)} />;
}
