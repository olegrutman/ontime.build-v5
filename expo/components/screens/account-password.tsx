import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { Field, SettingsPage } from "@/components/account-parts";
import { Toggle } from "@/components/native/Toggle";
import { ActionBar, Group } from "@/components/order-create-parts";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { passwordProblem } from "@/lib/account";
import { getAccount } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { useLoad } from "@/lib/use-load";

/** The website's Security card: the current password is checked before the new one is saved. */
export function AccountPasswordScreen() {
  const toast = useToast();
  const router = useRouter();
  const { load, refresh } = useLoad(getAccount, "Couldn't load your account. Check your connection.");
  const email = load.state === "ready" ? load.data.profile.email : "";
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const typed = (set: (text: string) => void) => (text: string) => {
    setProblem(null);
    set(text);
  };

  const change = async () => {
    if (saving) return;
    const wrong = passwordProblem(current, next, confirm);
    if (wrong) return setProblem(wrong);
    setSaving(true);
    setProblem(null);
    const checked = await supabase.auth.signInWithPassword({ email, password: current });
    if (checked.error) {
      setProblem(checked.error.status === 400 ? "Current password is incorrect." : "Your password wasn't changed. Check your connection and try again.");
      return setSaving(false);
    }
    const saved = await supabase.auth.updateUser({ password: next, current_password: current });
    if (saved.error) {
      // The account service refuses passwords that are too easy to guess or known from data breaches.
      setProblem(saved.error.status === 422 ? "That password is too easy to guess or has appeared in a data breach. Choose a different one." : "Your password wasn't changed. Check your connection and try again.");
      return setSaving(false);
    }
    success();
    toast.show({ message: "Password updated", symbol: "checkmark" });
    router.back();
  };

  return (
    <SettingsPage
      title="Password"
      detail="Change your password"
      load={load}
      onRetry={() => void refresh("first")}
      bar={
        <ActionBar problem={problem} saving={saving}>
          <Button variant="accent" className="flex-1" onPress={() => void change()}>
            Change password
          </Button>
        </ActionBar>
      }
    >
      <View>
        <Group title="Current password">
          <Field label="Current password" value={current} onChangeText={typed(setCurrent)} secureTextEntry={!visible} textContentType="password" autoComplete="current-password" autoCapitalize="none" autoCorrect={false} />
        </Group>
        <Group title="New password" note="At least 8 characters.">
          <Field label="New password" value={next} onChangeText={typed(setNext)} secureTextEntry={!visible} textContentType="newPassword" autoComplete="new-password" autoCapitalize="none" autoCorrect={false} />
          <Field label="Confirm new password" value={confirm} onChangeText={typed(setConfirm)} secureTextEntry={!visible} textContentType="newPassword" autoComplete="new-password" autoCapitalize="none" autoCorrect={false} />
          <Toggle label="Show passwords" value={visible} onChange={setVisible} />
        </Group>
      </View>
    </SettingsPage>
  );
}
