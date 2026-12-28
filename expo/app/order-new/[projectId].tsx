import { useLocalSearchParams } from "expo-router";

import { OrderStartScreen } from "@/components/screens/order-start";

export default function OrderNewRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <OrderStartScreen projectId={String(projectId)} />;
}
