import { useSafeAreaInsets } from "react-native-safe-area-context";

import { space } from "./theme";

/** Top and bottom padding for a tab screen's scroll content: the status bar above; the bottom bar sits below the list and owns its own edge. */
export function useTabScreenPadding(): { paddingTop: number; paddingBottom: number } {
  const insets = useSafeAreaInsets();
  return { paddingTop: insets.top + space.inset, paddingBottom: space.group };
}
