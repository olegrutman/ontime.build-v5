import { SymbolView } from "expo-symbols";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Choice } from "@/components/choice";
import { Text } from "@/components/ui/Text";
import { useToastClearance } from "@/components/ui/Toast";
import { readable } from "@/lib/layout";
import type { Builder, Provider } from "@/lib/order-create";
import { providerName } from "@/lib/order-create";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** One answer among several, or one tick among many: the whole card is the target and the chosen one is the strongest. */
export function OptionCard({
  title,
  detail,
  tag,
  selected,
  onPress,
  many = false,
  disabled = false,
}: {
  title: string;
  detail?: string | null;
  tag?: string | null;
  selected: boolean;
  onPress: () => void;
  /** Ticks (several can be on) rather than one answer. */
  many?: boolean;
  disabled?: boolean;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole={many ? "checkbox" : "radio"}
      accessibilityState={many ? { checked: selected, disabled } : { selected, checked: selected, disabled }}
      aria-checked={selected}
      accessibilityLabel={[title, tag, detail].filter(Boolean).join(", ")}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        "min-h-[56px] flex-row items-center gap-item rounded-card px-inset py-item",
        selected ? "bg-primary/15 active:bg-primary/20 dark:active:bg-primary/[0.18]" : "bg-card active:bg-secondary",
      )}
    >
      <View className="flex-1 gap-inline">
        <Text className="font-body-semibold">{title}</Text>
        {detail ? <Text variant="caption">{detail}</Text> : null}
        {tag ? (
          <Text variant="caption" className="font-body-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
            {tag}
          </Text>
        ) : null}
      </View>
      <SymbolView
        {...(selected
          ? symbolProps("checkmark.circle.fill")
          : symbolProps(many ? "square" : "circle", { android: many ? "check_box_outline_blank" : "radio_button_unchecked" }))}
        size={22}
        tintColor={selected ? colors.primary : colors.mutedForeground}
        style={{ width: 22, height: 22 }}
      />
    </Pressable>
  );
}

/** Where the person is in the flow, the question, and one line on what it decides. */
export function StepIntro({ eyebrow, title, detail }: { eyebrow?: string; title: string; detail?: string }) {
  return (
    <View className="gap-inline">
      {eyebrow ? (
        <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
          {eyebrow}
        </Text>
      ) : null}
      <Text accessibilityRole="header" className="font-heading-heavy text-[34px] uppercase leading-[40px]">
        {title}
      </Text>
      {detail ? <Text className="text-muted-foreground">{detail}</Text> : null}
    </View>
  );
}

/** A titled run of choices. */
export function Group({ title, note, children }: { title: string; note?: string | null; children: ReactNode }) {
  return (
    <View className="gap-stack pt-group">
      <View>
        <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
          {title}
        </Text>
        {note ? <Text variant="caption">{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** How far along the flow is: one segment per step. */
export function StepBar({ step, total }: { step: number; total: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={`Step ${step} of ${total}`} className="flex-row gap-inline">
      {Array.from({ length: total }, (_, index) => (
        <View key={index} className={cn("h-[4px] flex-1 rounded-full", index < step ? "bg-accent" : "bg-muted")} />
      ))}
    </View>
  );
}

/** Who provides materials or equipment, by company name. */
export function ProviderChoice({ builder, label, value, onChange }: { builder: Builder; label: string; value: Provider; onChange: (value: Provider) => void }) {
  return (
    <View className="gap-stack">
      <Text variant="caption" className="font-body-semibold">
        {label}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row gap-stack">
        <Choice label={providerName(builder, "subcontractor")} selected={value === "subcontractor"} onPress={() => onChange("subcontractor")} />
        <Choice label={providerName(builder, "general_contractor")} selected={value === "general_contractor"} onPress={() => onChange("general_contractor")} />
      </View>
    </View>
  );
}

/** The bar the flow's actions rest in, above the home indicator, with what is wrong said just above them. */
export function ActionBar({ problem, saving, children }: { problem?: string | null; saving?: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  // A toast rests above the bar, never over its buttons.
  const [height, setHeight] = useState(0);
  useToastClearance(Math.max(0, height - insets.bottom));
  return (
    <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      <View style={readable} className="gap-item px-margin pt-item">
        {problem ? (
          <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        {saving ? (
          <View accessibilityLabel="Saving" className="min-h-[44px] items-center justify-center">
            <ActivityIndicator color={colors.mutedForeground} />
          </View>
        ) : (
          <View className="flex-row items-center gap-stack">{children}</View>
        )}
      </View>
    </View>
  );
}
