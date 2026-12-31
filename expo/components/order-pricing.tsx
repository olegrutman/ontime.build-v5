import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Pressable, type TextInputProps, View } from "react-native";

import { Choice } from "@/components/choice";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { setOrderItemCompletion, setOrderWork } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { dayLabel } from "@/lib/invoice-review";
import { decisionFailure } from "@/lib/order-failure";
import { type Entry, type Order, pickedDay, type PricedItem, type PriceEntry } from "@/lib/order-pricing";
import { formatMoney } from "@/lib/order-review";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

// The dock's main button, as drawn: taller, with rounder corners.
const big = "min-h-[54px] rounded-[14px]";
const DAY_PROBLEM = "Enter the date as month/day/year, such as 6/18/2026. It can't be after today.";

/** A labelled field: the label sits on the field it names. */
export function Field({ label, className, ...props }: TextInputProps & { label: string; className?: string }) {
  return (
    <View className={cn("gap-inline", className)}>
      <Text variant="caption" className="font-body-semibold">
        {label}
      </Text>
      <Input accessibilityLabel={label} {...props} />
    </View>
  );
}

/** Today, or another day typed as month/day/year. */
export function DayChoice({
  label,
  onToday,
  text,
  disabled = false,
  onChange,
}: {
  label: string;
  onToday: boolean;
  text: string;
  disabled?: boolean;
  onChange: (onToday: boolean, text: string) => void;
}) {
  return (
    <View className="gap-stack">
      <Text variant="caption" className="font-body-semibold">
        {label}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row gap-stack">
        <Choice label="Today" selected={onToday} disabled={disabled} onPress={() => onChange(true, text)} />
        <Choice label="Another day" selected={!onToday} disabled={disabled} onPress={() => onChange(false, text)} />
      </View>
      {onToday ? null : (
        <Input
          accessibilityLabel={`${label}, month/day/year`}
          placeholder="Month/day/year, such as 6/18/2026"
          keyboardType="numbers-and-punctuation"
          value={text}
          onChangeText={(next) => onChange(false, next)}
          editable={!disabled}
        />
      )}
    </View>
  );
}

/** A wrapping run of short answers; the chosen one is the strongest. */
export function ChipRow({ label, options, value, onPick }: { label: string; options: readonly string[]; value: string | null; onPick: (option: string) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row flex-wrap gap-stack">
      {options.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={option}
            accessibilityState={{ selected, checked: selected }}
            aria-checked={selected}
            onPress={() => onPick(option)}
            className={cn(
              "min-h-[44px] min-w-[56px] items-center justify-center rounded-control px-3 py-2",
              selected ? "bg-primary active:bg-primary/90" : "bg-secondary active:bg-muted",
            )}
          >
            <Text className={cn("font-body-semibold text-[15px] leading-[20px]", selected ? "text-primary-foreground" : "text-foreground")}>{option}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The figure a form adds up to, on its own line above the actions. */
export function FormTotal({ label, amount, detail }: { label: string; amount: number; detail?: string | null }) {
  return (
    <View className="pt-group">
      <Text variant="caption">{label}</Text>
      <Text className="mt-inline font-mono text-[34px] leading-[42px]" style={{ fontVariant: ["tabular-nums"] }} numberOfLines={1} adjustsFontSizeToFit>
        {formatMoney(amount)}
      </Text>
      {detail ? <Text variant="caption" className="mt-inline">{detail}</Text> : null}
    </View>
  );
}

function Money({ amount }: { amount: number }) {
  return (
    <Text className="font-mono text-[15px] leading-[20px]" style={{ fontVariant: ["tabular-nums"] }}>
      {formatMoney(amount)}
    </Text>
  );
}

function EntryRow({ orderId, itemId, entry }: { orderId: string; itemId: string; entry: Entry }) {
  const router = useRouter();
  const colors = useThemeColors();
  const when = dayLabel(entry.date);
  const marks = [entry.review, entry.lockNote].filter(Boolean).join(" · ");
  const body = (
    <>
      <View className="flex-1">
        <Text className="text-[15px] leading-[20px]">{entry.detail}</Text>
        <Text variant="caption">{[when, marks].filter(Boolean).join(" · ")}</Text>
      </View>
      <Money amount={entry.amount} />
    </>
  );
  if (!entry.canEdit) return <View className="min-h-[44px] flex-row items-center gap-item py-stack">{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Edit entry, ${entry.detail}, ${formatMoney(entry.amount)}${when ? `, ${when}` : ""}`}
      onPress={() => router.push({ pathname: "/order-labor/[id]", params: { id: orderId, item: itemId, entry: entry.id } })}
      className="-mx-2 min-h-[44px] flex-row items-center gap-item rounded-control px-2 py-stack active:bg-secondary"
    >
      {body}
      <SymbolView {...symbolProps("chevron.right")} size={14} tintColor={colors.mutedForeground} style={{ width: 14, height: 14 }} />
    </Pressable>
  );
}

/** One item's own prices and hours, the button that adds one, and the item's own "completed" control. */
export function ItemPricing({
  order,
  itemId,
  itemName,
  priced,
  onSaved,
}: {
  order: Order;
  itemId: string;
  itemName: string;
  priced: PricedItem;
  onSaved: (order: Order) => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const colors = useThemeColors();
  const [confirming, setConfirming] = useState(false);
  const [onToday, setOnToday] = useState(true);
  const [dayText, setDayText] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async (completed: boolean) => {
    if (saving) return;
    const on = completed ? pickedDay(onToday, dayText) : null;
    if (completed && !on) {
      setProblem(DAY_PROBLEM);
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const saved = await setOrderItemCompletion({ id: order.id, itemId, completed, ...(on ? { completedOn: on } : {}) });
      onSaved(saved);
      setConfirming(false);
      if (completed) success();
      const done = saved.sheet?.itemsCompleted;
      toast.show({
        message: completed ? `Item completed${done != null ? ` — ${done} of ${saved.items.length}` : ""}` : "Item reopened",
        symbol: completed ? "checkmark" : "arrow.uturn.backward",
      });
    } catch (error) {
      setProblem(decisionFailure(error, completed ? "The item wasn't marked completed. Check your connection and try again." : "The item wasn't reopened. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="mt-stack gap-stack">
      {priced.entries.length > 0 ? (
        <View>
          {priced.entries.map((entry) => (
            <EntryRow key={entry.id} orderId={order.id} itemId={itemId} entry={entry} />
          ))}
        </View>
      ) : null}
      {priced.note ? <Text variant="caption">{priced.note}</Text> : null}
      {priced.completeNote && !priced.canAdd ? <Text variant="caption">{priced.completeNote}</Text> : null}
      {confirming ? (
        <View className="gap-item rounded-[12px] border border-border bg-card p-inset">
          <Text className="font-body-semibold">When was this item completed?</Text>
          <Text variant="caption">Only this item is marked. The price, approval, invoices and the rest of the order stay as they are.</Text>
          <DayChoice
            label="Completed on"
            onToday={onToday}
            text={dayText}
            disabled={saving}
            onChange={(today, text) => {
              setOnToday(today);
              setDayText(text);
              setProblem(null);
            }}
          />
          {problem ? (
            <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
              {problem}
            </Text>
          ) : null}
          <View className="flex-row items-center gap-stack">
            <Button variant="ghost" className="min-w-[96px]" disabled={saving} onPress={() => setConfirming(false)}>
              Cancel
            </Button>
            {saving ? (
              <View accessibilityLabel="Saving" className="min-h-[44px] flex-1 items-center justify-center">
                <ActivityIndicator color={colors.mutedForeground} />
              </View>
            ) : (
              <Button variant="default" className="flex-1" accessibilityLabel={`Confirm ${itemName} completed`} onPress={() => void save(true)}>
                Confirm
              </Button>
            )}
          </View>
        </View>
      ) : (
        <View className="gap-stack">
          <View className="gap-stack">
            {priced.canAdd ? (
              <Button
                variant="outline"
                accessibilityLabel={`${priced.addLabel} for ${itemName}`}
                onPress={() => router.push({ pathname: "/order-labor/[id]", params: { id: order.id, item: itemId } })}
              >
                {priced.addLabel}
              </Button>
            ) : null}
            {priced.canComplete ? (
              <Button
                variant="outline"
                accessibilityLabel={`Mark ${itemName} completed`}
                onPress={() => {
                  setProblem(null);
                  setOnToday(true);
                  setConfirming(true);
                }}
              >
                Mark item completed
              </Button>
            ) : null}
            {priced.canReopen ? (
              <Button variant="ghost" disabled={saving} accessibilityLabel={`Reopen ${itemName}`} onPress={() => void save(false)}>
                {saving ? "Reopening…" : "Reopen"}
              </Button>
            ) : null}
          </View>
          {priced.completeNote && priced.canAdd ? <Text variant="caption">{priced.completeNote}</Text> : null}
          {problem ? (
            <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
              {problem}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

/** True when the whole order's work has a button to offer, not only a note. */
export const workHasButtons = (work: PriceEntry["work"]) => work.canStart || work.canComplete || work.canReopen;

/**
 * The whole order's work status: start it, complete it with every unfinished item, or set it back.
 * Docked, it is the screen's main action at the bottom in navy; otherwise it sits inside The work card as outlined buttons.
 */
export function WorkActions({ order, work, onSaved, docked = false }: { order: Order; work: PriceEntry["work"]; onSaved: (order: Order) => void; docked?: boolean }) {
  const toast = useToast();
  const colors = useThemeColors();
  const [confirming, setConfirming] = useState(false);
  const [onToday, setOnToday] = useState(true);
  const [dayText, setDayText] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!work.canStart && !work.canComplete && !work.canReopen && !work.note) return null;

  const save = async (status: "in_progress" | "completed") => {
    if (saving) return;
    const on = status === "completed" && work.asksDate ? pickedDay(onToday, dayText) : null;
    if (status === "completed" && work.asksDate && !on) {
      setProblem(DAY_PROBLEM);
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const saved = await setOrderWork({ id: order.id, status, ...(on ? { completedOn: on } : {}) });
      onSaved(saved);
      setConfirming(false);
      if (status === "completed") success();
      toast.show({
        message: status === "completed" ? (work.asksDate ? "Entire order and all items marked completed" : "Order closed out — every item is completed") : "Work marked in progress",
        symbol: status === "completed" ? "checkmark" : "arrow.uturn.backward",
      });
    } catch (error) {
      setProblem(decisionFailure(error, "The work status didn't save. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className={cn("gap-stack", docked ? "" : "border-t-hairline border-border pt-item")}>
      {confirming ? (
        <View className="gap-item">
          <Text className="font-body-semibold">{work.confirm}</Text>
          {work.asksDate ? (
            <DayChoice
              label="Completed on"
              onToday={onToday}
              text={dayText}
              disabled={saving}
              onChange={(today, text) => {
                setOnToday(today);
                setDayText(text);
                setProblem(null);
              }}
            />
          ) : null}
          {problem ? (
            <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
              {problem}
            </Text>
          ) : null}
          <View className="flex-row items-center gap-stack">
            <Button variant="ghost" className="min-w-[96px]" disabled={saving} onPress={() => setConfirming(false)}>
              Cancel
            </Button>
            {saving ? (
              <View accessibilityLabel="Saving" className="min-h-[44px] flex-1 items-center justify-center">
                <ActivityIndicator color={colors.mutedForeground} />
              </View>
            ) : (
              <Button variant="default" className="flex-1" onPress={() => void save("completed")}>
                Confirm entire order
              </Button>
            )}
          </View>
        </View>
      ) : (
        <View className="gap-stack">
          {work.canStart ? (
            <Button variant={docked && !work.canComplete ? "default" : "outline"} className={docked ? big : undefined} disabled={saving} onPress={() => void save("in_progress")}>
              Mark order in progress
            </Button>
          ) : null}
          {work.canComplete ? (
            <Button
              variant={docked ? "default" : "outline"}
              className={docked ? big : undefined}
              disabled={saving}
              onPress={() => {
                setProblem(null);
                setOnToday(true);
                setConfirming(true);
              }}
            >
              {work.completeLabel}
            </Button>
          ) : null}
          {work.canReopen ? (
            <Button variant="ghost" disabled={saving} onPress={() => void save("in_progress")}>
              Not finished yet — set back to In progress
            </Button>
          ) : null}
          {work.note ? <Text variant="caption">{work.note}</Text> : null}
          {problem ? (
            <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
              {problem}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

/** Materials or equipment on the order, inside its card: what is needed, this company's own prices, and the row that adds one. */
export function ProcurementList({
  rows,
  empty,
  note,
  addLabel,
  onAdd,
  onEdit,
}: {
  rows: { id: string; title: string; detail: string | null; amount: number | null; canEdit: boolean }[];
  empty: string;
  note: string | null;
  addLabel: string | null;
  onAdd: () => void;
  onEdit: (id: string) => void;
}) {
  const colors = useThemeColors();
  return (
    <View className="mt-stack">
      {rows.length === 0 ? <Text className="text-[14.5px] leading-[20px] text-muted-foreground">{[empty, note].filter(Boolean).join(" ")}</Text> : null}
      {rows.map((row) => {
        const body = (
          <>
            <View className="flex-1">
              <Text className="text-[14.5px] leading-[20px]">{row.title}</Text>
              {row.detail ? <Text className="text-[12.5px] leading-[17px] text-muted-foreground">{row.detail}</Text> : null}
            </View>
            {row.amount != null ? <Money amount={row.amount} /> : null}
          </>
        );
        return row.canEdit ? (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${row.title}${row.detail ? `, ${row.detail}` : ""}`}
            onPress={() => onEdit(row.id)}
            className="-mx-2 min-h-[48px] flex-row items-center gap-item rounded-control border-t-hairline border-border px-2 py-[9px] active:bg-secondary"
          >
            {body}
            <SymbolView {...symbolProps("chevron.right")} size={13} tintColor={colors.mutedForeground} style={{ width: 13, height: 13 }} />
          </Pressable>
        ) : (
          <View key={row.id} className="min-h-[48px] flex-row items-center gap-item border-t-hairline border-border py-[9px]">
            {body}
          </View>
        );
      })}
      {note && rows.length > 0 ? <Text className="pt-stack text-[12.5px] leading-[17px] text-muted-foreground">{note}</Text> : null}
      {addLabel ? <AddRow label={addLabel} onPress={onAdd} /> : null}
    </View>
  );
}

/** The quiet "+ Add …" row that closes a card. */
export function AddRow({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="mt-stack min-h-[44px] flex-row items-center gap-stack border-t-hairline border-border pt-stack active:opacity-60">
      <SymbolView {...symbolProps("plus")} size={15} tintColor={colors.foreground} style={{ width: 15, height: 15 }} />
      <Text className="flex-1 font-body-semibold text-[14.5px] leading-[20px]">{label.replace(/^\+\s*/, "")}</Text>
    </Pressable>
  );
}
