import { useLocalSearchParams } from "expo-router";

import { OrderBuilderScreen } from "@/components/screens/order-builder";

export default function OrderBuilderRoute() {
  const { projectId, orderId } = useLocalSearchParams<{ projectId: string; orderId?: string }>();
  return <OrderBuilderScreen projectId={String(projectId)} {...(orderId ? { orderId: String(orderId) } : {})} />;
}
