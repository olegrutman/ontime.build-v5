import { createFileRoute } from "@tanstack/react-router";
import POSupplierPricingPage from "@/pages/external/POSupplierPricingPage";

export const Route = createFileRoute("/external/po/$token")({
  component: POSupplierPricingPage,
});
