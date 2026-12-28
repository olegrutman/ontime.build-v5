import { createFileRoute } from "@tanstack/react-router";
import InvoiceApprovalPage from "@/pages/external/InvoiceApprovalPage";

export const Route = createFileRoute("/external/invoice/$token")({
  component: InvoiceApprovalPage,
});
