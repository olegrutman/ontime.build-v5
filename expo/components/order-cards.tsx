import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useState } from "react";
import { Pressable, Share, View } from "react-native";

import { AddRow, ItemPricing, ProcurementList } from "@/components/order-pricing";
import { Pill } from "@/components/pill";
import { StepRail } from "@/components/tracks";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import type { GetOrderOutput } from "@/lib/api.gen";
import { orderCostLines } from "@/lib/drawn-list";
import { dayLabel } from "@/lib/invoice-review";
import { formatMoney } from "@/lib/order-review";
import { historyWhen, hoursLabel } from "@/lib/orders-view";
import type { Tone } from "@/lib/projects-view";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { initialsOf } from "@/lib/today-view";
import { billingCell, historyTone, PRICE_STEPS, priceMarks, shownHistory, summaryMark, WORK_STEPS, workMarks, workStep } from "@/lib/two-tracks";
import { cn } from "@/lib/utils";

type Order = GetOrderOutput;
type Saved = (order: Order) => void;

const mono = { fontVariant: ["tabular-nums" as const] };
const label = "font-body-semibold text-[10px] uppercase leading-[14px] tracking-wider text-muted-foreground";
const quiet = "text-[12.5px] leading-[17px] text-muted-foreground";
const GOOD = /^(approved|accepted|completed|paid|signed)/i;
const BAD = /^(rejected|declined|sent back)/i;
const toneOf = (words: string): Tone => (GOOD.test(words) ? "green" : BAD.test(words) ? "red" : "neutral");

/** One white card of the order screen: a condensed title, a status mark on the right, its content below. */
export function Panel({ title, mark, tone = "neutral", yours = false, first = false, children }: { title: string; mark?: string | null; tone?: Tone; yours?: boolean; first?: boolean; children?: ReactNode }) {
  return (
    <View className={cn("mx-margin rounded-card bg-card p-inset", first ? "mt-margin" : "mt-item", yours ? "border-2 border-accent" : "border border-border")}>
      <View className="flex-row items-center justify-between gap-item">
        <Text accessibilityRole="header" className="flex-1 font-heading text-[18px] uppercase leading-[22px] tracking-wide" numberOfLines={1}>
          {title}
        </Text>
        {mark ? (
          <Pill tone={tone} oneLine className="max-w-[62%]">
            {mark}
          </Pill>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Figure({ title, value }: { title: string; value: string }) {
  return (
    <View className="flex-1" accessible accessibilityLabel={`${title}, ${value === "—" ? "no figure" : value}`}>
      <Text className={label} numberOfLines={1}>
        {title}
      </Text>
      <Text className="font-mono text-[13.5px] leading-[19px]" style={mono} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

/** The price track: where the price stands, the figure itself with its cents, Labor / Materials / Equipment, then this company's cost and what is invoiced as one row. Amber only when it waits on this company. */
export function PricePanel({ order, price, yours }: { order: Order; price: { label: string; amount: number } | null; yours: boolean }) {
  const sheet = order.sheet ?? null;
  const lines = orderCostLines(order);
  const trail = order.trail ?? null;
  const approved = !!trail && trail.tone === "approved" && !trail.closed;
  const billing = billingCell(sheet?.billing);
  if (!price && !trail && lines.length === 0) return null;
  return (
    <Panel first title="The price" yours={yours} mark={trail ? (yours ? "Your turn" : trail.label) : null} tone={yours ? "amber" : approved ? "green" : trail?.tone === "rejected" ? "red" : "neutral"}>
      {trail ? <StepRail names={PRICE_STEPS} marks={priceMarks(trail, yours)} label={`Price: ${trail.label}`} /> : null}
      {price ? (
        <View className="mt-[14px]">
          <Text className="font-mono text-[34px] leading-[42px]" style={mono} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(price.amount)}
          </Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground">
            {[yours && order.review.canApprove ? "Price to approve" : price.label, order.pricing?.toLowerCase(), sheet?.maximum != null ? `maximum ${formatMoney(sheet.maximum)}` : null].filter(Boolean).join(" · ")}
          </Text>
        </View>
      ) : null}
      {lines.length > 0 ? (
        <View className="mt-item flex-row gap-item border-t-hairline border-border pt-[10px]">
          {lines.map((line) => (
            <Figure key={line.key} title={line.title} value={line.amount == null ? "—" : formatMoney(line.amount)} />
          ))}
        </View>
      ) : null}
      {sheet?.cost != null || billing ? (
        <View className="mt-[10px] flex-row gap-item border-t-hairline border-border pt-[10px]">
          {sheet?.cost != null ? <Figure title="Your cost" value={formatMoney(sheet.cost)} /> : null}
          {billing ? <Figure title={billing.label} value={billing.value} /> : null}
          {/* Empty columns keep these under Labor and Materials. */}
          {Array.from({ length: Math.max(0, 3 - (sheet?.cost != null ? 1 : 0) - (billing ? 1 : 0)) }, (_, index) => (
            <View key={index} className="flex-1" />
          ))}
        </View>
      ) : null}
    </Panel>
  );
}

/**
 * The work track with the order's items as one list: a tick box and a name per item, and a tap opens the item right there
 * with its write-up, hours, price and its own completed button. Kept apart from the price so an approved price is never read as finished work.
 */
export function WorkPanel({ order, onSaved, children }: { order: Order; onSaved: Saved; children?: ReactNode }) {
  const colors = useThemeColors();
  const router = useRouter();
  const sheet = order.sheet ?? null;
  const live = order.items.filter((item) => item.decision !== "Rejected");
  const pricedFor = (id: string) => order.priceEntry?.items.find((row) => row.id === id);
  // Opens on the one item, or on the first unfinished item this company can still work on.
  const [open, setOpen] = useState<string | null>(() => {
    if (order.items.length === 1) return order.items[0]!.id;
    return live.find((item) => !item.completedOn && (pricedFor(item.id)?.canAdd || pricedFor(item.id)?.canComplete))?.id ?? null;
  });
  if (!sheet && order.items.length === 0 && !order.addItems) return null;
  const step = sheet ? workStep(sheet.work) : 0;
  const dates = sheet
    ? [
        sheet.work.startedOn ? `Started ${dayLabel(sheet.work.startedOn)}` : null,
        sheet.work.completedOn ? `Completed ${dayLabel(sheet.work.completedOn)}` : sheet.work.finishBy ? `Expected finish ${dayLabel(sheet.work.finishBy)}` : null,
      ].filter(Boolean)
    : [];
  const mark = sheet ? (step !== 2 && live.length > 1 ? `${sheet.itemsCompleted} of ${live.length} done` : sheet.work.label) : live.length === 1 ? "1 item" : `${live.length} items`;
  const addItem = () => router.push({ pathname: "/order-builder/[projectId]", params: { projectId: order.projectId, orderId: order.id } });
  return (
    <Panel title="The work" mark={mark} tone={step === 2 ? "green" : "neutral"}>
      {sheet ? <StepRail names={WORK_STEPS} marks={workMarks(sheet.work)} label={`Work: ${sheet.work.label}`} /> : null}
      <View className="mt-item">
        {order.items.length === 0 && order.addItems ? <Text className="border-t-hairline border-border pt-item text-[14.5px] leading-[20px] text-muted-foreground">No scope items yet. Add the first one to price and send this order.</Text> : null}
        {order.items.map((item) => {
          const rejected = item.decision === "Rejected";
          const expanded = open === item.id;
          const priced = pricedFor(item.id);
          const state = item.decision ? (item.rejectionReason ? `${item.decision}: ${item.rejectionReason}` : item.decision) : (item.review ?? null);
          // Entries listed below carry their own hours and amounts, so the summary line doesn't repeat them.
          const itemised = (priced?.entries.length ?? 0) > 0;
          const facts = [item.location, !itemised && item.hours != null && item.hours > 0 ? hoursLabel(item.hours) : null].filter(Boolean).join(" · ");
          return (
            <View key={item.id} className="border-t-hairline border-border">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={`${item.name}, ${rejected ? "rejected" : item.completedOn ? `completed ${dayLabel(item.completedOn)}` : "not completed"}`}
                accessibilityHint={expanded ? "Closes the item" : "Opens the item"}
                onPress={() => setOpen(expanded ? null : item.id)}
                className="-mx-2 min-h-[48px] flex-row items-center gap-item rounded-control px-2 py-[10px] active:bg-secondary"
              >
                <View className={cn("h-[20px] w-[20px] items-center justify-center rounded-[6px] border-2", item.completedOn && !rejected ? "border-emerald-600 bg-emerald-600 dark:border-emerald-400 dark:bg-emerald-400" : "border-border", rejected && "opacity-50")}>
                  {item.completedOn && !rejected ? <SymbolView {...symbolProps("checkmark")} size={11} tintColor={colors.background} style={{ width: 11, height: 11 }} /> : null}
                </View>
                <Text className={cn("flex-1 text-[14.5px] leading-[20px]", rejected && "text-muted-foreground")} style={rejected ? { textDecorationLine: "line-through" } : undefined} numberOfLines={expanded ? undefined : 2}>
                  {item.name}
                </Text>
                <Text className={quiet}>{rejected ? "Rejected" : item.completedOn ? (dayLabel(item.completedOn) ?? "") : item.hours != null && item.hours > 0 ? `${item.hours.toLocaleString("en-US", { maximumFractionDigits: 2 })} hrs` : ""}</Text>
                <SymbolView {...symbolProps(expanded ? "chevron.down" : "chevron.right")} size={12} tintColor={colors.mutedForeground} style={{ width: 12, height: 12 }} />
              </Pressable>
              {expanded ? (
                <View className="mb-item rounded-[12px] bg-secondary p-item">
                  {item.description && item.description !== item.name ? <Text className="text-[13.5px] leading-[19px] text-muted-foreground">{item.description}</Text> : null}
                  {facts || (item.amount != null && !itemised) ? (
                    <View className="mt-[6px] flex-row items-baseline gap-item">
                      <Text className="flex-1 text-[13.5px] leading-[19px]">{facts || "Labor"}</Text>
                      {item.amount != null && !itemised ? (
                        <Text className="font-mono text-[14px] leading-[19px]" style={mono}>
                          {formatMoney(item.amount)}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                  {state || item.completedOn ? (
                    <View className="mt-stack flex-row flex-wrap gap-[6px]">
                      {state ? (
                        <Pill tone={toneOf(state)}>{state}</Pill>
                      ) : null}
                      {item.completedOn ? <Pill tone="green">{`Completed ${dayLabel(item.completedOn) ?? ""}`.trim()}</Pill> : null}
                    </View>
                  ) : null}
                  {priced ? <ItemPricing order={order} itemId={item.id} itemName={item.name} priced={priced} onSaved={onSaved} /> : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      {order.addItems ? <AddRow label={order.addItems.replace(/^add items?$/i, "Add item")} onPress={addItem} /> : null}
      {dates.length > 0 ? <Text className={cn("mt-stack", quiet)}>{dates.join(" · ")}</Text> : null}
      {children}
    </Panel>
  );
}

/** Materials and Equipment, each its own card with who provides it as the mark. */
export function ProcurementPanels({ order }: { order: Order }) {
  const router = useRouter();
  const sheet = order.sheet ?? null;
  if (!sheet) return null;
  const entry = order.priceEntry ?? null;
  return (
    <>
      <Panel title="Materials" mark={sheet.materialsBy ? `${sheet.materialsBy} provides` : null}>
        <ProcurementList
          empty="Nothing recorded yet."
          rows={
            entry
              ? entry.materials.rows.map((row) => ({
                  id: row.id,
                  title: row.description,
                  detail: [`${row.quantity.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${row.unit}`.trim(), row.unitCost != null ? `${formatMoney(row.unitCost)} each` : row.canEdit ? "Not priced" : null, row.markupPercent ? `${row.markupPercent}% markup` : null]
                    .filter(Boolean)
                    .join(" · "),
                  amount: row.amount,
                  canEdit: row.canEdit,
                }))
              : sheet.materials.map((row) => ({ id: row.id, title: row.description, detail: row.quantity, amount: null, canEdit: false }))
          }
          note={entry?.materials.note ?? null}
          addLabel={entry?.materials.canAdd ? "Add material" : null}
          onAdd={() => router.push({ pathname: "/order-material/[id]", params: { id: order.id } })}
          onEdit={(row) => router.push({ pathname: "/order-material/[id]", params: { id: order.id, row } })}
        />
      </Panel>
      <Panel title="Equipment" mark={sheet.equipmentBy ? `${sheet.equipmentBy} provides` : null}>
        <ProcurementList
          empty="Nothing recorded yet."
          rows={
            entry
              ? entry.equipment.rows.map((row) => ({
                  id: row.id,
                  title: row.description,
                  detail: [row.duration, row.markupPercent ? `${row.markupPercent}% markup` : null].filter(Boolean).join(" · ") || null,
                  amount: row.amount,
                  canEdit: row.canEdit || row.canRemove === true,
                }))
              : sheet.equipment.map((row) => ({ id: row.id, title: row.description, detail: row.note, amount: null, canEdit: false }))
          }
          note={entry?.equipment.note ?? null}
          addLabel={entry?.equipment.canAdd ? "Add equipment" : null}
          onAdd={() => router.push({ pathname: "/order-equipment/[id]", params: { id: order.id } })}
          onEdit={(row) => router.push({ pathname: "/order-equipment/[id]", params: { id: order.id, row } })}
        />
      </Panel>
    </>
  );
}

/** The companies on the order: a mark with their initials, their name and part, and where they stand. */
export function CompaniesPanel({ team }: { team: NonNullable<Order["sheet"]>["team"] }) {
  if (team.length === 0) return null;
  return (
    <Panel title="Companies" mark={String(team.length)}>
      <View className="mt-stack">
        {team.map((member) => (
          <View key={member.id} className="min-h-[56px] flex-row items-center gap-item border-t-hairline border-border py-[10px]" accessible accessibilityLabel={`${member.name}, ${member.role}, ${member.status}`}>
            <View className="h-[36px] w-[36px] items-center justify-center rounded-[10px] bg-brand">
              <Text className="font-heading text-[15px] leading-[18px] text-brand-foreground">{initialsOf(member.name)}</Text>
            </View>
            <View className="flex-1">
              <Text className="font-body-semibold text-[14.5px] leading-[19px]" numberOfLines={1}>
                {member.name}
              </Text>
              <Text className={quiet} numberOfLines={1}>
                {member.role}
              </Text>
            </View>
            <Pill tone={toneOf(member.status)} oneLine className="max-w-[40%]">
              {member.status}
            </Pill>
          </View>
        ))}
      </View>
    </Panel>
  );
}

/** The order's history as a short dotted line, like the invoice sheet: the latest three, and the rest on request. */
export function HistoryPanel({ history }: { history: NonNullable<Order["sheet"]>["history"] }) {
  const [all, setAll] = useState(false);
  if (history.length === 0) return null;
  const { rows, hidden } = shownHistory(history, all);
  return (
    <Panel title="History" mark={String(history.length)}>
      <View className="mt-item">
        {rows.map((entry, index) => (
          <View key={entry.id} className="flex-row gap-item">
            <View className="w-[10px] items-center">
              <View className={cn("mt-[5px] h-[10px] w-[10px] rounded-full", historyTone(entry.text) === "settled" ? "bg-emerald-600 dark:bg-emerald-400" : "bg-brand dark:bg-foreground")} />
              {index < rows.length - 1 ? <View className="w-[2px] flex-1 bg-border" /> : null}
            </View>
            <View className="flex-1 pb-item">
              <Text className="text-[14.5px] leading-[20px]">
                {`${entry.by} ${entry.text}`}
                {entry.amount != null ? ` — ${formatMoney(entry.amount)}` : ""}
              </Text>
              <Text className={quiet} numberOfLines={2}>
                {[entry.detail, historyWhen(entry.at)].filter(Boolean).join(" · ")}
              </Text>
            </View>
          </View>
        ))}
      </View>
      {hidden > 0 || all ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(!all)} className="min-h-[44px] justify-center border-t-hairline border-border pt-stack active:opacity-60">
          <Text className="font-body-semibold text-[14.5px] leading-[20px]">{all ? "Show the latest 3" : `Show all ${history.length}`}</Text>
        </Pressable>
      ) : null}
    </Panel>
  );
}

/** Sign-off by someone who isn't on Ontime: who it goes to, where it stands, and Send beside each. */
export function OutsidePanel({ order }: { order: Order }) {
  const router = useRouter();
  const toast = useToast();
  const outside = order.outside;
  if (!outside) return null;
  const mark = summaryMark(outside.summary);
  return (
    <Panel title="Outside approval" mark={mark} tone={toneOf(mark)}>
      <View className="mt-stack">
        {outside.rows.map((row) => (
          <View key={row.type} className="border-t-hairline border-border py-[10px]">
            <View className="flex-row items-center gap-item">
              <View className="flex-1">
                <Text className="font-body-semibold text-[14.5px] leading-[19px]">{row.label}</Text>
                <Text className={quiet}>{row.status === mark ? row.detail : `${row.detail} · ${row.status}`}</Text>
                {row.rejectionNote ? <Text className="text-[13.5px] leading-[19px] text-destructive">{row.rejectionNote}</Text> : null}
              </View>
              <Button
                variant="outline"
                className="min-w-[76px]"
                accessibilityLabel={`${row.sendLabel} for ${row.label.toLowerCase()}`}
                onPress={() => router.push({ pathname: "/order-approval/[id]", params: { id: order.id, type: row.type } })}
              >
                {row.sendLabel}
              </Button>
            </View>
            {row.link ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Share the signing link for ${row.label.toLowerCase()}`}
                onPress={() => {
                  const link = row.link;
                  if (link) void Share.share({ message: link }).catch(() => toast.show({ message: "The link couldn't be shared from here.", symbol: "exclamationmark.triangle" }));
                }}
                className="min-h-[44px] justify-center active:opacity-60"
              >
                <Text className="font-body-semibold text-[14.5px] leading-[20px]">Share the signing link</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
      <Text className={quiet}>For someone who isn't on Ontime. They sign from a secure link; no account needed.</Text>
    </Panel>
  );
}
