import { Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed, RowSeparator, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getProjectTeam, resendProjectInvitation } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** The project's Team card: every company invited or joined, who provides materials, and Resend for an unanswered invitation. */
export function ProjectTeamScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const fetcher = useCallback(() => getProjectTeam({ id: projectId }), [projectId]);
  const { load, refreshing, refresh, setData } = useLoad(fetcher, "Couldn't load the team. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [resending, setResending] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const resend = async (memberId: string, name: string) => {
    if (resending) return;
    setResending(memberId);
    setProblem(null);
    try {
      const saved = await resendProjectInvitation({ id: projectId, memberId });
      setData(() => saved);
      toast.show({ message: `Invitation resent to ${name}`, symbol: "checkmark" });
    } catch (error) {
      setProblem(decisionFailure(error, "The invitation wasn't resent. Check your connection and try again."));
    } finally {
      setResending(null);
    }
  };

  return (
    <>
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
      <ScrollView
        className="flex-1 bg-background"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}
      >
        <View className="px-margin pb-item">
          <ScreenTitle {...(data ? { eyebrow: data.project.name } : {})}>Team</ScreenTitle>
          {data ? <Text variant="caption">{data.subtitle}</Text> : null}
          {load.state === "loading" ? <ListSkeleton label="Loading the team" /> : null}
          {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          {data && data.members.length === 0 ? <Text className="mt-group text-muted-foreground">Companies invited to this project will show here.</Text> : null}
          {problem ? (
            <Text accessibilityRole="alert" className="mt-item text-[15px] leading-[20px] text-destructive">
              {problem}
            </Text>
          ) : null}
        </View>
        {data?.members.map((member, index) => (
          <View key={member.id}>
            {index > 0 ? <RowSeparator /> : null}
            <View
              accessible
              accessibilityLabel={[member.name, member.role, member.invited ? "Invited, not answered yet" : null, member.carriesMaterials ? "Provides materials" : null].filter(Boolean).join(", ")}
              className="min-h-[64px] flex-row items-center gap-item px-margin py-item"
            >
              <View className="flex-1 gap-inline">
                <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                  {member.role}
                </Text>
                <Text className={member.invited ? "font-body-semibold text-muted-foreground" : "font-body-semibold"}>{member.name}</Text>
              </View>
              {member.carriesMaterials ? <Pill>Materials</Pill> : null}
              {member.invited ? <Pill tone="amber">Invited</Pill> : null}
            </View>
            {member.canResend ? (
              <View className="px-margin pb-item">
                {resending === member.id ? (
                  <View accessibilityLabel="Resending" className="min-h-[44px] items-center justify-center">
                    <ActivityIndicator color={colors.mutedForeground} />
                  </View>
                ) : (
                  <Button variant="tinted" accessibilityLabel={`Resend invitation to ${member.name}`} onPress={() => void resend(member.id, member.name)}>
                    Resend invitation
                  </Button>
                )}
              </View>
            ) : null}
          </View>
        ))}
        {data ? (
          <View className="gap-inline px-margin pt-group">
            {data.materials ? <Text className="text-muted-foreground">{data.materials}</Text> : null}
            {data.supplier ? <Text className="text-muted-foreground">{`Supplier: ${data.supplier}`}</Text> : null}
            <Text variant="caption" className="pt-item">
              Adding a company to the project is on the website for now.
            </Text>
            <Button variant="ghost" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(data.url)}>
              Open on the website
            </Button>
          </View>
        ) : null}
      </ScrollView>
    </>
  );
}
