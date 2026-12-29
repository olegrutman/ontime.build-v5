import { useLocalSearchParams } from "expo-router";

import { PurchaseOrderEmailScreen } from "@/components/screens/purchase-order-email";

export default function PurchaseOrderEmailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PurchaseOrderEmailScreen id={String(id)} />;
}
