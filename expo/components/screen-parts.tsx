import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import type { GetTodayOutput } from "@/lib/api.gen";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** The big condensed heading every main screen opens with, under an optional small line. */
export function ScreenTitle({ eyebrow, children }: { eyebrow?: string; children: string }) {
  return (
    <View>
      {eyebrow ? (
        <Text variant="caption" className="font-body-medium">
          {eyebrow}
        </Text>
      ) : null}
      <Text accessibilityRole="header" className="mt-inline font-heading-heavy text-[40px] uppercase leading-[48px]">
        {children}
      </Text>
    </View>
  );
}

/** Rows in the shape of the list that is on its way. */
export function ListSkeleton({ label }: { label: string }) {
  return (
    <View accessibilityLabel={label} className="mt-group gap-item">
      <View className="h-[18px] w-1/2 rounded-control bg-muted" />
      <View className="h-[56px] rounded-control bg-muted" />
      <View className="h-[56px] rounded-control bg-muted" />
      <View className="h-[56px] rounded-control bg-muted" />
    </View>
  );
}

/** What failed, in plain words, with a way to try again when trying again can help. */
export function LoadFailed({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View className="mt-group gap-item">
      <Text>{message}</Text>
      {onRetry ? (
        <Button variant="tinted" onPress={onRetry}>
          Try again
        </Button>
      ) : null}
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return (
    <View className="px-margin pb-stack pt-group">
      <Text variant="caption" className="font-body-semibold">
        {children}
      </Text>
    </View>
  );
}

export function RowSeparator() {
  return <View className="ml-margin h-hairline bg-border" />;
}

/** A list row: a title, one quiet line under it, an optional trailing value and the mark for where a tap goes. */
export function ListRow({
  title,
  detail,
  trailing,
  opens,
  label,
  hint,
  onPress,
}: {
  title: string;
  detail?: string | null;
  trailing?: ReactNode;
  /** "website" leaves the app for the Ontime website; "screen" opens a screen in the app. */
  opens: "website" | "screen";
  label: string;
  hint?: string;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole={opens === "website" ? "link" : "button"}
      accessibilityLabel={label}
      accessibilityHint={hint ?? (opens === "website" ? "Opens on the Ontime website" : undefined)}
      onPress={onPress}
      className="min-h-[64px] flex-row items-center gap-item px-margin py-item active:bg-secondary"
    >
      <View className="flex-1">
        <Text className="font-body-semibold" numberOfLines={2}>
          {title}
        </Text>
        {detail ? (
          <Text variant="caption" numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      {trailing}
      <SymbolView
        {...(opens === "website" ? symbolProps("arrow.up.right", { android: "open_in_new" }) : symbolProps("chevron.right"))}
        size={16}
        tintColor={colors.mutedForeground}
        style={{ width: 16, height: 16 }}
      />
    </Pressable>
  );
}

/** One thing waiting on the person's company. An order, an invoice, a Field Report or an invitation opens in the app; anything newer opens the website page where they act. */
export function WaitingRow({ item, showProject = true }: { item: GetTodayOutput["items"][number]; showProject?: boolean }) {
  const router = useRouter();
  const amount = item.amount == null ? null : money.format(item.amount);
  const detail = showProject ? item.projectName : item.fromCompany;
  const inApp = item.kind === "order" || item.kind === "invoice" || item.kind === "invite" || item.kind === "field_report";
  return (
    <ListRow
      title={item.title}
      detail={detail}
      opens={inApp ? "screen" : "website"}
      label={[item.title, detail, amount].filter(Boolean).join(", ")}
      onPress={() => {
        if (item.kind === "order") router.push({ pathname: "/order/[id]", params: { id: item.id } });
        else if (item.kind === "invoice") router.push({ pathname: "/invoice/[id]", params: { id: item.id } });
        else if (item.kind === "field_report") router.push({ pathname: "/field-report/[id]", params: { id: item.id } });
        else if (item.kind === "invite") router.push({ pathname: "/invitation/[projectId]", params: { projectId: item.projectId } });
        else void WebBrowser.openBrowserAsync(item.url);
      }}
      trailing={
        amount ? (
          <Text className="font-mono text-[15px] leading-[20px]" style={{ fontVariant: ["tabular-nums"] }}>
            {amount}
          </Text>
        ) : undefined
      }
    />
  );
}
