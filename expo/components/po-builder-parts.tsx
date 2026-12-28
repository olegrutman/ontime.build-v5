import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { Choice } from "@/components/choice";
import { Field } from "@/components/order-pricing";
import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { type Quantity, quantityMath, typedCount } from "@/lib/po-builder";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

/**
 * A count with − and + on either side of a field that takes typing, since orders run to hundreds. With `each`, the
 * field shows single units while − and + move whole packages, and a typed number rounds up to whole packages.
 */
export function Counter({
  label,
  value,
  onChange,
  whole = true,
  each = 1,
  max = 1_000_000,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  whole?: boolean;
  /** Single units in one step of the count. */
  each?: number;
  max?: number;
}) {
  const colors = useThemeColors();
  const shown = String(value * each);
  const [text, setText] = useState(shown);
  // The field follows the count unless the person is in the middle of typing something else.
  useEffect(() => {
    const typed = typedCount(text, whole);
    if (typed == null || Math.ceil(typed / each) !== value) setText(shown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  const step = (by: number) => {
    const next = Math.min(max, Math.max(1, (whole ? Math.round(value) : value) + by));
    if (next === value) return;
    tick();
    setText(String(next * each));
    onChange(next);
  };
  const type = (next: string) => {
    setText(next);
    const typed = typedCount(next, whole);
    if (typed != null) onChange(Math.min(max, each > 1 ? Math.ceil(typed / each) : typed));
  };
  const button = (by: number, name: "minus" | "plus", say: string) => {
    const off = by < 0 ? value <= 1 : value >= max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={say}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => step(by)}
        className={cn("min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-control bg-secondary active:bg-muted", off && "opacity-40")}
      >
        <SymbolView {...symbolProps(name)} size={20} tintColor={colors.foreground} style={{ width: 20, height: 20 }} />
      </Pressable>
    );
  };
  return (
    <View className="gap-inline">
      <Text variant="caption" className="font-body-semibold">
        {label}
      </Text>
      <View className="flex-row items-center gap-stack">
        {button(-1, "minus", `Decrease ${label}`)}
        <TextInput
          accessibilityLabel={label}
          value={text}
          onChangeText={type}
          onBlur={() => setText(shown)}
          keyboardType={whole ? "number-pad" : "decimal-pad"}
          selectTextOnFocus
          className="min-h-[48px] min-w-0 flex-1 rounded-control bg-input px-4 py-2 text-center font-mono text-[22px] text-foreground"
          style={[mono, { minWidth: 0 }]}
        />
        {button(1, "plus", `Increase ${label}`)}
      </View>
    </View>
  );
}

export interface Packed {
  packageName: string | null;
  packageSize: number | null;
  engineered: boolean;
  unit: string;
}

/** How many of one product: pieces and length for engineered lumber, whole packages or single units, or plain units. */
export function QuantityFields({
  product,
  quantity,
  onChange,
  whole = true,
  canSwitch = true,
}: {
  product: Packed;
  quantity: Quantity;
  onChange: (quantity: Quantity) => void;
  whole?: boolean;
  /** The line can move between whole packages and single units. */
  canSwitch?: boolean;
}) {
  const math = quantityMath(product, quantity);
  const unit = product.unit === "EA" ? "pieces" : product.unit;
  return (
    <View className="gap-item">
      {product.engineered ? (
        <>
          <Counter label="Pieces" value={quantity.count} onChange={(count) => onChange({ ...quantity, count })} />
          <Counter label="Length (ft)" value={quantity.lengthFt} max={60} onChange={(lengthFt) => onChange({ ...quantity, lengthFt })} />
        </>
      ) : (
        <>
          {product.packageSize && canSwitch ? (
            <View className="gap-inline">
              <Text variant="caption" className="font-body-semibold">
                Packaging
              </Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="Packaging" className="flex-row gap-stack">
                <Choice
                  label={`${product.packageName ?? "Package"} (${product.packageSize})`}
                  selected={quantity.byPackage}
                  onPress={() => onChange({ ...quantity, byPackage: true, count: 1 })}
                />
                <Choice label="Individual" selected={!quantity.byPackage} onPress={() => onChange({ ...quantity, byPackage: false, count: 1 })} />
              </View>
            </View>
          ) : null}
          <Counter
            label={`Quantity (${unit})`}
            value={quantity.count}
            whole={whole}
            each={quantity.byPackage && product.packageSize ? product.packageSize : 1}
            onChange={(count) => onChange({ ...quantity, count })}
          />
        </>
      )}
      {math ? (
        <Text className="text-center font-mono text-[15px] leading-[20px] text-muted-foreground" style={mono}>
          {math}
        </Text>
      ) : null}
      <Field label="Notes (optional)" placeholder="Add a note for this item" value={quantity.note} onChangeText={(note) => onChange({ ...quantity, note })} maxLength={500} />
    </View>
  );
}

/** A row that opens the next thing: a category, a type, one answer to a question. */
export function OpenRow({ title, detail, count, onPress }: { title: string; detail?: string | null; count?: number | null; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, detail, count != null ? `${count} products` : null].filter(Boolean).join(", ")}
      onPress={onPress}
      className="mx-margin min-h-[56px] flex-row items-center gap-item rounded-card bg-card px-inset py-item active:bg-secondary"
    >
      <View className="flex-1 gap-inline">
        <Text className="font-body-semibold">{title}</Text>
        {detail ? <Text variant="caption">{detail}</Text> : null}
      </View>
      {count != null ? (
        <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
          {count.toLocaleString("en-US")}
        </Text>
      ) : null}
      <SymbolView {...symbolProps("chevron.right")} size={14} tintColor={colors.mutedForeground} style={{ width: 14, height: 14 }} />
    </Pressable>
  );
}
