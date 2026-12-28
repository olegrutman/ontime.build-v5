import { useLocalSearchParams } from "expo-router";

import { OrderMaterialScreen } from "@/components/screens/order-material";

export default function OrderMaterialRoute() {
  const { id, row } = useLocalSearchParams<{ id: string; row?: string }>();
  return <OrderMaterialScreen id={String(id)} rowId={row ? String(row) : null} />;
}
