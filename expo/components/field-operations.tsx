import { useRouter } from "expo-router";
import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import type { GetHomeOutput } from "@/lib/api.gen";
import { cn } from "@/lib/utils";

export type FieldRow = NonNullable<GetHomeOutput["fieldOperations"]>["rows"][number];

const mono = { fontVariant: ["tabular-nums" as const] };

const ACTION_LABEL: Record<string, string> = {
  review: "Review",
  continue_draft: "Continue draft",
  view_report: "View report",
  new_report: "New Field Report",
};

// Field Operations stays on the app's own navy and amber: amber is something open, ink is received, a faint block is nothing.
const PULSE: Record<string, string> = {
  blocker: "bg-accent",
  pending: "bg-accent",
  released: "bg-foreground",
  draft: "border-hairline border-muted-foreground bg-card",
  none: "bg-muted",
};

export function FieldCount({ value, label, alert }: { value: string | number; label: string; alert?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} className="flex-row items-baseline gap-inline">
      <Text className={cn("font-mono text-[17px] leading-[22px]", alert && "text-amber-700 dark:text-accent")} style={mono}>
        {value}
      </Text>
      <Text variant="caption">{label}</Text>
    </View>
  );
}

/** One project's Field Reports: who reports, today's status, the last five days and the one next step. */
export function FieldProject({ row, showProject = true }: { row: FieldRow; showProject?: boolean }) {
  const router = useRouter();
  const label = ACTION_LABEL[row.action];
  return (
    <View className="gap-stack px-inset py-item">
      <View className="flex-row items-start gap-item">
        <View className="flex-1">
          {showProject ? <Text className="font-body-semibold">{row.projectName}</Text> : null}
          <Text variant={showProject ? "caption" : undefined} className={showProject ? undefined : "font-body-semibold"}>
            {row.company}
          </Text>
        </View>
        <View className={cn("rounded-full px-2 py-[3px]", row.tone === "attention" ? "bg-accent" : "bg-secondary")}>
          <Text
            className={cn(
              "font-body-semibold text-[11px] uppercase leading-[14px] tracking-wide",
              row.tone === "attention" ? "text-accent-foreground" : row.tone === "done" ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {row.status}
          </Text>
        </View>
      </View>
      <View accessible accessibilityLabel={`${row.projectName} five-day pulse`} className="flex-row gap-inline">
        {row.pulse.map((day) => (
          <View key={day.date} className={cn("h-[8px] flex-1 rounded-full", PULSE[day.status] ?? "bg-muted")} />
        ))}
      </View>
      {label ? (
        <Button
          variant={row.action === "review" || row.action === "continue_draft" ? "default" : "tinted"}
          accessibilityLabel={`${label}, ${row.projectName}`}
          onPress={() => {
            // A named report opens on its own page; starting one, or a report this version wasn't told about, opens the project's list.
            if (row.reportId) router.push({ pathname: "/field-report/[id]", params: { id: row.reportId } });
            else router.push({ pathname: "/field-reports/[projectId]", params: { projectId: row.projectId } });
          }}
        >
          {label}
        </Button>
      ) : null}
    </View>
  );
}
