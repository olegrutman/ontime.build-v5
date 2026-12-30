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
import { SvgXml } from "react-native-svg";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { lovable, NativeSignInError } from "@/integrations/lovable";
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

// Google's own multicolor mark, unchanged, as its branding rules require.
const GOOGLE_MARK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>';

/** What a finished Google sign-in attempt should show: nothing when it worked or the person backed out. */
export function googleSignInProblem(error: Error | null): string | null {
  if (!error) return null;
  if (error instanceof NativeSignInError && error.code === "cancelled") return null;
  return "Couldn't sign in with Google. Try again, or use your email and password.";
}

/** Sign-in with an existing Ontime account, on the navy panel the website's sign-in page uses. */
export function SignInScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const passwordRef = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    if (busy || googleBusy) return;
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

  const withGoogle = async () => {
    if (busy || googleBusy) return;
    setGoogleBusy(true);
    setProblem(null);
    const result = await lovable.auth.signInWithOAuth("google");
    // On success the session arrives and this screen goes away on its own.
    setProblem(googleSignInProblem(result.error));
    setGoogleBusy(false);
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
              accessibilityState={{ busy, disabled: busy || googleBusy }}
              disabled={busy || googleBusy}
              onPress={submit}
              className="mt-stack min-h-[52px] flex-row items-center justify-center gap-stack rounded-control bg-accent px-4 active:bg-accent/90"
            >
              {busy ? <ActivityIndicator color={colors.accentForeground} /> : null}
              <Text className="font-body-semibold text-accent-foreground">{busy ? "Signing in…" : "Sign in"}</Text>
            </Pressable>
            <View className="flex-row items-center gap-item">
              <View className="h-px flex-1 bg-brand-foreground/20" />
              <Text variant="caption" className="text-brand-foreground/70">
                or
              </Text>
              <View className="h-px flex-1 bg-brand-foreground/20" />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ busy: googleBusy, disabled: busy || googleBusy }}
              disabled={busy || googleBusy}
              onPress={withGoogle}
              className="min-h-[52px] flex-row items-center justify-center rounded-control border border-[#747775] bg-white active:bg-[#F2F2F2]"
              style={{ paddingHorizontal: Platform.OS === "ios" ? 16 : 12, gap: Platform.OS === "ios" ? 12 : 10 }}
            >
              {googleBusy ? (
                <ActivityIndicator color={colors.brand} />
              ) : (
                <SvgXml xml={GOOGLE_MARK} width={18} height={18} accessible={false} />
              )}
              <Text className="font-body-medium text-[14px] leading-[20px] text-[#1F1F1F]">Continue with Google</Text>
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
