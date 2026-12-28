import { useLocalSearchParams } from "expo-router";

import { InvoiceScreen } from "@/components/screens/invoice";

export default function InvoiceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <InvoiceScreen id={String(id)} />;
}
