import { Pressable } from "react-native";

import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/utils";

/** One of two answers to a yes-or-no question; the chosen one is the stronger of the pair. */
export function Choice({
  label,
  selected,
  onPress,
  disabled = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected, disabled }}
      aria-checked={selected}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        "min-h-[44px] flex-1 items-center justify-center rounded-control px-3 py-2",
        selected ? "bg-primary active:bg-primary/90" : "bg-secondary active:bg-muted",
      )}
    >
      <Text className={cn("text-center font-body-semibold text-[15px] leading-[20px]", selected ? "text-primary-foreground" : "text-foreground")}>
        {label}
      </Text>
    </Pressable>
  );
}
