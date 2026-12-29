import { useLocalSearchParams } from "expo-router";

import { ReportKpiScreen } from "@/components/screens/report-kpi";

export default function ReportKpiRoute() {
  const { metric, q } = useLocalSearchParams<{ metric: string; q?: string }>();
  return <ReportKpiScreen metric={String(metric)} q={typeof q === "string" ? q : undefined} />;
}
