import { useLocalSearchParams } from "expo-router";

import { FieldReportScreen } from "@/components/screens/field-report";

export default function FieldReportRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <FieldReportScreen id={String(id)} />;
}
