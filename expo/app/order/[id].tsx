import { useLocalSearchParams } from "expo-router";

import { OrderScreen } from "@/components/screens/order";

export default function OrderRoute() {
  const { id, act } = useLocalSearchParams<{ id: string; act?: string }>();
  return <OrderScreen id={String(id)} act={act ? String(act) : undefined} />;
}
