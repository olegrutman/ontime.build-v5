import { Tabs } from "expo-router/js-tabs";

import { TabLayoutBar } from "@/components/app-tab-bar";
import { tabs } from "@/lib/tabs";

/** One bottom bar on iPhone, Android and Quick view: the drawn bar with the amber create button in the middle. */
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabLayoutBar {...props} />}>
      {tabs.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
      {/* Account has no slot in the bar; Today's initials open it. */}
      <Tabs.Screen name="account" options={{ title: "Account" }} />
    </Tabs>
  );
}
