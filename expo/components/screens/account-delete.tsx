import { useState } from "react";
import { Pressable, View } from "react-native";

import { Field, SettingsPage } from "@/components/account-parts";
import { ActionBar, Group } from "@/components/order-create-parts";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { deleteConfirmed } from "@/lib/account";
import { deleteMyAccount, getAccount } from "@/lib/api.gen";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

/** The website's Delete Account confirmation: what goes, what stays, and DELETE typed before anything happens. */
export function AccountDeleteScreen() {
  const toast = useToast();
  const { load, refresh } = useLoad(getAccount, "Couldn't load your account. Check your connection.");
  const account = load.state === "ready" ? load.data : null;
  const [text, setText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = deleteConfirmed(text);

  const remove = async () => {
    if (!ready || deleting) return;
    setDeleting(true);
    setProblem(null);
    try {
      const result = await deleteMyAccount();
      if (!result.deleted) {
        setProblem(result.message ?? "We could not delete your account right now. Please try again or contact support@ontime.build.");
        return setDeleting(false);
      }
      toast.show({ message: "Your account was deleted", symbol: "checkmark" });
      // The account is gone: forget it on this phone, which returns the app to sign-in.
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    } catch {
      setProblem("We could not delete your account right now. Please try again or contact support@ontime.build.");
      setDeleting(false);
    }
  };

  return (
    <SettingsPage
      title="Delete account"
      detail="This happens immediately and cannot be undone. There is no grace period and no way to restore your account afterwards."
      load={load}
      onRetry={() => void refresh("first")}
      bar={
        <ActionBar problem={problem} saving={deleting}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete my account"
            accessibilityState={{ disabled: !ready }}
            disabled={!ready}
            onPress={() => void remove()}
            className={cn("min-h-[44px] flex-1 items-center justify-center rounded-control bg-destructive px-4 py-3 active:opacity-90", !ready && "opacity-40")}
          >
            <Text className="font-body-semibold text-destructive-foreground">Delete my account</Text>
          </Pressable>
        </ActionBar>
      }
    >
      {account ? (
        <View>
          <Group title="What gets deleted">
            {account.deletion.removed.map((line) => (
              <View key={line} className="flex-row gap-stack">
                <Text className="text-muted-foreground">•</Text>
                <Text className="flex-1 text-[15px] leading-[20px]">{line}</Text>
              </View>
            ))}
          </Group>
          <Group title="What stays">
            <Text variant="caption" className="text-[15px] leading-[20px]">
              {account.deletion.kept}
            </Text>
          </Group>
          <Group title="Confirm">
            <Field label="Type DELETE to confirm" value={text} onChangeText={(value) => (setProblem(null), setText(value))} placeholder="DELETE" autoCapitalize="characters" autoCorrect={false} autoComplete="off" editable={!deleting} />
          </Group>
        </View>
      ) : null}
    </SettingsPage>
  );
}
