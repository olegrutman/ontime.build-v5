import { Component, Suspense, useEffect, type ErrorInfo, type ReactNode } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { DemoProvider, useDemo } from "@/contexts/DemoContext";
import { DemoBanner } from "@/components/demo";
import { SashaBubble } from "@/components/sasha";
import { PracticeProjectBadge } from "@/components/sasha/PracticeProjectBadge";
import { SmsOptInPrompt } from "@/components/sms/SmsOptInPrompt";
import { SashaGuideProvider } from "@/hooks/useSashaGuide";
import { ImpersonationBanner } from "@/components/platform/ImpersonationBanner";
import { NativeDeepLinkHandler } from "@/components/auth/NativeDeepLinkHandler";
import { RoleThemeBridge } from "@/contexts/RoleThemeContext";
import { supabase } from "@/integrations/supabase/client";
import { mirrorNativeSession, restoreNativeSession } from "@/lib/nativeSessionPersistence";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import NotFound from "@/pages/NotFound";
import appCss from "../styles.css?url";

const SITE_TITLE = "Ontime.Build — Construction Ops for GCs, Trades & Suppliers";

// ported from index.html: structured data for search engines
const SOFTWARE_LD = "{\"@context\":\"https://schema.org\",\"@type\":\"SoftwareApplication\",\"name\":\"Ontime.Build\",\"applicationCategory\":\"BusinessApplication\",\"operatingSystem\":\"Web\",\"description\":\"Construction operations platform connecting General Contractors, Trade Contractors, Field Crews, and Suppliers in one financial loop.\",\"offers\":{\"@type\":\"Offer\",\"price\":\"89\",\"priceCurrency\":\"USD\"},\"url\":\"https://pm.ontime.build/\"}";
const FAQ_LD = "{\"@context\":\"https://schema.org\",\"@type\":\"FAQPage\",\"mainEntity\":[{\"@type\":\"Question\",\"name\":\"How is Ontime.Build priced?\",\"acceptedAnswer\":{\"@type\":\"Answer\",\"text\":\"Flat price per company per month — unlimited projects and unlimited users. No per-seat tax, no feature-gated tiers.\"}},{\"@type\":\"Question\",\"name\":\"Who owns the project data?\",\"acceptedAnswer\":{\"@type\":\"Answer\",\"text\":\"You do. Every organization owns its own data and can export project records to PDF or CSV at any time.\"}},{\"@type\":\"Question\",\"name\":\"Can a GC see my labor margins as a Trade Contractor?\",\"acceptedAnswer\":{\"@type\":\"Answer\",\"text\":\"No — by default, your labor cost and markup are invisible to the GC. Per-project markup disclosure can be hidden, summary, or detailed.\"}},{\"@type\":\"Question\",\"name\":\"Does it work on a phone in the field?\",\"acceptedAnswer\":{\"@type\":\"Answer\",\"text\":\"Yes. The Field Crew interface is mobile-first with task board, photo + voice capture, and offline-tolerant submissions. Installs as a PWA.\"}},{\"@type\":\"Question\",\"name\":\"How long does onboarding take?\",\"acceptedAnswer\":{\"@type\":\"Answer\",\"text\":\"Most teams set up their first project in under 30 minutes using the 5-step project wizard with AI-generated SOV.\"}}]}";

// ported from index.html: collects early errors before React takes over
const PRE_BOOT_SCRIPT = `// Pre-boot diagnostics: a failure here happens before React exists, so it
// must be captured and shown without any framework code.
(function () {
  window.__ontimeErrors = [];
  var shown = false;
  function errorId() {
    return Math.random().toString(36).slice(2, 8).toUpperCase();
  }
  function showFailure(message) {
    if (shown) return;
    var root = document.getElementById("root");
    if (!root || root.childElementCount > 0) return; // React already mounted
    shown = true;
    var id = errorId();
    root.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;background:#0F172A;color:#fff">' +
      '<div style="max-width:460px;text-align:center">' +
      '<h1 style="font-size:20px;margin:0 0 12px">Ontime.Build could not start</h1>' +
      '<p style="font-size:14px;line-height:1.5;opacity:.8;margin:0 0 8px">' +
      message +
      "</p>" +
      '<p style="font-size:12px;opacity:.6;margin:0 0 20px">Error ID: ' +
      id +
      " &middot; " +
      navigator.userAgent.slice(0, 120) +
      "</p>" +
      '<button onclick="location.reload()" style="background:#F97316;color:#0F172A;border:0;border-radius:10px;padding:10px 18px;font-weight:600;cursor:pointer">Reload</button>' +
      "</div></div>";
  }
  window.__ontimeShowFailure = showFailure;
  window.addEventListener("error", function (e) {
    window.__ontimeErrors.push(String((e && e.message) || e));
    showFailure(
      "The application could not load in this browser. Please update your browser, or contact support with the error ID below."
    );
  });
  window.addEventListener("unhandledrejection", function (e) {
    window.__ontimeErrors.push(String((e && e.reason) || e));
  });
  // Nothing rendered after 15s => something upstream is blocked.
  setTimeout(function () {
    showFailure(
      "The app did not finish loading. Your network may be blocking part of the Ontime.Build service. Check your connection or contact your network administrator."
    );
  }, 15000);
})();
    `;

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0, viewport-fit=cover" },
      { title: SITE_TITLE },
      {
        name: "description",
        content:
          "One platform for GCs, Trade Contractors, Field Crews, and Suppliers. SOV invoicing, change orders, purchase orders, and closed-loop returns — with role-based privacy.",
      },
      { name: "author", content: "Ontime.Build" },
      { name: "theme-color", content: "#0F172A" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Ontime.Build" },
      { property: "og:title", content: SITE_TITLE },
      {
        property: "og:description",
        content:
          "One platform for GCs, Trade Contractors, Field Crews, and Suppliers. SOV invoicing, change orders, purchase orders, and closed-loop returns.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://pm.ontime.build/" },
      { property: "og:image", content: "/ontime-logo.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@OntimeBuild" },
      { name: "twitter:image", content: "/ontime-logo.png" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "canonical", href: "https://pm.ontime.build/" },
      { rel: "icon", href: "/ontime-logo.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/ontime-logo.png" },
      // Home-screen identity only: no app-shell cache or automatic reloads.
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;500;600;700;800;900&family=DM+Sans:ital,wght@0,300;0,400;0,500;0,600;1,400&family=IBM+Plex+Mono:wght@400;500;600&family=Barlow:wght@400;500;600&display=swap",
      },
    ],
    scripts: [
      { type: "application/ld+json", children: SOFTWARE_LD },
      { type: "application/ld+json", children: FAQ_LD },
      { children: PRE_BOOT_SCRIPT },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: RootErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        {/* Styles and print rules target #root, as they did before the upgrade. */}
        <div id="root">{children}</div>
        <Scripts />
      </body>
    </html>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Application error:", error, errorInfo);
    const w = window as unknown as { __ontimeErrors?: unknown[] | undefined };
    if (Array.isArray(w.__ontimeErrors)) {
      w.__ontimeErrors.push({ message: error.message, stack: error.stack, info: errorInfo.componentStack });
    }
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen gap-4 p-6 text-center">
          <h1 className="text-2xl font-bold">Something went wrong</h1>
          <p className="text-muted-foreground max-w-md">
            An unexpected error occurred. Please try refreshing the page.
          </p>
          <Button
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.reload();
            }}
          >
            Refresh Page
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <Skeleton className="h-8 w-32" />
    </div>
  );
}

function AuthenticatedSashaBubble() {
  const { user } = useAuth();
  const { isDemoMode } = useDemo();
  if (!user && !isDemoMode) return null;
  return <SashaBubble />;
}

function AppFrame() {
  return (
    <div className="flex flex-col min-h-screen">
      <ImpersonationBanner />
      <DemoBanner />
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </ErrorBoundary>
      <AuthenticatedSashaBubble />
      <PracticeProjectBadge />
      <SmsOptInPrompt />
    </div>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  // ported from main.tsx: keep the phone app's saved session in step with the auth client
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void restoreNativeSession();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      // Let the client write localStorage first, then copy it to native storage.
      setTimeout(() => void mirrorNativeSession(event === "SIGNED_OUT"), 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RoleThemeBridge />
        <DemoProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <NativeDeepLinkHandler />
            <SashaGuideProvider>
              <AppFrame />
            </SashaGuideProvider>
          </TooltipProvider>
        </DemoProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function RootErrorComponent({ error, reset }: ErrorComponentProps) {
  const router = useRouter();

  useEffect(() => {
    console.error(error);
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center text-foreground">
      <h1 className="text-2xl font-bold">This page didn't load</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Something went wrong on our end. You can try again or head back home.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          onClick={() => {
            router.invalidate();
            reset();
          }}
        >
          Try again
        </button>
        <Link to="/" className="rounded-md border border-border px-4 py-2 text-sm font-semibold">
          Go home
        </Link>
      </div>
    </div>
  );
}
