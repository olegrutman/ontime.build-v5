import { Pressable, ScrollView, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { formatMoney } from "@/lib/order-review";
import type { StepState } from "@/lib/pipeline";
import { cn } from "@/lib/utils";

/** The row of stages across the top of a list: each shows its total and count, the chosen one filled navy. */
export function StageStrip({
  stages,
  chosen,
  onChoose,
  noun,
}: {
  stages: { key: string; title: string; total: number; yours: boolean; data: unknown[] }[];
  chosen: string;
  onChoose: (key: string) => void;
  /** "order" or "invoice", for the count under each total. */
  noun: string;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityRole="tablist" contentContainerClassName="gap-stack px-margin pt-item">
      {stages.map((stage) => {
        const selected = stage.key === chosen;
        const count = `${stage.data.length} ${noun}${stage.data.length === 1 ? "" : "s"}`;
        return (
          <Pressable
            key={stage.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${stage.title}, ${formatMoney(stage.total)}, ${count}${stage.yours ? ", waiting on you" : ""}`}
            onPress={() => onChoose(stage.key)}
            className={cn(
              "min-h-[76px] min-w-[124px] justify-center rounded-[14px] border px-[12px] py-[9px]",
              selected ? "border-brand bg-brand active:opacity-90 dark:border-accent dark:bg-accent" : "border-border bg-card active:bg-secondary",
            )}
          >
            <View className="flex-row items-center gap-[6px]">
              <Text
                numberOfLines={1}
                className={cn("font-body-semibold text-[11px] uppercase leading-[14px] tracking-wider", selected ? "text-accent dark:text-accent-foreground" : "text-muted-foreground")}
              >
                {stage.title}
              </Text>
              {stage.yours && !selected ? <View className="h-[7px] w-[7px] rounded-full bg-accent" /> : null}
            </View>
            <Text
              numberOfLines={1}
              className={cn("mt-[3px] font-mono text-[15px] leading-[20px]", selected ? "text-brand-foreground dark:text-accent-foreground" : "text-foreground")}
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {formatMoney(stage.total)}
            </Text>
            <Text className={cn("text-[12px] leading-[16px]", selected ? "text-brand-foreground/70 dark:text-accent-foreground/80" : "text-muted-foreground")}>{count}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A card's progress bar: one segment a step, navy when done, amber where it waits. */
export function StepBars({ steps, label }: { steps: StepState[]; label: string }) {
  return (
    <View className="flex-row gap-[5px]" accessible accessibilityLabel={label}>
      {steps.map((step, index) => (
        <View key={index} className={cn("h-[5px] flex-1 rounded-full", step === "done" ? "bg-brand dark:bg-foreground" : step === "waiting" ? "bg-accent" : "bg-secondary")} />
      ))}
    </View>
  );
}
