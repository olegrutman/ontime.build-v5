import { describe, expect, it } from "vitest";

import { apnsPayload, apnsTokenIsDead, apnsWrongService, fcmMessage, fcmTokenIsDead, isFreshEnough, PUSH_MAX_AGE_MS, pushContent, shouldPush } from "@/lib/phonePushRules";

const alert = { id: "11111111-2222-3333-4444-555555555555", type: "CHANGE_APPROVED", title: "  Change order approved ", body: "WO-0003 was approved\nby Haley Custom Homes", action_url: "/project/p1/change-orders/c1" };

describe("who gets a push alert", () => {
  it("pushes until the person turns something off", () => {
    expect(shouldPush(null, "CHANGE_APPROVED")).toBe(true);
    expect(shouldPush({}, "CHANGE_APPROVED")).toBe(true);
    expect(shouldPush({ notify_push: true, notify_wo_approved: null }, "CHANGE_APPROVED")).toBe(true);
  });

  it("sends nothing once push notifications are switched off", () => {
    expect(shouldPush({ notify_push: false }, "CHANGE_APPROVED")).toBe(false);
    expect(shouldPush({ notify_push: false }, "CO_COMPLETED")).toBe(false);
  });

  it("follows the alert's own switch, and leaves the others alone", () => {
    expect(shouldPush({ notify_wo_approved: false }, "CHANGE_APPROVED")).toBe(false);
    expect(shouldPush({ notify_wo_approved: false }, "CHANGE_REJECTED")).toBe(true);
    expect(shouldPush({ notify_inv_paid: false }, "INVOICE_PAYMENT_REMINDER")).toBe(false);
  });

  it("does not let email or text switches stop a push", () => {
    expect(shouldPush({ notify_email: false, notify_sms: false }, "INVOICE_SUBMITTED")).toBe(true);
  });

  it("pushes an alert type that has no switch of its own", () => {
    expect(shouldPush({}, "CO_COMPLETED")).toBe(true);
  });
});

describe("how late a push may be", () => {
  const made = "2026-12-31T05:00:00.000Z";
  it("pushes a new alert and drops one from long ago", () => {
    expect(isFreshEnough(made, Date.parse(made) + 60_000)).toBe(true);
    expect(isFreshEnough(made, Date.parse(made) + PUSH_MAX_AGE_MS + 1)).toBe(false);
    expect(isFreshEnough(null, Date.now())).toBe(false);
  });
});

describe("what a phone is sent", () => {
  it("carries the alert and the page it is about", () => {
    const content = pushContent(alert);
    expect(content.title).toBe("Change order approved");
    expect(content.body).toBe("WO-0003 was approved by Haley Custom Homes");
    expect(content.data).toEqual({ id: alert.id, path: "/project/p1/change-orders/c1", lov: { kind: "alert" } });
  });

  it("sends invitations to the page where they are answered, and never a link off the site", () => {
    expect(pushContent({ ...alert, type: "PROJECT_INVITE" }).data.path).toBe("/dashboard");
    expect(pushContent({ ...alert, action_url: "https://elsewhere.example" }).data.path).toBe("/dashboard");
  });

  it("keeps long text to what a lock screen shows", () => {
    const content = pushContent({ ...alert, title: "T".repeat(300), body: "B".repeat(900) });
    expect(content.title.length).toBe(110);
    expect(content.body.length).toBe(240);
    expect(content.body.endsWith("…")).toBe(true);
  });

  it("gives an iPhone its data under body, and an Android phone the same data as text", () => {
    const apple = apnsPayload(alert);
    expect(apple.aps.alert).toEqual({ title: "Change order approved", body: "WO-0003 was approved by Haley Custom Homes" });
    expect(apple.body.id).toBe(alert.id);
    const android = fcmMessage("token-1234567890abcdef", alert).message;
    expect(android.token).toBe("token-1234567890abcdef");
    expect(android.data.channelId).toBe("alert");
    expect(JSON.parse(android.data.body)).toEqual(apple.body);
    expect(Object.values(android.data).every((value) => typeof value === "string")).toBe(true);
  });

  it("leaves the body line out when the alert has none", () => {
    expect(apnsPayload({ ...alert, body: null }).aps.alert).toEqual({ title: "Change order approved" });
  });
});

describe("when a phone is forgotten", () => {
  it("forgets a phone whose address no longer exists, not one that failed for another reason", () => {
    expect(apnsTokenIsDead(410, "Unregistered")).toBe(true);
    expect(apnsTokenIsDead(400, "BadDeviceToken")).toBe(true);
    expect(apnsTokenIsDead(403, "InvalidProviderToken")).toBe(false);
    expect(apnsTokenIsDead(429, "TooManyRequests")).toBe(false);
    expect(apnsTokenIsDead(500, "")).toBe(false);
    expect(fcmTokenIsDead(404, '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}')).toBe(true);
    expect(fcmTokenIsDead(401, "unauthorized")).toBe(false);
    expect(fcmTokenIsDead(429, "quota")).toBe(false);
  });

  it("tries Apple's other service before giving up on a token", () => {
    expect(apnsWrongService(400, "BadDeviceToken")).toBe(true);
    expect(apnsWrongService(410, "Unregistered")).toBe(false);
  });
});
