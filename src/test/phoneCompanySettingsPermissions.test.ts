import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ company: vi.fn(), loadAccount: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/api-route", () => ({
  apiHandlers: (operation: unknown) => operation,
  apiPost: (operation: unknown) => operation,
  apiError: (status: number, message: string) => Object.assign(new Error(message), { status }),
}));
vi.mock("@/lib/phone-company.server", () => ({ myCompany: mocks.company }));
vi.mock("@/lib/phone-account.server", () => ({ loadAccount: mocks.loadAccount, imageBytes: () => new Uint8Array([255, 216, 255, 0]) }));
vi.mock("@/lib/phone-orders.server", () => ({ refusal: (error: Error) => error }));

import { Route as LogoRoute } from "@/routes/api/public/account.logo";
import { Route as PricingRoute } from "@/routes/api/public/account.pricing";
import { Route as CompanyRoute } from "@/routes/api/public/account.company";

type TestRoute = { server: { handlers: { handler: (context: unknown) => Promise<unknown> } } };
const handler = (route: unknown) => (route as TestRoute).server.handlers.handler;
const operations = [
  { name: "logo replacement", run: handler(LogoRoute), input: { image: "jpeg" } },
  { name: "logo removal", run: handler(LogoRoute), input: { image: null } },
  { name: "pricing defaults", run: handler(PricingRoute), input: { hourlyRate: 50, markupPercent: 10, minimumCharge: 0, crewSize: 1, workdayHours: 8 } },
  { name: "company details", run: handler(CompanyRoute), input: { trade: null, phone: "", name: "Company" } },
];

beforeEach(() => vi.clearAllMocks());

describe("phone company settings enforce the same management permission as the screen", () => {
  for (const operation of operations) {
    it(`refuses ${operation.name} before any storage or table access for a non-manager`, async () => {
      mocks.company.mockResolvedValue({ canManage: false, org: { id: "company", type: "TC" } });
      const from = vi.fn();
      const storage = vi.fn();
      const rpc = vi.fn();
      await expect(operation.run({ input: operation.input, supabase: { from, storage: { from: storage }, rpc }, userId: "member" }))
        .rejects.toMatchObject({ status: 403 });
      expect(from).not.toHaveBeenCalled();
      expect(storage).not.toHaveBeenCalled();
      expect(rpc).not.toHaveBeenCalled();
      expect(mocks.loadAccount).not.toHaveBeenCalled();
    });

    it(`allows an authorized manager to save ${operation.name}`, async () => {
      mocks.company.mockResolvedValue({ canManage: true, org: { id: "company", type: "TC" } });
      const result = { data: [{ id: "saved" }], error: null };
      const chain = {
        update: vi.fn(() => chain), insert: vi.fn(() => chain), select: vi.fn(() => chain),
        eq: vi.fn(() => chain), maybeSingle: vi.fn(async () => ({ data: { id: "settings" }, error: null })),
        then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
      };
      const storage = { list: vi.fn(async () => ({ data: [{ name: "old.jpg" }], error: null })), upload: vi.fn(async () => ({ error: null })), remove: vi.fn(async () => ({ error: null })), getPublicUrl: () => ({ data: { publicUrl: "https://example.com/logo.jpg" } }) };
      const from = vi.fn(() => chain);
      mocks.loadAccount.mockResolvedValue({ saved: true });
      await expect(operation.run({ input: operation.input, supabase: { from, storage: { from: () => storage }, rpc: async () => ({ data: true, error: null }) }, userId: "manager", request: new Request("http://localhost:8080") }))
        .resolves.toEqual({ saved: true });
      expect(chain.update).toHaveBeenCalledOnce();
      if (operation.name.startsWith("logo")) {
        expect(storage.list).toHaveBeenCalledWith("company");
        expect(storage.remove).toHaveBeenCalledWith(["company/old.jpg"]);
      }
    });
  }
});