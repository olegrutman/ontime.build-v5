import { StatusBar } from "expo-status-bar";
import { View } from "react-native";

import { SignInScreen } from "@/components/screens/sign-in";
import { TodayScreen } from "@/components/screens/today";
import { useSession } from "@/lib/supabase-auth";

/** Opens on what is waiting on the person when a session is saved on this phone, otherwise on sign-in. */
export default function HomeScreen() {
  const { session, loading } = useSession();

  // The saved session takes a moment to read: hold Ontime's navy panel, never a blank ground.
  if (loading) {
    return (
      <View className="flex-1 bg-brand">
        <StatusBar style="light" />
      </View>
    );
  }
  return session ? <TodayScreen /> : <SignInScreen />;
}
