import { useLocalSearchParams } from "expo-router";

import { PurchaseOrderScreen } from "@/components/screens/purchase-order";

export default function PurchaseOrderRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PurchaseOrderScreen id={String(id)} />;
}
