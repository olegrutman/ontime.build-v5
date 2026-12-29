import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#f6f7f9",
    foreground: "#101f33",
    card: "#ffffff",
    cardForeground: "#101f33",
    primary: "#102038",
    primaryForeground: "#ffffff",
    secondary: "#eaecf1",
    secondaryForeground: "#101f33",
    muted: "#eaecf1",
    mutedForeground: "#4a5a70",
    destructive: "#c92a3a",
    destructiveForeground: "#ffffff",
    border: "#dce1ea",
    input: "#eaecf1",
    brand: "#102038",
    brandForeground: "#f2f4f8",
    accent: "#f5a824",
    accentForeground: "#102038",
    // Status inks for icons and dots: done, waiting, problem.
    good: "#0f8a5f",
    warn: "#9a5b00",
    bad: "#c92a3a",
  },
  dark: {
    background: "#102038",
    foreground: "#f2f4f8",
    card: "#1a283c",
    cardForeground: "#f2f4f8",
    primary: "#f6b23c",
    primaryForeground: "#102038",
    secondary: "#24344c",
    secondaryForeground: "#f2f4f8",
    muted: "#24344c",
    mutedForeground: "#a9b4c4",
    destructive: "#ff6b6b",
    destructiveForeground: "#102038",
    border: "#33435b",
    input: "#24344c",
    brand: "#102038",
    brandForeground: "#f2f4f8",
    accent: "#f6b23c",
    accentForeground: "#102038",
    good: "#5fd6a4",
    warn: "#f6c66b",
    bad: "#ff8088",
  },
} as const;

// The typefaces loaded in app/_layout.tsx; each weight is its own family on a phone (classes: font-heading, font-body…).
export const fonts = {
  heading: "BarlowCondensed_700Bold",
  headingHeavy: "BarlowCondensed_800ExtraBold",
  body: "DMSans_400Regular",
  bodyMedium: "DMSans_500Medium",
  bodySemibold: "DMSans_600SemiBold",
  mono: "IBMPlexMono_500Medium",
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
