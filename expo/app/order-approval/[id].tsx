import { useLocalSearchParams } from "expo-router";

import { OrderApprovalScreen } from "@/components/screens/order-approval";

export default function OrderApprovalRoute() {
  const { id, type } = useLocalSearchParams<{ id: string; type?: string }>();
  return <OrderApprovalScreen id={String(id)} type={type === "architect" ? "architect" : "owner"} />;
}
