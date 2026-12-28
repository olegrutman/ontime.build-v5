import { usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { View } from "react-native";

import { SignInScreen } from "@/components/screens/sign-in";
import { useSession } from "@/lib/supabase-auth";

/** Every screen sits behind sign-in: without a session saved on this phone the app shows the sign-in screen. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { session, loading } = useSession();
  const pathname = usePathname();

  // A sign-in provider returns here before the session exists.
  if (pathname === "/oauth-callback") return <>{children}</>;
  // The saved session takes a moment to read: hold Ontime's navy panel, never a blank ground.
  if (loading) {
    return (
      <View className="flex-1 bg-brand">
        <StatusBar style="light" />
      </View>
    );
  }
  return session ? <>{children}</> : <SignInScreen />;
}
