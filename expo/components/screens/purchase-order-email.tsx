import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { ActionBar } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { emailPurchaseOrder, getPurchaseOrder } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { recipientsProblem } from "@/lib/purchase-order-extras";
import { recallPurchaseOrder } from "@/lib/purchase-orders";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** The website's Email PO: who gets the purchase order's PDF and spreadsheet links, and an optional note. */
export function PurchaseOrderEmailScreen({ id }: { id: string }) {
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const fetcher = useCallback(() => getPurchaseOrder({ id }), [id]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load this purchase order. Check your connection.", "This purchase order isn't available to your account.");
  const order = load.state === "ready" ? load.data : recallPurchaseOrder(id);
  const [recipients, setRecipients] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The supplier's own address is there to start with; what the person types replaces it.
  const typed = recipients ?? order?.extras?.emailTo ?? "";
  useEffect(() => setProblem(null), [recipients, message]);

  const send = async () => {
    if (sending) return;
    const wrong = recipientsProblem(typed);
    if (wrong) return setProblem(wrong);
    setSending(true);
    setProblem(null);
    try {
      const note = message.trim();
      const result = await emailPurchaseOrder({ id, recipients: typed, ...(note ? { message: note } : {}) });
      success();
      toast.show({ message: result.message, symbol: "checkmark" });
      router.back();
    } catch (error) {
      setProblem(decisionFailure(error, "It wasn't sent. Check your connection and try again."));
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Email PO",
          headerBackTitle: "Back",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
        }}
      />
      <ScrollView className="flex-1 bg-background" keyboardShouldPersistTaps="handled" contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}>
        <View className="gap-item px-margin">
          {!order && load.state === "loading" ? <ListSkeleton label="Loading this purchase order" /> : null}
          {!order && load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          {order ? (
            <>
              <View className="gap-inline">
                <Text accessibilityRole="header" className="font-heading text-[28px] leading-[34px]">
                  {`Email ${order.number}`}
                </Text>
                <Text className="text-muted-foreground">
                  Sends a PDF and a spreadsheet (CSV) of this purchase order as secure download links that stay valid for 14 days.
                </Text>
              </View>
              <View className="gap-inline pt-item">
                <Text variant="caption" className="font-body-medium">
                  Recipients
                </Text>
                <Input
                  className="bg-card"
                  accessibilityLabel="Recipients"
                  placeholder="name@company.com, second@company.com"
                  value={typed}
                  onChangeText={setRecipients}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!sending}
                />
                <Text variant="caption">Separate up to 5 addresses with commas.</Text>
              </View>
              <View className="gap-inline">
                <Text variant="caption" className="font-body-medium">
                  Message (optional)
                </Text>
                <Input
                  className="min-h-[96px] bg-card"
                  accessibilityLabel="Message (optional)"
                  placeholder="Add a short note for the recipient"
                  value={message}
                  onChangeText={setMessage}
                  multiline
                  maxLength={1000}
                  textAlignVertical="top"
                  editable={!sending}
                />
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>
      {order ? (
        <ActionBar problem={problem} saving={sending}>
          <Button variant="ghost" className="min-w-[96px]" onPress={() => router.back()}>
            Cancel
          </Button>
          <Button variant="accent" className="flex-1" onPress={() => void send()}>
            Send
          </Button>
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
