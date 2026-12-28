import { useLocalSearchParams } from "expo-router";

import { OrderLaborScreen } from "@/components/screens/order-labor";

export default function OrderLaborRoute() {
  const { id, item, entry } = useLocalSearchParams<{ id: string; item?: string; entry?: string }>();
  return <OrderLaborScreen id={String(id)} itemId={item ? String(item) : null} entryId={entry ? String(entry) : null} />;
}
