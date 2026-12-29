import { useRouter } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";
import { Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { symbolProps } from "@/lib/symbols";
import { tabs, TABS_BEFORE_CREATE, type AppTab } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";
import { useToastClearance } from "@/lib/toast-clearance";
import { cn } from "@/lib/utils";

// The amber square rises this far above the bar's top edge.
const LIFT = 18;
const BAR_TOP = 10;

/**
 * The app's bottom bar exactly as drawn: four tabs with the amber create button raised in the middle. The tab
 * layout passes its own switcher; a project or list screen draws the same bar and goes back to the chosen tab.
 * `projectId` makes the create button start work on that project instead of asking for one.
 */
export function AppTabBar({ active, onTab, projectId }: { active: AppTab["name"] | null; onTab?: (tab: AppTab) => void; projectId?: string }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const bottom = Math.max(insets.bottom, 10);
  useToastClearance(56 + bottom);
  const go = onTab ?? ((tab: AppTab) => router.dismissTo(tab.href));
  const shadow =
    Platform.OS === "web"
      ? ({ boxShadow: "0 8px 18px -6px rgba(245,168,36,0.8)" } as object)
      : { shadowColor: colors.accent, shadowOpacity: 0.55, shadowRadius: 9, shadowOffset: { width: 0, height: 6 }, elevation: 6 };

  const tab = (item: AppTab) => {
    const on = item.name === active;
    return (
      <Pressable
        key={item.name}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={item.title}
        onPress={() => go(item)}
        className="min-h-[52px] w-[64px] items-center gap-inline active:opacity-60"
      >
        <SymbolView
          {...symbolProps(item.sf, { android: item.md })}
          size={24}
          tintColor={on ? colors.foreground : colors.mutedForeground}
          style={{ width: 24, height: 24 }}
        />
        <Text numberOfLines={1} className={cn("font-body-semibold text-[11px] leading-[14px]", on ? "text-foreground" : "text-muted-foreground")}>
          {item.title}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      accessibilityRole="tablist"
      className="flex-row justify-around border-t-hairline border-border bg-card px-[10px]"
      style={{ paddingTop: BAR_TOP, paddingBottom: bottom }}
    >
      {tabs.slice(0, TABS_BEFORE_CREATE).map(tab)}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Create"
        accessibilityHint="Starts an order, a report, a purchase order or an invoice"
        onPress={() => router.push(projectId ? { pathname: "/create", params: { projectId } } : "/create")}
        className="h-[56px] w-[56px] items-center justify-center rounded-[20px] bg-accent active:opacity-80"
        style={[{ marginTop: -LIFT }, shadow]}
      >
        <SymbolView {...symbolProps("plus")} size={28} tintColor={colors.accentForeground} style={{ width: 28, height: 28 }} />
      </Pressable>
      {tabs.slice(TABS_BEFORE_CREATE).map(tab)}
    </View>
  );
}

/** The bar inside the tab layout: the same drawing, switching tabs in place. */
export function TabLayoutBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const current = state.routes[state.index];
  return (
    <AppTabBar
      active={current?.name ?? null}
      onTab={(tab) => {
        const route = state.routes.find((entry) => entry.name === tab.name);
        if (!route) return;
        const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
        if (route.key !== current?.key && !event.defaultPrevented) navigateToTab(route.key);
      }}
    />
  );
}
