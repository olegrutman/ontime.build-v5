import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import Profile from "@/pages/Profile";

export const Route = createFileRoute("/profile")({
  component: () => (
    <RequireAuth>
      <Profile />
    </RequireAuth>
  ),
});
