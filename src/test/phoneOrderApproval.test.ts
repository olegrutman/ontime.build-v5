import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ loadOrder: vi.fn(), recordDecision: vi.fn(), rpc: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/api-route", () => ({
  apiHandlers: (operation: unknown) => operation,
  apiPost: (operation: unknown) => operation,
  apiError: (status: number, message: string) => Object.assign(new Error(message), { status }),
}));
vi.mock("@/lib/phone-orders.server", () => ({
  loadOrder: mocks.loadOrder,
  recordDecision: mocks.recordDecision,
  refusal: (error: { message: string }) => new Error(error.message),
}));

import { Route as ApprovalRoute } from "@/routes/api/public/orders.$id.approve";
import { Route as SendBackRoute } from "@/routes/api/public/orders.$id.send-back";
import { Route as CrewHoursRoute } from "@/routes/api/public/orders.$id.crew-hours";

type TestRoute = { server: { handlers: { handler: (context: unknown) => Promise<unknown> } } };
const approve = (ApprovalRoute as unknown as TestRoute).server.handlers.handler;
const sendBack = (SendBackRoute as unknown as TestRoute).server.handlers.handler;
const crewHours = (CrewHoursRoute as unknown as TestRoute).server.handlers.handler;
const id = "11111111-1111-4111-8111-111111111111";
const context = (input: Record<string, unknown>) => ({ input: { id, ...input }, supabase: { rpc: mocks.rpc }, userId: "reviewer", request: new Request("http://localhost/api/public/orders/approve") });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadOrder.mockResolvedValue({
    mode: "contractor", itemCount: 3, pendingItemIds: ["a", "b", "c"],
    detail: { id, review: { canApprove: true, canSendBack: false, note: "Review its items on the website." } },
  });
});

describe("phone approval saves all item decisions and final approval in one transaction", () => {
  it("makes only one atomic call for a multi-item approval", async () => {
    mocks.rpc.mockResolvedValue({ data: { status: "approved", approved_amount: 5000 }, error: null });
    await approve(context({ billOwner: true, ownerMarkupPercent: 15 }));
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("approve_phone_order_atomic", { _co_id: id, _pass_to_owner: true, _owner_markup_percent: 15 });
    expect(mocks.recordDecision).toHaveBeenCalledOnce();
    expect(mocks.loadOrder).toHaveBeenCalledTimes(2);
  });
  it("does not write item decisions separately or record success after finalization fails", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "Approved actuals exceed the Not-to-exceed ceiling" } });
    await expect(approve(context({ billOwner: false }))).rejects.toThrow(/ceiling/);
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("approve_phone_order_atomic", { _co_id: id, _pass_to_owner: false });
    expect(mocks.recordDecision).not.toHaveBeenCalled();
    expect(mocks.loadOrder).toHaveBeenCalledOnce();
  });
  it("refuses a direct multi-item rejection before attempting a write", async () => {
    await expect(sendBack(context({ note: "Needs correction" }))).rejects.toThrow(/website/);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.recordDecision).not.toHaveBeenCalled();
  });
});

describe("phone crew-hour review decides every waiting entry in one call", () => {
  const submissionId = "22222222-2222-4222-8222-222222222222";
  const a = "33333333-3333-4333-8333-333333333333";
  const b = "44444444-4444-4444-8444-444444444444";
  beforeEach(() => {
    mocks.loadOrder.mockResolvedValue({ mode: "crew", detail: { id, crewReview: { submissionId, entries: [{ id: a }, { id: b }] } } });
  });
  it("sends all decisions together, with the reason on the rejection", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    await crewHours(context({ submissionId, decisions: [{ entryId: a, accept: true }, { entryId: b, accept: false, reason: "Two hours too many" }] }));
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("confirm_crew_pricing_review", {
      _submission_id: submissionId,
      _decisions: [{ id: a, decision: "approved", note: null }, { id: b, decision: "rejected", note: "Two hours too many" }],
    });
  });
  it("saves nothing when an entry is undecided or a rejection has no reason", async () => {
    await expect(crewHours(context({ submissionId, decisions: [{ entryId: a, accept: true }] }))).rejects.toThrow(/changed/);
    await expect(crewHours(context({ submissionId, decisions: [{ entryId: a, accept: true }, { entryId: b, accept: false }] }))).rejects.toThrow(/why/);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("refuses hours that are no longer waiting on this person", async () => {
    mocks.loadOrder.mockResolvedValue({ mode: "none", detail: { id, crewReview: null } });
    await expect(crewHours(context({ submissionId, decisions: [{ entryId: a, accept: true }] }))).rejects.toThrow(/already reviewed/);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
