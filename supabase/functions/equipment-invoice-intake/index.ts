import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.3.8";
import type {} from "../_shared/ai-gateway/models.d.ts";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MODEL = "openai/gpt-6-astra" as const;

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

function locationText(project: { address: unknown; city: string | null; state: string | null; zip: string | null }) {
  let street = "";
  if (typeof project.address === "string") street = project.address;
  else if (project.address && typeof project.address === "object") {
    const address = project.address as Record<string, unknown>;
    street = [address.street, address.address, address.line1].find((v) => typeof v === "string") as string || "";
  }
  return [street, project.city, project.state, project.zip].filter(Boolean).join(", ");
}

const fieldsSchema = z.object({
  org_id: z.string().uuid(),
  fixed_project_id: z.string().uuid().optional(),
});

const extractionSchema = z.object({
  vendor: z.string().max(300),
  description: z.string().max(1000),
  invoice_number: z.string().max(200),
  invoice_date: z.string().max(20),
  rental_start: z.string().max(20),
  rental_end: z.string().max(20),
  amount: z.number().finite().nonnegative(),
  project_id: z.string().max(100),
  project_confidence: z.number().finite().min(0).max(1),
  match_reason: z.string().max(500),
  warnings: z.array(z.string().max(400)).max(8),
});

function validDate(value: string) {
  if (!value) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

async function readInvoice(file: File, projects: { id: string; name: string; location: string }[], fixedProjectId?: string) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const signature = new TextDecoder().decode(bytes.subarray(0, 5));
  if (signature !== "%PDF-") throw new HttpError(400, "The selected file is not a valid PDF.");

  const prompt = `Read this equipment rental or equipment-service invoice and return strict JSON only.

Extract only facts visible in the document:
- vendor: rental or equipment company that issued the invoice.
- description: concise description of the machine(s) or equipment, including model or serial when shown. Do not list ordinary invoice charges as equipment.
- invoice_number, invoice_date, rental_start and rental_end: use YYYY-MM-DD for dates; use an empty string when absent or unclear. Leave rental_end empty if the equipment is still on rent.
- amount: total charges on THIS invoice, including delivery, fuel, fees and tax. Do not use a previous balance, a payment amount, or a remaining account balance. Use 0 if the total cannot be determined.
- project_id: the best matching id from the accepted projects below, based only on job/site address, job name or number, or other printed project evidence. Use an empty string when there is no reliable match; never invent a match.
- project_confidence: 0 to 1 for the project match.
- match_reason: one short sentence naming the printed evidence. Empty when there is no match.
- warnings: brief notes about unreadable or missing important details. Do not warn about optional fields that are simply absent.

Accepted projects (the only allowed project ids):
${JSON.stringify(projects)}
${fixedProjectId ? `The user started this upload inside project ${fixedProjectId}. Still report the document evidence honestly.` : "The user started this upload from the company-wide invoice screen."}`;

  const stream = await streamResponse({
    model: MODEL,
    input: [{
      role: "user",
      content: [
        { type: "input_text", text: prompt },
        { type: "input_file", filename: file.name, file_data: `data:application/pdf;base64,${bytesToBase64(bytes)}` },
      ],
    }],
    text: {
      format: {
        type: "json_schema",
        name: "equipment_invoice",
        strict: true,
        schema: {
          type: "object",
          properties: {
            vendor: { type: "string" },
            description: { type: "string" },
            invoice_number: { type: "string" },
            invoice_date: { type: "string" },
            rental_start: { type: "string" },
            rental_end: { type: "string" },
            amount: { type: "number" },
            project_id: { type: "string" },
            project_confidence: { type: "number" },
            match_reason: { type: "string" },
            warnings: { type: "array", items: { type: "string" } },
          },
          required: ["vendor", "description", "invoice_number", "invoice_date", "rental_start", "rental_end", "amount", "project_id", "project_confidence", "match_reason", "warnings"],
          additionalProperties: false,
        },
      },
    },
    reasoning: { effort: "low" },
    max_output_tokens: 2000,
  });

  let output = "";
  let refusal = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") output += event.delta;
    if (event.type === "response.refusal.delta") refusal += event.delta;
  }
  if (refusal) throw new HttpError(422, "The invoice reader could not process this document. Try a clearer PDF or enter the cost manually.");
  if (!output.trim()) throw new HttpError(502, "The invoice reader returned no details. Please try again or enter the cost manually.");

  let raw: unknown;
  try { raw = JSON.parse(output); } catch {
    throw new HttpError(502, "The invoice reader returned an unreadable result. Please try again or enter the cost manually.");
  }
  const parsed = extractionSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(502, "The invoice reader returned incomplete details. Please try again or enter the cost manually.");
  return parsed.data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new HttpError(401, "Please sign in again.");
    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > MAX_FILE_BYTES + 2 * 1024 * 1024) throw new HttpError(400, "The PDF must be 20 MB or smaller.");

    const form = await req.formData();
    const fields = fieldsSchema.safeParse({
      org_id: form.get("org_id"),
      fixed_project_id: form.get("fixed_project_id") || undefined,
    });
    if (!fields.success) throw new HttpError(400, "The upload details are invalid. Please try again.");
    const file = form.get("file");
    if (!(file instanceof File)) throw new HttpError(400, "Choose a PDF invoice.");
    if (file.size <= 0) throw new HttpError(400, "This PDF is empty. Choose a different file.");
    if (file.size > MAX_FILE_BYTES) throw new HttpError(400, "The PDF must be 20 MB or smaller.");
    if (file.type && file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      throw new HttpError(400, "Choose a PDF invoice.");
    }

    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) throw new HttpError(401, "Please sign in again.");

    const { data: membership, error: membershipError } = await userClient
      .from("user_org_roles")
      .select("id, organization:organizations(type)")
      .eq("user_id", authData.user.id)
      .eq("organization_id", fields.data.org_id)
      .maybeSingle();
    if (membershipError) throw membershipError;
    const orgType = one(membership?.organization as { type: string } | { type: string }[] | null)?.type;
    if (!membership || !["GC", "TC", "FC"].includes(orgType || "")) {
      throw new HttpError(403, "Your company cannot add equipment costs here.");
    }

    const { data: participantRows, error: projectsError } = await userClient
      .from("project_participants")
      .select("project_id, project:projects(id, name, address, city, state, zip, is_practice, status)")
      .eq("organization_id", fields.data.org_id)
      .eq("invite_status", "ACCEPTED")
      .order("project_id")
      .limit(1000);
    if (projectsError) throw projectsError;

    const projects = (participantRows || []).flatMap((row) => {
      const project = one(row.project as unknown as Record<string, unknown> | Record<string, unknown>[] | null);
      if (!project || project.is_practice === true) return [];
      return [{
        id: String(project.id),
        name: String(project.name),
        location: locationText(project as { address: unknown; city: string | null; state: string | null; zip: string | null }),
        status: String(project.status || ""),
      }];
    }).sort((a, b) => (a.status === "active" ? 0 : 1) - (b.status === "active" ? 0 : 1) || a.name.localeCompare(b.name));

    if (!projects.length) throw new HttpError(403, "Your company has no accepted projects for equipment costs.");
    if (fields.data.fixed_project_id && !projects.some((p) => p.id === fields.data.fixed_project_id)) {
      throw new HttpError(403, "Your company is not on this project.");
    }

    const promptProjects = projects.map(({ id, name, location }) => ({ id, name, location }));
    const extracted = await readInvoice(file, promptProjects, fields.data.fixed_project_id);
    const matched = projects.some((p) => p.id === extracted.project_id);
    const warnings = [...extracted.warnings];
    if (extracted.project_id && !matched) warnings.push("The suggested project was not available, so choose the project yourself.");

    return json({
      vendor: extracted.vendor.trim(),
      description: extracted.description.trim(),
      invoiceNumber: extracted.invoice_number.trim(),
      invoiceDate: validDate(extracted.invoice_date),
      rentalStart: validDate(extracted.rental_start),
      rentalEnd: validDate(extracted.rental_end),
      amount: Math.round(extracted.amount * 100) / 100,
      projectId: matched ? extracted.project_id : "",
      projectConfidence: matched ? extracted.project_confidence : 0,
      matchReason: matched ? extracted.match_reason.trim() : "",
      warnings,
      projects: promptProjects,
    });
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    if (error instanceof GatewayError) {
      console.error("Equipment invoice AI failed", { code: error.code, httpStatus: error.httpStatus, ids: error.ids });
      if (error.httpStatus === 402) return json({ error: "AI reading is unavailable until workspace credits are restored. You can still enter the cost manually." }, 402);
      if (error.httpStatus === 429) return json({ error: "The invoice reader is busy. Please wait a moment before trying again." }, 429);
      return json({ error: "The PDF could not be read right now. Try again or enter the cost manually." }, 500);
    }
    console.error("Equipment invoice upload failed", error instanceof Error ? error.message : "Unknown error");
    return json({ error: "The invoice could not be uploaded. Please try again." }, 500);
  }
});
