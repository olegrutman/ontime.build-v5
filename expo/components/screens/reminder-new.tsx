import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { DateField } from "@/components/native/DateField";
import { ActionBar, Group, OptionCard, StepIntro } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { createReminder, listReminders } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { reminderProblem } from "@/lib/reminders";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const today = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

/** The website's Add Reminder form: what to remember, the day, and an optional project. */
export function ReminderNewScreen() {
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const { load, refresh } = useLoad(listReminders, "Couldn't load this form. Check your connection.");
  const data = load.state === "ready" ? load.data : null;
  const [title, setTitle] = useState("");
  const [due, setDue] = useState<Date>(today);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async () => {
    if (saving) return;
    const wrong = reminderProblem(title);
    if (wrong) return setProblem(wrong);
    setSaving(true);
    setProblem(null);
    try {
      // The day's start on this phone, as the website saves it.
      await createReminder({ title: title.trim(), dueAt: new Date(due.getFullYear(), due.getMonth(), due.getDate()).toISOString(), projectId });
      success();
      toast.show({ message: "Reminder added", symbol: "checkmark" });
      router.back();
    } catch (error) {
      setProblem(decisionFailure(error, "The reminder wasn't saved. Check your connection and try again."));
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: true, title: "", headerBackTitle: "Reminders", headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.primary }} />
      <ScrollView className="flex-1 bg-background" keyboardShouldPersistTaps="handled" contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}>
        <StepIntro title="Add reminder" detail="Create a reminder to follow up on important tasks." />
        {load.state === "loading" ? <ListSkeleton label="Loading the form" /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        {data ? (
          <View>
            <Group title="What do you need to remember?">
              <Input
                className="bg-card"
                autoFocus
                value={title}
                onChangeText={(text) => {
                  setProblem(null);
                  setTitle(text);
                }}
                maxLength={200}
                placeholder="Follow up on PO pricing…"
                accessibilityLabel="What do you need to remember?"
              />
            </Group>
            <Group title="Due date">
              <DateField label="Due" value={due} onChange={setDue} />
            </Group>
            <Group title="Project (optional)">
              <View accessibilityRole="radiogroup" accessibilityLabel="Project" className="gap-stack">
                <OptionCard title="No project" selected={projectId === null} onPress={() => setProjectId(null)} />
                {data.projects.map((project) => (
                  <OptionCard key={project.id} title={project.name} selected={projectId === project.id} onPress={() => setProjectId(project.id)} />
                ))}
              </View>
            </Group>
          </View>
        ) : null}
      </ScrollView>
      {data ? (
        <ActionBar problem={problem} saving={saving}>
          <Button variant="accent" className="flex-1" onPress={() => void save()}>
            Add reminder
          </Button>
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
