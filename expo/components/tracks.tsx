import { SymbolView } from "expo-symbols";
import { Pressable, ScrollView, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import type { TrackMark } from "@/lib/two-tracks";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };
const BAR: Record<TrackMark, string> = {
  done: "bg-brand dark:bg-foreground",
  current: "bg-brand dark:bg-foreground",
  settled: "bg-emerald-600 dark:bg-emerald-400",
  yours: "bg-accent",
  idle: "bg-secondary",
};

/** One track on a list card: its name, short bars, and where it stands in words; amber words only when it waits on the company. */
export function TrackRow({ name, marks, text, tone = "plain" }: { name: string; marks: TrackMark[]; text: string; tone?: "plain" | "yours" | "settled" }) {
  return (
    <View className="mt-[9px] flex-row items-center gap-stack" accessible accessibilityLabel={`${name}: ${text}`}>
      <Text className="w-[44px] font-body-semibold text-[10.5px] uppercase leading-[14px] tracking-wider text-muted-foreground">{name}</Text>
      <View className="w-[100px] flex-row gap-[3px]">
        {marks.map((mark, index) => (
          <View key={index} className={cn("h-[6px] flex-1 rounded-full", BAR[mark])} />
        ))}
      </View>
      <Text
        numberOfLines={1}
        className={cn(
          "flex-1 font-body-semibold text-[13px] leading-[18px]",
          tone === "yours" ? "text-amber-900 dark:text-amber-300" : tone === "settled" ? "text-emerald-800 dark:text-emerald-300" : "text-muted-foreground",
        )}
      >
        {text}
      </Text>
    </View>
  );
}

/** A track drawn out on the order screen: a dot and a name per step, joined by a line. */
export function StepRail({ names, marks, label }: { names: readonly string[]; marks: TrackMark[]; label: string }) {
  const colors = useThemeColors();
  const inset = `${100 / (names.length * 2)}%` as const;
  return (
    <View className="mt-[14px]" accessible accessibilityLabel={label}>
      <View className="absolute top-[10px] h-[3px] rounded-full bg-border" style={{ left: inset, right: inset }} />
      <View className="flex-row">
        {names.map((name, index) => {
          const mark = marks[index] ?? "idle";
          return (
            <View key={name} className="flex-1 items-center">
              <View
                className={cn(
                  "h-[23px] w-[23px] items-center justify-center rounded-full border-2",
                  mark === "done" && "border-brand bg-brand dark:border-foreground dark:bg-foreground",
                  mark === "settled" && "border-emerald-600 bg-emerald-600 dark:border-emerald-400 dark:bg-emerald-400",
                  mark === "yours" && "border-accent bg-accent",
                  mark === "current" && "border-brand bg-card dark:border-foreground",
                  mark === "idle" && "border-border bg-card",
                )}
              >
                {mark === "done" || mark === "settled" ? (
                  <SymbolView {...symbolProps("checkmark")} size={12} tintColor={colors.background} style={{ width: 12, height: 12 }} />
                ) : mark === "current" ? (
                  <View className="h-[9px] w-[9px] rounded-full bg-brand dark:bg-foreground" />
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                className={cn(
                  "mt-[5px] text-[11px] leading-[15px]",
                  mark === "idle" ? "font-body-medium text-muted-foreground" : "font-body-semibold",
                  mark === "yours" && "text-amber-900 dark:text-amber-300",
                  mark === "settled" && "text-emerald-800 dark:text-emerald-300",
                  (mark === "done" || mark === "current") && "text-foreground",
                )}
              >
                {name}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** The stages as a row of chips: each with its count, the chosen one filled, a dot where something waits on the company. */
export function StageChips({ stages, chosen, onChoose, noun }: { stages: { key: string; title: string; yours: boolean; data: unknown[] }[]; chosen: string; onChoose: (key: string) => void; noun: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityRole="tablist" contentContainerClassName="gap-stack px-margin pb-inline pt-item">
      {stages.map((stage) => {
        const selected = stage.key === chosen;
        return (
          <Pressable
            key={stage.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${stage.title}, ${stage.data.length} ${stage.data.length === 1 ? noun : `${noun}s`}${stage.yours ? ", waiting on you" : ""}`}
            onPress={() => onChoose(stage.key)}
            className={cn(
              "min-h-[44px] flex-row items-center gap-[6px] rounded-full border px-inset",
              selected ? "border-brand bg-brand active:opacity-90 dark:border-accent dark:bg-accent" : "border-border bg-card active:bg-secondary",
            )}
          >
            {stage.yours && !selected ? <View className="h-[7px] w-[7px] rounded-full bg-accent" /> : null}
            <Text className={cn("font-body-semibold text-[14px] leading-[19px]", selected ? "text-brand-foreground dark:text-accent-foreground" : "text-muted-foreground")}>{stage.title}</Text>
            <Text className={cn("font-mono text-[14px] leading-[19px]", selected ? "text-accent dark:text-accent-foreground" : "text-muted-foreground")} style={mono}>
              {stage.data.length}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
