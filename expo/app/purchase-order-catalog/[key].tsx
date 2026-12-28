import { useLocalSearchParams } from "expo-router";

import { PurchaseOrderCatalogScreen } from "@/components/screens/purchase-order-catalog";

export default function PurchaseOrderCatalogRoute() {
  const { key, at, packs } = useLocalSearchParams<{ key: string; at?: string; packs?: string }>();
  return <PurchaseOrderCatalogScreen sessionKey={String(key)} at={typeof at === "string" ? at : ""} packs={packs === "1"} />;
}
