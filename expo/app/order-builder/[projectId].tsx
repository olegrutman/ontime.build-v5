import { useLocalSearchParams } from "expo-router";

import { OrderBuilderScreen } from "@/components/screens/order-builder";

export default function OrderBuilderRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <OrderBuilderScreen projectId={String(projectId)} />;
}
