import { useRouter } from "expo-router";
import type { AndroidSymbol, SFSymbol } from "expo-symbols";
import { SymbolView } from "expo-symbols";
import { Pressable, ScrollView, TextInput, View } from "react-native";

import { Pill } from "@/components/pill";
import { Text } from "@/components/ui/Text";
import type { Tone } from "@/lib/projects-view";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

/** The top of a drawn list: a back row naming the project, then the list's name in the condensed heading. */
export function ListTop({ projectId, projectName, title }: { projectId: string; projectName: string | null; title: string }) {
  const colors = useThemeColors();
  const router = useRouter();
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={8}
        onPress={() => (router.canGoBack() ? router.back() : router.replace({ pathname: "/project/[id]", params: { id: projectId } }))}
        className="min-h-[44px] flex-row items-center gap-inline active:opacity-60"
      >
        <SymbolView {...symbolProps("chevron.left")} size={22} tintColor={colors.mutedForeground} style={{ width: 22, height: 22 }} />
        <Text numberOfLines={1} className="flex-1 font-body-semibold text-[15px] leading-[20px] text-muted-foreground">
          {projectName ?? "Back"}
        </Text>
      </Pressable>
      <Text accessibilityRole="header" className="mt-inline font-heading text-[32px] uppercase leading-[34px]">
        {title}
      </Text>
    </View>
  );
}

/** The drawn search box: a quiet rounded field with the magnifier inside. */
export function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (text: string) => void; placeholder: string; label: string }) {
  const colors = useThemeColors();
  return (
    <View className="mx-margin mt-item min-h-[46px] flex-row items-center gap-stack rounded-[14px] bg-secondary px-[14px]">
      <SymbolView {...symbolProps("magnifyingglass")} size={19} tintColor={colors.mutedForeground} style={{ width: 19, height: 19 }} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel={label}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
        className="min-h-[44px] flex-1 font-body text-[15.5px] text-foreground"
      />
    </View>
  );
}

/** The drawn filter chips: the chosen one navy, each with its count. */
export function FilterChips({ tabs, chosen, onPick, label }: { tabs: readonly { key: string; label: string; count: number }[]; chosen: string | null; onPick: (key: string) => void; label: string }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityRole="tablist"
      accessibilityLabel={label}
      contentContainerClassName="gap-stack px-margin pt-item"
    >
      {tabs.map((tab) => {
        const selected = tab.key === chosen;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${tab.label}, ${tab.count}`}
            onPress={() => onPick(tab.key)}
            className={cn("min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-[14px]", selected ? "bg-brand active:opacity-90 dark:bg-accent" : "bg-card active:bg-secondary")}
          >
            <Text className={cn("font-body-semibold text-[14px] leading-[18px]", selected ? "text-brand-foreground dark:text-accent-foreground" : "text-foreground")}>
              {`${tab.label} ${tab.count}`}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** "WAITING ON YOU · 2" above a group; the waiting group is amber. */
export function GroupTitle({ title, count, waiting }: { title: string; count: number; waiting: boolean }) {
  return (
    <Text
      accessibilityRole="header"
      className={cn("px-margin pb-[10px] pt-margin font-body-semibold text-[12px] uppercase leading-[16px] tracking-wider", waiting ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground")}
    >
      {`${title} · ${count}`}
    </Text>
  );
}

/** One drawn row: its picture, the title over a quiet line, then a figure over where it stands. Rows of a group share one card. */
export function DrawnRow({
  icon,
  title,
  detail,
  value,
  mark,
  tone,
  first,
  last,
  dimmed = false,
  label,
  hint,
  onPress,
}: {
  icon: { sf: SFSymbol; android: AndroidSymbol };
  title: string;
  detail: string | null;
  value: string | null;
  mark: string;
  tone: Tone;
  first: boolean;
  last: boolean;
  dimmed?: boolean;
  label: string;
  hint: string;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      className={cn("mx-margin bg-card active:bg-secondary", first && "rounded-t-card", last && "rounded-b-card", dimmed && "opacity-60")}
    >
      <View className="min-h-[64px] flex-row items-center gap-item px-inset py-[13px]">
        <View className="h-[40px] w-[40px] items-center justify-center rounded-[13px] bg-secondary">
          <SymbolView {...symbolProps(icon.sf, { android: icon.android })} size={19} tintColor={colors.foreground} style={{ width: 19, height: 19 }} />
        </View>
        <View className="flex-1">
          <Text className="font-body-semibold text-[15.5px] leading-[20px]" numberOfLines={2}>
            {title}
          </Text>
          {detail ? (
            <Text className="mt-[1px] font-mono text-[12px] leading-[16px] text-muted-foreground" style={mono} numberOfLines={2}>
              {detail}
            </Text>
          ) : null}
        </View>
        <View className="max-w-[46%] items-end gap-inline">
          {value ? (
            <Text className="font-mono text-[15px] leading-[20px]" style={mono} numberOfLines={1}>
              {value}
            </Text>
          ) : null}
          <Pill tone={tone}>{mark}</Pill>
        </View>
      </View>
      {last ? null : <View className="ml-[68px] h-hairline bg-border" />}
    </Pressable>
  );
}
