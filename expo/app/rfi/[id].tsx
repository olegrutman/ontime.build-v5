import { useLocalSearchParams } from "expo-router";

import { RfiScreen } from "@/components/screens/rfi";

export default function RfiRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RfiScreen id={String(id)} />;
}
