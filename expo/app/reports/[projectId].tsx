import { useLocalSearchParams } from "expo-router";

import { ReportsScreen } from "@/components/screens/reports";
import { parseReportKey } from "@/lib/reports";

export default function ProjectReportsRoute() {
  const { projectId, q } = useLocalSearchParams<{ projectId: string; q?: string }>();
  // Opened from the company report, the project report keeps its dates, basis and pending setting.
  return <ReportsScreen projectId={String(projectId)} opening={parseReportKey(typeof q === "string" ? q : undefined)} />;
}
