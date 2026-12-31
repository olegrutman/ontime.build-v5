import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import type { Tone } from "@/lib/projects-view";
import { cn } from "@/lib/utils";

// The website's On Track / Watch / At Risk colors, each with a dark partner; plain status marks stay quiet.
const GROUND: Record<Tone, string> = {
  green: "bg-emerald-100 dark:bg-emerald-950",
  amber: "bg-amber-100 dark:bg-amber-950",
  red: "bg-red-100 dark:bg-red-950",
  neutral: "bg-secondary",
};
const INK: Record<Tone, string> = {
  green: "text-emerald-800 dark:text-emerald-300",
  amber: "text-amber-900 dark:text-amber-300",
  red: "text-red-800 dark:text-red-300",
  neutral: "text-muted-foreground",
};
export const BAR: Record<Tone, string> = {
  green: "bg-emerald-600 dark:bg-emerald-400",
  amber: "bg-amber-500 dark:bg-amber-400",
  red: "bg-red-600 dark:bg-red-400",
  neutral: "bg-muted-foreground",
};

/** A small uppercase status mark, as on the website's cards. */
export function Pill({ children, tone = "neutral", className, oneLine = false }: { children: string; tone?: Tone; className?: string; oneLine?: boolean }) {
  return (
    <View className={cn("rounded-full px-2 py-[3px]", GROUND[tone], className)}>
      <Text {...(oneLine ? { numberOfLines: 1 } : {})} className={cn("font-body-semibold text-[11px] uppercase leading-[14px] tracking-wide", INK[tone])}>
        {children}
      </Text>
    </View>
  );
}
