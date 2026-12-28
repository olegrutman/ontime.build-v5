import { useLocalSearchParams } from "expo-router";

import { InvitationScreen } from "@/components/screens/invitation";

export default function InvitationRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <InvitationScreen projectId={String(projectId)} />;
}
