import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { Navigate, useParams } from "@/lib/router-compat";

function LegacyRedirect() {
  const { id } = useParams();
  return <Navigate to={`/project/${id ?? ""}/setup`} replace />;
}

export const Route = createFileRoute("/project/$id/details-wizard")({
  component: () => (
    <RequireAuth>
      <LegacyRedirect />
    </RequireAuth>
  ),
});
