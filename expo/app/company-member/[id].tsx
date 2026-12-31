import { useLocalSearchParams } from "expo-router";

import { CompanyMemberScreen } from "@/components/screens/company-member";

export default function CompanyMemberRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CompanyMemberScreen id={String(id)} />;
}
