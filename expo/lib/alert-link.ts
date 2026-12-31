/**
 * Where a tapped push alert opens in the app, worked out from the website page the alert is about.
 * A page the app has no screen for returns null, and the alert opens the Alerts tab instead.
 */
const ID = "([0-9a-fA-F-]{36})";

export type PushWords = { status: string; detail: string; action: string | null };
export type PushState = "preview" | "ask" | "blocked" | "connecting" | "on" | "unavailable" | "failed";

export function alertHref(path: string | null | undefined): string | null {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
  const [route = "", query = ""] = path.split("#")[0]!.split("?");
  const asked = (name: string) => {
    const value = new URLSearchParams(query).get(name) ?? "";
    return new RegExp(`^${ID}$`).test(value) ? value : null;
  };
  const match = (pattern: string) => new RegExp(`^${pattern}/?$`).exec(route);

  // Invitations and requests are answered on Today.
  if (match("/dashboard")) return "/";
  if (match("/org/team")) return "/company-team";
  const order = match(`/project/${ID}/change-orders/${ID}`);
  if (order) return `/order/${order[2]}`;
  const reports = match(`/project/${ID}/(?:daily-reports|daily-log)`);
  if (reports) {
    const report = asked("report");
    return report ? `/field-report/${report}` : `/field-reports/${reports[1]}`;
  }
  const invoices = match(`/project/${ID}/invoices`);
  if (invoices) {
    const invoice = asked("invoice");
    return invoice ? `/invoice/${invoice}` : `/invoices/${invoices[1]}`;
  }
  const projectOrders = match(`/project/${ID}/purchase-orders`);
  if (projectOrders) return `/purchase-orders/${projectOrders[1]}`;
  const purchase = match(`/purchase-orders/${ID}`);
  if (purchase) return `/purchase-order/${purchase[1]}`;
  const rfis = match(`/project/${ID}/rfis`);
  if (rfis) return `/rfis/${rfis[1]}`;
  const project = match(`/project/${ID}`);
  if (project) return `/project/${project[1]}`;
  return null;
}

/** The words for the "this phone" row in Notifications. */
export function pushWords(state: PushState): PushWords {
  switch (state) {
    case "preview":
      return { status: "Not here", detail: "Push alerts work in the app installed on your phone, not in this preview.", action: null };
    case "ask":
      return { status: "Off", detail: "Get an alert on this phone's lock screen when something needs you, even with the app closed.", action: "Turn on" };
    case "blocked":
      return { status: "Blocked", detail: "Notifications for Ontime are turned off in this phone's settings.", action: "Open phone settings" };
    case "connecting":
      return { status: "Connecting", detail: "Setting this phone up for alerts.", action: null };
    case "on":
      return { status: "On", detail: "This phone gets your alerts. The switches below choose which ones.", action: null };
    case "unavailable":
      return { status: "Not yet", detail: "This version of the app can't receive push alerts yet. Install the newest version when it's ready.", action: null };
    case "failed":
      return { status: "Not connected", detail: "This phone couldn't be set up for alerts. Check your connection.", action: "Try again" };
  }
}

export function pushState(native: boolean, permission: "unknown" | "undetermined" | "granted" | "provisional" | "denied", registration: "idle" | "registered" | "unavailable" | "failed"): PushState {
  if (!native) return "preview";
  if (permission === "denied") return "blocked";
  if (permission === "undetermined") return "ask";
  if (permission === "unknown") return "connecting";
  if (registration === "registered") return "on";
  if (registration === "unavailable") return "unavailable";
  return registration === "failed" ? "failed" : "connecting";
}
