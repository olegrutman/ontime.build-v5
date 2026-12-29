import { useLocalSearchParams } from "expo-router";

import { InvoiceBuilderScreen } from "@/components/screens/invoice-builder";

export default function InvoiceNewRoute() {
  const { projectId, edit } = useLocalSearchParams<{ projectId: string; edit?: string }>();
  return <InvoiceBuilderScreen projectId={String(projectId)} {...(edit ? { editId: String(edit) } : {})} />;
}
