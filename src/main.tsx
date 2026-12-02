import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import { restoreNativeSession } from "./lib/nativeSessionPersistence";
import "./index.css";

if (!Capacitor.isNativePlatform()) {
  // Keep home-screen identity, without an app-shell cache or automatic reloads.
  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = "/manifest.webmanifest";
  document.head.appendChild(manifest);
}

const root = document.getElementById("root");
// Restore the saved phone session before the auth client reads storage.
restoreNativeSession().then(async () => {
  const [{ default: App }, { supabase }, { mirrorNativeSession }] = await Promise.all([
    import("./App.tsx"),
    import("./integrations/supabase/client"),
    import("./lib/nativeSessionPersistence"),
  ]);
  if (Capacitor.isNativePlatform()) {
    supabase.auth.onAuthStateChange((event) => {
      // Let the client write localStorage first, then copy it to native storage.
      setTimeout(() => void mirrorNativeSession(event === "SIGNED_OUT"), 0);
    });
  }
  if (root) createRoot(root).render(<App />);
});
