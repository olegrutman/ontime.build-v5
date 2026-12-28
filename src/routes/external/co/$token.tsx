import { createFileRoute } from "@tanstack/react-router";
import COExternalView from "@/pages/external/COExternalView";

export const Route = createFileRoute("/external/co/$token")({
  component: COExternalView,
});
