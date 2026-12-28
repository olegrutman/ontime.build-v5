import { useLocalSearchParams } from "expo-router";

import { OrderEquipmentScreen } from "@/components/screens/order-equipment";

export default function OrderEquipmentRoute() {
  const { id, row } = useLocalSearchParams<{ id: string; row?: string }>();
  return <OrderEquipmentScreen id={String(id)} rowId={row ? String(row) : null} />;
}
