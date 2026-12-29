import type { CreateRfiInput, GetRfiOutput, ListProjectRfisOutput } from "./api.gen";
import { dayLabel } from "./invoice-review";
import type { Tone } from "./projects-view";

export type RfiRow = ListProjectRfisOutput["rfis"][number];
export type Rfi = GetRfiOutput;

/** A status colour this version doesn't know reads as a quiet mark. */
export function rfiTone(tone: RfiRow["tone"]): Tone {
  return tone === "green" || tone === "amber" || tone === "red" ? tone : "neutral";
}

/** The list under one status tab, narrowed by a search over the title and the RFI number, as on the website. */
export function filterRfis(rfis: RfiRow[], filter: string, query: string): RfiRow[] {
  const term = query.trim().toLowerCase();
  return rfis
    .filter((rfi) => filter === "ALL" || rfi.status === filter)
    .filter((rfi) => !term || rfi.title.toLowerCase().includes(term) || rfi.number.toLowerCase().includes(term));
}

/** "From: IMIS · To: Haley Custom Homes · Due: Jun 18, 2026". */
export function rfiLine(rfi: Pick<RfiRow, "fromCompany" | "toCompany" | "dueDate">): string {
  return [`From: ${rfi.fromCompany ?? "—"}`, `To: ${rfi.toCompany ?? "—"}`, rfi.dueDate ? `Due: ${dayLabel(rfi.dueDate)}` : null].filter(Boolean).join(" · ");
}

export interface RfiDraft {
  title: string;
  question: string;
  urgency: string;
  toCompanyId: string | null;
  /** "2026-06-18", or null for no due date. */
  dueDate: string | null;
}

export const emptyRfiDraft = (): RfiDraft => ({ title: "", question: "", urgency: "normal", toCompanyId: null, dueDate: null });

/** What is still missing before an RFI can be sent; null when it is ready. The server checks again. */
export function rfiDraftProblem(draft: RfiDraft): string | null {
  if (!draft.title.trim()) return "Give the RFI a title.";
  if (draft.title.trim().length > 200) return "Keep the title under 200 characters.";
  if (!draft.question.trim()) return "Write the question.";
  if (draft.question.trim().length > 5000) return "Keep the question under 5,000 characters.";
  if (!draft.toCompanyId) return "Choose the company to send it to.";
  return null;
}

export function rfiCreateInput(projectId: string, draft: RfiDraft): CreateRfiInput {
  return {
    id: projectId,
    title: draft.title.trim(),
    question: draft.question.trim(),
    urgency: draft.urgency as CreateRfiInput["urgency"],
    toCompanyId: draft.toCompanyId ?? "",
    dueDate: draft.dueDate,
  };
}

export function answerProblem(answer: string): string | null {
  if (!answer.trim()) return "Type your answer.";
  if (answer.trim().length > 5000) return "Keep the answer under 5,000 characters.";
  return null;
}

/** "Jun 18, 2026, 2:05 PM" in the person's own time. */
export function momentLabel(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}
