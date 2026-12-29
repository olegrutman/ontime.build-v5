import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { type OrderTrail as Trail, trailSteps, trailTone } from "@/lib/orders-view";
import { cn } from "@/lib/utils";

const INK = {
  green: "text-emerald-700 dark:text-emerald-300",
  amber: "text-amber-800 dark:text-amber-300",
  red: "text-destructive",
  neutral: "text-muted-foreground",
} as const;

/** The website's four-step approval trail (Drafted, Submitted, Priced, Approved) with its caption. */
const STEP_NAMES = ["Drafted", "Submitted", "Priced", "Approved"];

/** The same four steps as drawn on the order screen: a bar and its name each, the step being waited on in bold amber. */
export function OrderSteps({ trail, className }: { trail: Trail; className?: string }) {
  return (
    <View className={cn("flex-row items-start gap-[6px]", className)} accessible accessibilityLabel={trail.label}>
      {trailSteps(trail).map((step, index) => (
        <View key={index} className="flex-1">
          <View className={cn("h-[5px] rounded-full", step === "done" ? "bg-emerald-600 dark:bg-emerald-400" : step === "waiting" ? "bg-accent" : "bg-secondary")} />
          <Text
            numberOfLines={1}
            className={cn(
              "mt-[6px] text-[11.5px] leading-[16px]",
              step === "waiting" ? "font-body-semibold text-foreground" : step === "done" ? "font-body-medium text-foreground" : "font-body-medium text-muted-foreground",
            )}
          >
            {STEP_NAMES[index]}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function OrderTrail({ trail, className }: { trail: Trail; className?: string }) {
  return (
    <View className={className} accessibilityLabel={trail.label}>
      <View className="flex-row gap-inline">
        {trailSteps(trail).map((step, index) => (
          <View
            key={index}
            className={cn(
              "h-[6px] flex-1 rounded-full",
              step === "done" ? "bg-emerald-600 dark:bg-emerald-400" : step === "waiting" ? "bg-amber-500 dark:bg-amber-400" : "bg-muted",
            )}
          />
        ))}
      </View>
      <Text className={cn("mt-inline font-body-semibold text-[13px] uppercase leading-[18px] tracking-wide", INK[trailTone(trail.tone)])}>
        {trail.label}
      </Text>
    </View>
  );
}
