import { NativeTabs } from "expo-router/native-tabs";

import { tabs } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";

/** iPhone and Android: the system's own tab bar. Quick view uses the sibling web layout. */
export default function TabsLayout() {
  const colors = useThemeColors();
  return (
    <NativeTabs tintColor={colors.primary} indicatorColor={colors.secondary} labelVisibilityMode="labeled">
      {tabs.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>{tab.title}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
