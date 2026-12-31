import { SymbolView } from "expo-symbols";
import { Stack, useRouter } from "expo-router";
import { FlatList, Pressable, RefreshControl, View } from "react-native";

import { ActionBar } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed, RowSeparator } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { type ListRemindersOutput, listReminders, setReminderCompleted } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { isOverdue, reminderLine } from "@/lib/reminders";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

type Reminder = ListRemindersOutput["reminders"][number];

/** The website's Reminders page: the person's own follow-ups, soonest first; a tap ticks one off, with Undo. */
export function RemindersScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const { load, refreshing, refresh, setData } = useLoad(listReminders, "Couldn't load your reminders. Check your connection.");
  const data = load.state === "ready" ? load.data : null;

  const complete = async (reminder: Reminder) => {
    // Gone at once; Undo brings it back.
    setData((current) => ({ ...current, reminders: current.reminders.filter((item) => item.id !== reminder.id) }));
    try {
      const next = await setReminderCompleted({ id: reminder.id, completed: true });
      setData(() => next);
      success();
      toast.show({
        message: "Reminder done",
        action: {
          label: "Undo",
          onPress: () =>
            void setReminderCompleted({ id: reminder.id, completed: false })
              .then((restored) => setData(() => restored))
              .catch(() => toast.show({ message: "The reminder wasn't put back. Check your connection." })),
        },
      });
    } catch (error) {
      void refresh("quiet");
      toast.show({ message: decisionFailure(error, "The reminder wasn't ticked off. Check your connection and try again.") });
    }
  };

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "", headerBackTitle: "More", headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.primary }} />
      <FlatList
        className="flex-1"
        data={data?.reminders ?? []}
        keyExtractor={(reminder) => reminder.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}
        ItemSeparatorComponent={RowSeparator}
        ListHeaderComponent={
          <View className="px-margin pb-item">
            <Text accessibilityRole="header" className="font-heading text-[32px] uppercase leading-[34px]">
              Reminders
            </Text>
            {load.state === "loading" ? <ListSkeleton label="Loading your reminders" /> : null}
            {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          </View>
        }
        ListEmptyComponent={
          data ? (
            <View className="gap-item px-margin pt-item">
              <Text>No upcoming reminders.</Text>
              <Text variant="caption" className="text-[15px] leading-[20px]">
                {data.canAdd ? "Add one to follow up on a price, a delivery or a call." : "You need to be part of a company to keep reminders."}
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const late = isOverdue(item.dueAt);
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: false }}
              aria-checked={false}
              accessibilityLabel={`${item.title}, ${reminderLine(item)}`}
              accessibilityHint="Marks this reminder done"
              onPress={() => void complete(item)}
              className="min-h-[64px] flex-row items-center gap-item px-margin py-item active:bg-secondary"
            >
              <SymbolView {...symbolProps("circle", { android: "radio_button_unchecked" })} size={24} tintColor={colors.mutedForeground} style={{ width: 24, height: 24 }} />
              <View className="flex-1">
                <Text className="font-body-semibold">{item.title}</Text>
                <Text variant="caption" className={cn(late && "font-body-semibold text-destructive")}>
                  {reminderLine(item)}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
      {data?.canAdd ? (
        <ActionBar>
          <Button variant="accent" className="flex-1" onPress={() => router.push("/reminder-new")}>
            Add reminder
          </Button>
        </ActionBar>
      ) : null}
    </View>
  );
}
