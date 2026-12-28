import { Stack, useRouter } from "expo-router";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { ActionBar } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getOrder } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { keepOrder, type Order, recallOrder } from "@/lib/order-pricing";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** The order a form screen changes, loaded the way the order screen loads it. */
export function useOrderForm(id: string) {
  const fetcher = useCallback(() => getOrder({ id }), [id]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load this order. Check your connection.", "This order isn't available to your account.");
  // Until the fresh copy arrives, the form works from the order the person just had on screen.
  return { load, refresh, order: load.state === "ready" ? load.data : recallOrder(id) };
}

/**
 * The frame every order form shares: the order's own back button, the fields, then Save resting above the home
 * indicator with what is wrong said just above it. Removing asks once more before it happens.
 */
export function OrderForm({
  form,
  children,
  saveLabel,
  savedMessage,
  removeLabel,
  removedMessage,
  blocked,
  typed,
  onSave,
  onRemove,
}: {
  form: ReturnType<typeof useOrderForm>;
  children: ReactNode;
  saveLabel: string;
  savedMessage: string;
  removeLabel?: string | null;
  removedMessage?: string;
  /** What the person has typed so far; what was wrong is no longer said once it changes. */
  typed: string;
  /** Why this form can't be used right now; shown in place of the fields. */
  blocked?: string | null;
  /** Returns what is still missing, or saves and returns the order as it now stands. */
  onSave: () => Promise<Order | string>;
  onRemove?: () => Promise<Order>;
}) {
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { load, refresh, order } = form;
  useEffect(() => setProblem(null), [typed]);

  const finish = (saved: Order, message: string, symbol: "checkmark" | "trash") => {
    keepOrder(saved);
    if (symbol === "checkmark") success();
    toast.show({ message, symbol });
    router.back();
  };
  const save = async () => {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const result = await onSave();
      if (typeof result === "string") setProblem(result);
      else finish(result, savedMessage, "checkmark");
    } catch (error) {
      setProblem(decisionFailure(error, "It didn't save. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (saving || !onRemove) return;
    setSaving(true);
    setProblem(null);
    try {
      finish(await onRemove(), removedMessage ?? "Removed", "trash");
    } catch (error) {
      setProblem(decisionFailure(error, "It wasn't removed. Check your connection and try again."));
    } finally {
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
        {load.state === "loading" && !order ? <ListSkeleton label="Loading this order" /> : null}
        {load.state === "failed" && !order ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        {order && blocked ? <Text className="pt-group">{blocked}</Text> : null}
        {order && !blocked ? (
          <View>{children}</View>
        ) : null}
      </ScrollView>
      {order && !blocked ? (
        <ActionBar problem={problem} saving={saving}>
          {removing ? (
            <>
              <Button variant="ghost" className="min-w-[96px]" onPress={() => setRemoving(false)}>
                Cancel
              </Button>
              <Button variant="default" className="flex-1" onPress={() => void remove()}>
                {`Confirm: ${(removeLabel ?? "Remove").toLowerCase()}`}
              </Button>
            </>
          ) : (
            <>
              {removeLabel && onRemove ? (
                <Button variant="ghost" onPress={() => setRemoving(true)}>
                  {removeLabel}
                </Button>
              ) : null}
              <Button variant="accent" className="flex-1" onPress={() => void save()}>
                {saveLabel}
              </Button>
            </>
          )}
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
