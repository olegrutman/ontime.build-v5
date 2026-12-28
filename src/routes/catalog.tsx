import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import CatalogPage from "@/pages/CatalogPage";

export const Route = createFileRoute("/catalog")({
  component: () => (
    <RequireAuth>
      <CatalogPage />
    </RequireAuth>
  ),
});
