import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import Reminders from "@/pages/Reminders";

export const Route = createFileRoute("/reminders")({
  component: () => (
    <RequireAuth>
      <Reminders />
    </RequireAuth>
  ),
});
