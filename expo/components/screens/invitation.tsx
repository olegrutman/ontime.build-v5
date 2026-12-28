import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoadFailed, RowSeparator, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { acceptInvitation, declineInvitation, getInvitation, type GetInvitationOutput } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { invitationStatus, invitedLine } from "@/lib/invitation";
import { dayLabel } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type Invitation = GetInvitationOutput;

/** A project invitation for the person's company: what the project is, who sent it, and Accept or Decline. */
export function InvitationScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const fetcher = useCallback(() => getInvitation({ projectId }), [projectId]);
  const { load, refreshing, refresh, setData } = useLoad(
    fetcher,
    "Couldn't load this invitation. Check your connection.",
    "This invitation isn't available to your account.",
  );
  const invitation: Invitation | null = load.state === "ready" ? load.data : null;

  const [declining, setDeclining] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const sender = invitation?.invitedBy ?? "The sender";

  const accept = async () => {
    if (!invitation || saving) return;
    setSaving(true);
    setProblem(null);
    try {
      await acceptInvitation({ projectId });
      success();
      toast.show({ message: `You joined ${invitation.projectName}`, symbol: "checkmark" });
      // The invitation is answered, so back from the project returns to where the person came from.
      router.replace({ pathname: "/project/[id]", params: { id: projectId } });
    } catch (error) {
      setProblem(decisionFailure(error, "The invitation wasn't accepted. Check your connection and try again."));
      setSaving(false);
    }
  };

  const decline = async () => {
    if (!invitation || saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const saved = await declineInvitation({ projectId });
      setData(() => saved);
      setDeclining(false);
      toast.show({ message: "Invitation declined", symbol: "xmark.circle" });
      if (router.canGoBack()) router.back();
    } catch (error) {
      setProblem(decisionFailure(error, "The invitation wasn't declined. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  const facts = invitation
    ? [
        { label: "Status", value: invitationStatus(invitation.status) },
        { label: "Invited as", value: invitation.role },
        ...(invitation.invitedBy ? [{ label: "Invited by", value: invitation.invitedBy }] : []),
        ...(invitation.company ? [{ label: "For", value: invitation.company }] : []),
        ...(invitation.invitedAt ? [{ label: "Sent", value: dayLabel(invitation.invitedAt) ?? "" }] : []),
      ]
    : [];
  const accepted = invitation?.status === "ACCEPTED";
  const hasActions = !!invitation && (invitation.canDecide || accepted);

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
      <ScrollView
        className="flex-1 bg-background"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (hasActions ? 0 : insets.bottom) + space.group }]}
      >
        <View className="px-margin">
          {load.state === "loading" ? (
            <View accessibilityLabel="Loading this invitation" className="gap-item">
              <View className="h-[18px] w-1/2 rounded-control bg-muted" />
              <View className="h-[40px] w-3/4 rounded-control bg-muted" />
              <View className="mt-group h-[56px] rounded-control bg-muted" />
              <View className="h-[56px] rounded-control bg-muted" />
            </View>
          ) : null}
          {load.state === "failed" ? (
            <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
          ) : null}
          {invitation ? (
            <View>
              <Text variant="caption" className="font-body-medium">
                Project invitation
              </Text>
              <Text accessibilityRole="header" className="mt-inline font-heading-heavy text-[34px] uppercase leading-[40px]">
                {invitation.projectName}
              </Text>
              {invitation.address ? <Text className="mt-inline text-muted-foreground">{invitation.address}</Text> : null}
              <Text className="mt-inset">{invitedLine(invitation.role, invitation.invitedBy)}</Text>
              {invitation.note ? <Text className="mt-inset">{invitation.note}</Text> : null}
            </View>
          ) : null}
        </View>

        {invitation ? (
          <View>
            <SectionTitle>About</SectionTitle>
            {facts.map((fact, index) => (
              <View key={fact.label}>
                {index > 0 ? <RowSeparator /> : null}
                <View className="min-h-[44px] flex-row items-start gap-item px-margin py-item">
                  <Text className="w-[88px] text-muted-foreground">{fact.label}</Text>
                  <Text className="flex-1 text-right font-body-semibold">{fact.value}</Text>
                </View>
              </View>
            ))}
            {invitation.status === "INVITED" ? (
              <Text variant="caption" className="px-margin pt-item">
                Accepting adds this project to your company's projects. Declining tells {sender} your company won't join.
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {invitation && hasActions ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="gap-item px-margin pt-item">
            {declining ? (
              <Text className="font-body-semibold">
                Decline the invitation to {invitation.projectName}? {sender} would have to invite your company again.
              </Text>
            ) : null}
            {problem ? (
              <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                {problem}
              </Text>
            ) : null}
            {accepted ? (
              <Button variant="accent" onPress={() => router.replace({ pathname: "/project/[id]", params: { id: projectId } })}>
                Open the project
              </Button>
            ) : saving ? (
              <View accessibilityLabel="Saving" className="min-h-[44px] items-center justify-center">
                <ActivityIndicator color={colors.mutedForeground} />
              </View>
            ) : declining ? (
              <View className="flex-row items-center gap-stack">
                <Button
                  variant="ghost"
                  className="min-w-[96px]"
                  onPress={() => {
                    setProblem(null);
                    setDeclining(false);
                  }}
                >
                  Cancel
                </Button>
                <Button variant="default" className="flex-1" onPress={() => void decline()}>
                  Decline invitation
                </Button>
              </View>
            ) : (
              <View className="flex-row gap-stack">
                <Button
                  variant="tinted"
                  className="flex-1"
                  onPress={() => {
                    setProblem(null);
                    setDeclining(true);
                  }}
                >
                  Decline
                </Button>
                <Button variant="accent" className="flex-1" onPress={() => void accept()}>
                  Accept
                </Button>
              </View>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}
