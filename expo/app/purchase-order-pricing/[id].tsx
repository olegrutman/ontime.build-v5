import { useLocalSearchParams } from "expo-router";

import { PurchaseOrderPricingScreen } from "@/components/screens/purchase-order-pricing";

export default function PurchaseOrderPricingRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PurchaseOrderPricingScreen id={String(id)} />;
}
