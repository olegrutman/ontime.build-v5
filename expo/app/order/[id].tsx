import { useLocalSearchParams } from "expo-router";

import { OrderScreen } from "@/components/screens/order";

export default function OrderRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <OrderScreen id={String(id)} />;
}
