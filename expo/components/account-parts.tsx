import { Stack } from "expo-router";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";
import type { Load } from "@/lib/use-load";

/** A settings page: the back row, the condensed title, one quiet line, then the form; the action bar rests below the scroll. */
export function SettingsPage({ title, detail, back = "Account", load, onRetry, bar, children }: { title: string; detail?: string; back?: string; load: Load<unknown>; onRetry: () => void; bar?: ReactNode; children: ReactNode }) {
  const colors = useThemeColors();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: true, title: "", headerBackTitle: back, headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.primary }} />
      <ScrollView className="flex-1 bg-background" keyboardShouldPersistTaps="handled" contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}>
        <Text accessibilityRole="header" className="font-heading text-[32px] uppercase leading-[34px]">
          {title}
        </Text>
        {detail ? (
          <Text variant="caption" className="mt-inline text-[15px] leading-[20px]">
            {detail}
          </Text>
        ) : null}
        {load.state === "loading" ? <ListSkeleton label={`Loading ${title.toLowerCase()}`} /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? onRetry : undefined} /> : null}
        {load.state === "ready" ? children : null}
      </ScrollView>
      {load.state === "ready" ? bar : null}
    </KeyboardAvoidingView>
  );
}

/** A labelled text field; a locked one shows its value and why it can't change. */
export function Field({ label, note, locked = false, ...props }: { label: string; note?: string | undefined; locked?: boolean } & React.ComponentProps<typeof Input>) {
  return (
    <View className="gap-inline">
      <Text variant="caption" className="font-body-semibold">
        {label}
      </Text>
      <Input accessibilityLabel={label} editable={!locked} className={locked ? "bg-muted text-muted-foreground" : "bg-card"} {...props} />
      {note ? <Text variant="caption">{note}</Text> : null}
    </View>
  );
}
