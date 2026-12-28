import { createFileRoute } from "@tanstack/react-router";
import RolePage from "@/pages/RolePage";

export const Route = createFileRoute("/for/$slug")({
  component: RolePage,
});
