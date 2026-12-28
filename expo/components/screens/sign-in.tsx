import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type TextInputInstance,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { signIn } from "@/lib/supabase-auth";
import { useThemeColors } from "@/lib/theme";

/** What to tell the person when sign-in fails, in their words; never the raw error. */
export function signInFailureMessage(error: unknown): string {
  const text = error instanceof Error ? error.message.toLowerCase() : "";
  if (text.includes("invalid login credentials")) {
    return "That email and password don't match an Ontime account.";
  }
  if (text.includes("email not confirmed")) {
    return "This email hasn't been confirmed yet. Open the link in your Ontime welcome email first.";
  }
  return "Couldn't sign in. Check your connection and try again.";
}

/** Sign-in with an existing Ontime account, on the navy panel the website's sign-in page uses. */
export function SignInScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const passwordRef = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    const address = email.trim();
    if (!address || !password) {
      setProblem("Enter your email and password.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await signIn(address, password);
      success();
    } catch (error) {
      setProblem(signInFailureMessage(error));
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.brand }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <StatusBar style="light" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          { flexGrow: 1, paddingTop: insets.top + 48, paddingBottom: insets.bottom + 32 },
        ]}
      >
        <View className="flex-1 px-margin">
          <Image
            source={require("../../assets/logo-mark.png")}
            style={{ width: 56, height: 56 }}
            contentFit="contain"
            accessible={false}
          />
          <Text
            accessibilityRole="header"
            className="mt-item font-heading-heavy text-[44px] uppercase leading-[52px] text-brand-foreground"
          >
            Ontime<Text className="font-heading-heavy text-[44px] uppercase leading-[52px] text-accent">.Build</Text>
          </Text>
          <Text className="mt-inline text-brand-foreground/80">Sign in with your Ontime account.</Text>

          <View className="mt-group gap-item">
            <View className="gap-stack">
              <Text variant="caption" className="font-body-medium text-brand-foreground/80">
                Email
              </Text>
              <Input
                accessibilityLabel="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="username"
                keyboardType="email-address"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                editable={!busy}
              />
            </View>
            <View className="gap-stack">
              <Text variant="caption" className="font-body-medium text-brand-foreground/80">
                Password
              </Text>
              <Input
                ref={passwordRef}
                accessibilityLabel="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={submit}
                editable={!busy}
              />
            </View>
            {problem ? (
              <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-accent">
                {problem}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ busy, disabled: busy }}
              disabled={busy}
              onPress={submit}
              className="mt-stack min-h-[52px] flex-row items-center justify-center gap-stack rounded-control bg-accent px-4 active:bg-accent/90"
            >
              {busy ? <ActivityIndicator color={colors.accentForeground} /> : null}
              <Text className="font-body-semibold text-accent-foreground">{busy ? "Signing in…" : "Sign in"}</Text>
            </Pressable>
          </View>
        </View>
        <View className="px-margin pt-group">
          <Text variant="caption" className="text-brand-foreground/70">
            New to Ontime? Create your account on the Ontime website, then sign in here.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
