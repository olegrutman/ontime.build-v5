import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { ActionBar, Group, StepIntro } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getOrder, requestOrderOutsideApproval } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { keepOrder, recallOrder } from "@/lib/order-pricing";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/** Asking someone outside Ontime to sign an order off: their address, then the website's own request. */
export function OrderApprovalScreen({ id, type }: { id: string; type: "owner" | "architect" }) {
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  // The order screen already has it; a cold open of this screen loads it.
  const fetcher = useCallback(async () => recallOrder(id) ?? (await getOrder({ id })), [id]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load this order. Check your connection.", "This order isn't available to your account.");
  const order = load.state === "ready" ? load.data : null;
  const row = order?.outside?.rows.find((entry) => entry.type === type) ?? null;

  const [typed, setTyped] = useState<string | null>(null);
  const email = typed ?? row?.email ?? "";
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const send = async () => {
    if (!order || !row || saving) return;
    if (!looksLikeEmail(email)) return setProblem("Enter the email address the signing link goes to.");
    setSaving(true);
    setProblem(null);
    try {
      const result = await requestOrderOutsideApproval({ id: order.id, type, email: email.trim() });
      keepOrder(result.order);
      success();
      toast.show(
        result.delivered
          ? { message: `Approval request sent to ${email.trim()}`, symbol: "paperplane.fill" }
          : { message: "Signing link created, but the email wasn't delivered. Share the link from the order.", symbol: "exclamationmark.triangle" },
      );
      router.back();
    } catch (error) {
      setProblem(decisionFailure(error, "The request wasn't sent. Check your connection and try again."));
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "Order",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
        }}
      />
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}
      >
        {load.state === "loading" ? <ListSkeleton label="Loading" /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        {order && !row ? <Text>Outside approval isn't available for this order from your account.</Text> : null}
        {order && row ? (
          <View>
            <StepIntro eyebrow={order.number ?? order.kind} title={row.sendTitle} detail={row.sendNote} />
            <Group title="Email address">
              <Input
                className="bg-card"
                value={email}
                onChangeText={(text) => {
                  setTyped(text);
                  setProblem(null);
                }}
                placeholder={type === "owner" ? "name@company.com" : "architect@company.com"}
                accessibilityLabel="Email address"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                editable={!saving}
              />
              <Text variant="caption">The address is remembered for this project's next orders.</Text>
            </Group>
          </View>
        ) : null}
      </ScrollView>
      {order && row ? (
        <ActionBar problem={problem} saving={saving}>
          <Button variant="ghost" className="min-w-[96px]" onPress={() => router.back()}>
            Cancel
          </Button>
          <Button variant="accent" className="flex-1" onPress={() => void send()}>
            Send request
          </Button>
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
