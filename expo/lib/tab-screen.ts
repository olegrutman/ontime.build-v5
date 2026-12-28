import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";

import { space } from "./theme";

/**
 * Top and bottom padding for a tab screen's scroll content. iOS insets the scroll view for the status bar and the
 * tab bar itself; Android and Quick view need the status bar, and Quick view the floating bar, cleared by hand.
 */
export function useTabScreenPadding(): { paddingTop: number; paddingBottom: number } {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  if (Platform.OS === "ios") return { paddingTop: space.inset, paddingBottom: space.group };
  return { paddingTop: insets.top + space.inset, paddingBottom: clearance + space.group };
}
