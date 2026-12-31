import { Pressable, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/utils";

/** A question asked before something that can't be undone: the way back is the quiet button, the action the strong one. */
export function AskFirst({ question, cancel = "Cancel", confirm, danger = false, busy = false, onCancel, onConfirm }: { question: string; cancel?: string; confirm: string; danger?: boolean; busy?: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <View accessibilityRole="alert" className="gap-stack rounded-card bg-card p-inset">
      <Text>{question}</Text>
      <View className="flex-row gap-stack">
        <Button variant="tinted" className="flex-1" disabled={busy} onPress={onCancel}>
          {cancel}
        </Button>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={confirm}
          disabled={busy}
          onPress={onConfirm}
          className={cn("min-h-[44px] flex-1 items-center justify-center rounded-control px-4 py-3 active:opacity-90", danger ? "bg-destructive" : "bg-primary", busy && "opacity-60")}
        >
          <Text className={cn("text-center font-body-semibold", danger ? "text-destructive-foreground" : "text-primary-foreground")}>{confirm}</Text>
        </Pressable>
      </View>
    </View>
  );
}
