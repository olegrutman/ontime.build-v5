import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { shortDay } from "@/lib/purchase-orders";
import { cn } from "@/lib/utils";

type Stage = { label: string; state: string; at: string | null };

/** The website's five-stage meter (Submitted, Priced, Ordered, Delivered, Finalized) with what the order is waiting on. */
export function PoMeter({ stages, caption, dated = false, className }: { stages: Stage[]; caption: string; dated?: boolean; className?: string }) {
  return (
    <View className={className} accessibilityLabel={caption}>
      <View className="flex-row gap-inline">
        {stages.map((stage) => (
          <View key={stage.label} className="flex-1 gap-inline">
            <View
              className={cn(
                "h-[6px] rounded-full",
                stage.state === "done" ? "bg-emerald-600 dark:bg-emerald-400" : stage.state === "waiting" ? "bg-amber-500 dark:bg-amber-400" : "bg-muted",
              )}
            />
            {dated ? (
              <View>
                <Text
                  numberOfLines={1}
                  className={cn(
                    "font-body-semibold text-[11px] uppercase leading-[14px]",
                    stage.state === "done" ? "text-emerald-700 dark:text-emerald-300" : stage.state === "waiting" ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground",
                  )}
                >
                  {stage.label}
                </Text>
                <Text numberOfLines={1} className="font-mono text-[11px] leading-[14px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                  {stage.at ? shortDay(stage.at) : stage.state === "waiting" ? "···" : " "}
                </Text>
              </View>
            ) : null}
          </View>
        ))}
      </View>
      <Text className="mt-inline font-body-semibold text-[13px] uppercase leading-[18px] tracking-wide text-muted-foreground">{caption}</Text>
    </View>
  );
}
