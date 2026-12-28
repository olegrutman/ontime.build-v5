import type { ReactNode } from "react";
import { Navigate } from "@/lib/router-compat";
import { useAuth } from "@/hooks/useAuth";
import { useDemo } from "@/contexts/DemoContext";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";

function ConnectionErrorScreen() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">Unable to connect to Ontime.Build</h1>
      <p className="text-muted-foreground max-w-md text-sm">
        We couldn't reach the Ontime.Build service. This is usually a network or
        firewall restriction. Check your connection, or ask your network
        administrator to allow access to Ontime.Build and its backend service.
      </p>
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </div>
  );
}

// Route protection wrapper (moved from App.tsx).
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, connectionError } = useAuth();
  const { isDemoMode } = useDemo();
  if (isDemoMode) return <>{children}</>;
  if (connectionError && !user) return <ConnectionErrorScreen />;
  if (loading)
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Skeleton className="h-8 w-32" />
      </div>
    );
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}
