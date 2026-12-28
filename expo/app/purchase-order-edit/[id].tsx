import { useLocalSearchParams } from "expo-router";

import { PurchaseOrderBuilderScreen } from "@/components/screens/purchase-order-builder";

export default function PurchaseOrderEditRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PurchaseOrderBuilderScreen mode="edit" id={String(id)} />;
}
