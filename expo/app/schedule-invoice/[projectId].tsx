import { useLocalSearchParams } from "expo-router";

import { ScheduleInvoiceScreen } from "@/components/screens/schedule-invoice";

export default function ScheduleInvoiceRoute() {
  const { projectId, edit, bulk } = useLocalSearchParams<{ projectId: string; edit?: string; bulk?: string }>();
  return <ScheduleInvoiceScreen projectId={String(projectId)} startBulk={bulk === "1"} {...(edit ? { editId: String(edit) } : {})} />;
}
