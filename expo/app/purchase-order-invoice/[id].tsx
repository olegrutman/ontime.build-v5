import { useLocalSearchParams } from "expo-router";

import { PurchaseOrderInvoiceScreen } from "@/components/screens/purchase-order-invoice";

export default function PurchaseOrderInvoiceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PurchaseOrderInvoiceScreen id={String(id)} />;
}
