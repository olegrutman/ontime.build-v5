import { useLocalSearchParams } from "expo-router";

import { OrderDescribeScreen } from "@/components/screens/order-describe";

export default function OrderDescribeRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <OrderDescribeScreen projectId={String(projectId)} />;
}
