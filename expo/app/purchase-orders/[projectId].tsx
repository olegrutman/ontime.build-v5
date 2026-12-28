import { useLocalSearchParams } from "expo-router";

import { ProjectPurchaseOrdersScreen } from "@/components/screens/project-purchase-orders";

export default function ProjectPurchaseOrdersRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectPurchaseOrdersScreen projectId={String(projectId)} />;
}
