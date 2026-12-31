import { Pressable, type PressableProps } from "react-native";

import { cn } from "@/lib/utils";

import { Text } from "./Text";

interface ButtonProps extends PressableProps {
  // Use tinted for secondary actions; outline only inside a white card, where the drawn order screen uses it.
  variant?: "default" | "accent" | "tinted" | "outline" | "ghost";
  children: string;
}

const baseStyles = "min-h-[44px] items-center justify-center rounded-control px-4 py-3";

// Tinted pressed state stops at 18% in dark mode: the label falls under 4.5:1 on a card beyond that.
const variantStyles = {
  default: "bg-primary active:bg-primary/90",
  // The amber main action, the same in light and dark.
  accent: "bg-accent active:bg-accent/90",
  tinted: "bg-primary/15 active:bg-primary/20 dark:active:bg-primary/[0.18]",
  outline: "border border-border bg-card active:bg-secondary",
  ghost: "active:bg-secondary",
};

const textVariantStyles = {
  default: "font-body-semibold text-primary-foreground",
  accent: "font-body-semibold text-accent-foreground",
  tinted: "font-body-semibold text-primary",
  outline: "font-body-semibold text-foreground",
  ghost: "text-primary",
};

export function Button({ variant = "default", children, className, ...props }: ButtonProps) {
  return (
    <Pressable accessibilityRole="button" className={cn(baseStyles, variantStyles[variant], className)} {...props}>
      <Text className={textVariantStyles[variant]}>{children}</Text>
    </Pressable>
  );
}
