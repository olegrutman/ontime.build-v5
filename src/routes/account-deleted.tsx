import { createFileRoute } from "@tanstack/react-router";
import AccountDeleted from "@/pages/AccountDeleted";

export const Route = createFileRoute("/account-deleted")({
  component: AccountDeleted,
});
