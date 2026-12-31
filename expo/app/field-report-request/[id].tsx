import { useLocalSearchParams } from "expo-router";

import { FieldReportRequestEditScreen } from "@/components/screens/field-report-request-edit";

export default function FieldReportRequestRoute() {
  const { id, project, company } = useLocalSearchParams<{ id: string; project?: string; company?: string }>();
  return <FieldReportRequestEditScreen id={String(id)} {...(project ? { projectId: String(project) } : {})} {...(company ? { companyId: String(company) } : {})} />;
}
