import { createFileRoute } from "@tanstack/react-router";
import COApprovalPage from "@/pages/external/COApprovalPage";

export const Route = createFileRoute("/external/co-approve/$token")({
  component: COApprovalPage,
});
