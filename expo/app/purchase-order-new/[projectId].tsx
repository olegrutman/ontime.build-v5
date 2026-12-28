import { useLocalSearchParams } from "expo-router";

import { PurchaseOrderBuilderScreen } from "@/components/screens/purchase-order-builder";

export default function PurchaseOrderNewRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <PurchaseOrderBuilderScreen mode="new" id={String(projectId)} />;
}
