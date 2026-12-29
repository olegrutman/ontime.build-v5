import { useLocalSearchParams } from "expo-router";

import { ReportFinishingScreen } from "@/components/screens/report-finishing";

export default function ReportFinishingRoute() {
  const { projectId, q } = useLocalSearchParams<{ projectId: string; q?: string }>();
  return <ReportFinishingScreen projectId={String(projectId)} q={typeof q === "string" ? q : undefined} />;
}
