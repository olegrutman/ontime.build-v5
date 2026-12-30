import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { invoiceActions, InvoiceList, invoiceSides, invoiceTodo, invoiceVisible } from "@/lib/api-schemas/invoices";
import { toIso } from "@/lib/api-schemas/today";
import { invoicingRoleFor } from "@/lib/coInvoiceBuild";
import { invoiceParties, myOrgIds } from "@/lib/phone-invoices.server";
import { orderViewer } from "@/lib/phone-order-list.server";
import { scheduleInvoiceStart } from "@/lib/phone-sov.server";

// A project's invoices, newest first; more than this is a history to read on the website.
const LIMIT = 300;

export const Route = createFileRoute("/api/public/invoices")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listInvoices",
        summary: "The invoices of one project that the signed-in person's companies sent or received.",
        input: z.object({ projectId: z.string() }),
        output: InvoiceList,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.projectId).success) throw apiError(404, "Project not found");
          const [invoices, orgIds] = await Promise.all([
            supabase
              .from("invoices")
              .select("id, invoice_number, status, total_amount, contract_id, po_id, payment_sent_at, submitted_at, approved_at, created_at")
              .eq("project_id", input.projectId)
              .order("created_at", { ascending: false })
              .order("id")
              .limit(LIMIT),
            myOrgIds(supabase, userId),
          ]);
          if (invoices.error) throw invoices.error;
          const [project, viewer] = await Promise.all([
            supabase.from("projects").select("id, status, contract_mode").eq("id", input.projectId).maybeSingle(),
            orderViewer(supabase, userId, input.projectId).catch(() => null),
          ]);
          // A Subcontractor or Crew bills its work orders on a remodel / T&M project; other invoices start on the website.
          const canStart = project.data?.contract_mode === "tm" && !!viewer && invoicingRoleFor(viewer.orgType) !== null;
          const scheduleStart = project.data && viewer ? await scheduleInvoiceStart(supabase, viewer, project.data) : null;
          const parties = await invoiceParties(supabase, invoices.data);
          const companyIds = [...new Set([...parties.values()].flatMap((entry) => [entry.issuer, ...entry.payers]).filter((id): id is string => !!id))];
          const companies = companyIds.length
            ? await supabase.from("organizations").select("id, name").in("id", companyIds)
            : { data: [], error: null };
          if (companies.error) throw companies.error;
          const companyName = new Map(companies.data.map((row) => [row.id, row.name]));

          return {
            newInvoice: canStart ? { label: "New invoice" } : null,
            newScheduleInvoice: scheduleStart,
            invoices: invoices.data.flatMap((row) => {
              const entry = parties.get(row.id) ?? { issuer: null, payers: [] };
              const sides = invoiceSides(entry, orgIds);
              // Only the two sides of an invoice list it, and a draft only for its writer.
              if (!invoiceVisible(row.status, sides.isIssuer, sides.isPayer)) return [];
              const paymentSent = !!row.payment_sent_at;
              const other = sides.isIssuer ? entry.payers[0] : entry.issuer;
              return [
                {
                  id: row.id,
                  number: row.invoice_number,
                  status: row.status,
                  total: Number(row.total_amount ?? 0),
                  otherCompany: other ? (companyName.get(other) ?? null) : null,
                  sentByMe: sides.isIssuer,
                  paymentSent,
                  since: toIso(row.submitted_at ?? row.created_at),
                  approvedAt: toIso(row.approved_at),
                  todo: invoiceTodo(invoiceActions({ status: row.status, paymentSent, ...sides }), paymentSent),
                },
              ];
            }),
          };
        },
      }),
    ),
  },
});
