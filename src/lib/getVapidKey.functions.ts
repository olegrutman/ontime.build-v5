import { createServerFn } from "@tanstack/react-start";

// Public key browsers need to subscribe to push notifications.
export const getVapidKey = createServerFn({ method: "GET" }).handler(async () => {
  const publicKey = process.env["VAPID_PUBLIC_KEY"];
  return { publicKey: publicKey ? publicKey : null };
});
