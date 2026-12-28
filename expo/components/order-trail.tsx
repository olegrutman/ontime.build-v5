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
