import { useLocalSearchParams } from "expo-router";

import { ProjectProposalsScreen } from "@/components/screens/project-proposals";

export default function ProposalsRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectProposalsScreen projectId={String(projectId)} />;
}
