/** Canonical invoice destination: keep the project context and select its invoice. */
export function invoiceDetailHref(projectId: string, invoiceId: string): string {
  return `/project/${encodeURIComponent(projectId)}/invoices?invoice=${encodeURIComponent(invoiceId)}`;
}
