import { Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StepIntro } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getOrderBuilder } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const WAYS = [
  { key: "describe", title: "Describe the work", detail: "Type, paste, or speak.", go: "Start describing", path: "/order-describe/[projectId]" },
  {
    key: "builder",
    title: "Step-by-step builder",
    detail: "Choose where the work is, the part of the building, then what happened and what needs to be done.",
    go: "Start building",
    path: "/order-builder/[projectId]",
  },
] as const;

/** The one front door for a new order, as on the website: pick how to start. */
export function OrderStartScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => getOrderBuilder({ id: projectId }), [projectId]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load this project. Check your connection.", "This project isn't available to your account.");
  const builder = load.state === "ready" ? load.data : null;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "Back",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
        }}
      />
      <ScrollView className="flex-1 bg-background" contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}>
        <View className="px-margin">
          {load.state === "loading" ? <ListSkeleton label="Loading" /> : null}
          {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          {builder ? (
            <View>
              <StepIntro eyebrow={builder.project.name} title={`New ${builder.document}`} detail={builder.canCreate ? "Pick how you want to start." : undefined} />
              {builder.canCreate ? (
                <View className="gap-item pt-group">
                  {WAYS.map((way) => (
                    <Pressable
                      key={way.key}
                      accessibilityRole="button"
                      accessibilityLabel={`${way.title}. ${way.detail}`}
                      onPress={() => router.push({ pathname: way.path, params: { projectId } })}
                      className="min-h-[88px] flex-row items-center gap-item rounded-card bg-card p-inset active:bg-secondary"
                    >
                      <View className="flex-1 gap-inline">
                        <Text className="font-heading text-[22px] leading-[28px]">{way.title}</Text>
                        <Text className="text-[15px] leading-[20px] text-muted-foreground">{way.detail}</Text>
                        <Text className="pt-inline font-body-semibold text-[15px] leading-[20px] text-primary">{way.go}</Text>
                      </View>
                      <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} style={{ width: 16, height: 16 }} />
                    </Pressable>
                  ))}
                  <Text variant="caption">Either way creates a draft. Prices, hours, materials and equipment are added on the order afterwards.</Text>
                </View>
              ) : (
                <View className="gap-item pt-group">
                  <Text>{builder.blocked ?? "Your account can't create orders on this project."}</Text>
                  <Button variant="tinted" onPress={() => router.back()}>
                    Go back
                  </Button>
                </View>
              )}
              {builder.canCreate ? (
                <View className="pt-group">
                  <Button variant="ghost" accessibilityRole="link" accessibilityHint="Opens on the Ontime website" onPress={() => void WebBrowser.openBrowserAsync(builder.url)}>
                    Start on the website instead
                  </Button>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
