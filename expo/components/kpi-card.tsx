import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Pill } from "@/components/pill";
import { Text } from "@/components/ui/Text";
import type { OverviewCard } from "@/lib/project-overview";
import { healthTone } from "@/lib/projects-view";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

/** One of the Overview's money cards: the number at a glance; a tap opens how it was worked out and the lines behind it. */
export function KpiCard({ card }: { card: OverviewCard }) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  return (
    <View className="mx-margin rounded-card bg-card">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${card.label}, ${card.headline}`}
        accessibilityHint={open ? "Hides the breakdown" : "Shows the breakdown"}
        onPress={() => setOpen((value) => !value)}
        className="min-h-[64px] flex-row items-center gap-item rounded-card p-inset active:bg-secondary"
      >
        <View className="flex-1 gap-inline">
          <Text variant="caption" className="font-body-semibold tracking-wide">
            {card.label}
          </Text>
          <Text className="font-mono text-[22px] leading-[28px]" style={mono}>
            {card.headline}
          </Text>
          <View className="flex-row flex-wrap gap-inline pt-inline">
            {card.pills.map((pill) => (
              <Pill key={pill.text} tone={healthTone(pill.tone)}>
                {pill.text}
              </Pill>
            ))}
          </View>
        </View>
        <SymbolView {...symbolProps(open ? "chevron.up" : "chevron.down")} size={16} tintColor={colors.mutedForeground} style={{ width: 16, height: 16 }} />
      </Pressable>
      {open ? (
        <View className="px-inset pb-inset">
          <View className="rounded-control bg-secondary p-item">
            <Text className="font-mono text-[13px] leading-[18px]" style={mono}>
              {card.formula}
            </Text>
            <Text variant="caption" className="mt-inline uppercase">
              {card.basis}
            </Text>
          </View>
          {card.rows.map((row, index) => (
            <View
              key={`${row.label}:${index}`}
              className={cn("flex-row items-baseline gap-item border-b-hairline border-border py-stack", row.excluded && "opacity-60")}
            >
              <View className="flex-1">
                <Text className={cn("text-[15px] leading-[20px]", row.emphasis ? "font-body-semibold" : "text-muted-foreground")}>{row.label}</Text>
                {row.note ? <Text variant="caption">{row.note}</Text> : null}
              </View>
              <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
                {row.value}
              </Text>
            </View>
          ))}
          {card.footnote ? (
            <Text variant="caption" className="mt-stack">
              {card.footnote}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
