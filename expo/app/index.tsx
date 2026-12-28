import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";

/** The app's opening screen: Ontime's navy panel and wordmark, as on the website's sign-in page. */
export default function OpeningScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-brand">
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[
          readable,
          { flexGrow: 1, paddingTop: insets.top + 48, paddingBottom: insets.bottom + 32 },
        ]}
      >
        <View className="flex-1 px-margin">
          <Image
            source={require("../assets/logo-mark.png")}
            style={{ width: 72, height: 72 }}
            contentFit="contain"
            accessible={false}
          />
          <Text
            accessibilityRole="header"
            className="mt-group font-heading-heavy text-[56px] uppercase leading-[66px] text-brand-foreground"
          >
            Ontime<Text className="font-heading-heavy text-[56px] uppercase leading-[66px] text-accent">.Build</Text>
          </Text>
          <Text className="mt-stack text-brand-foreground/80">
            Projects, orders and field reports for the whole job, from the General Contractor to the Crew.
          </Text>
        </View>
        <View className="px-margin pt-group">
          <View className="h-hairline bg-brand-foreground/20" />
          <Text variant="caption" className="mt-item text-brand-foreground/70">
            Signing in with your Ontime account opens here next.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
