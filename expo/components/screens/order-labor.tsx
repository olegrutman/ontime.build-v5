import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { Choice } from "@/components/choice";
import { Group, StepIntro } from "@/components/order-create-parts";
import { OrderForm, useOrderForm } from "@/components/order-form";
import { DayChoice, Field, FormTotal } from "@/components/order-pricing";
import { Text } from "@/components/ui/Text";
import { addOrderLabor, removeOrderLabor, updateOrderLabor } from "@/lib/api.gen";
import { localDay } from "@/lib/invoice-review";
import { type LaborForm, laborPreview, laborRequest, pickedDay, startingLaborForm, typedDay } from "@/lib/order-pricing";
import { formatMoney } from "@/lib/order-review";
import { hoursLabel } from "@/lib/orders-view";

/** The website's pricing entry form: hours at a rate or a flat amount, a markup, and the day the work was done. */
export function OrderLaborScreen({ id, itemId, entryId }: { id: string; itemId: string | null; entryId: string | null }) {
  const form = useOrderForm(id);
  const { order } = form;
  const pricing = order?.priceEntry ?? null;
  const item = order?.items.find((row) => row.id === itemId) ?? null;
  const priced = pricing?.items.find((row) => row.id === itemId) ?? null;
  const entry = entryId ? (priced?.entries.find((row) => row.id === entryId) ?? null) : null;

  const [fields, setFields] = useState<LaborForm | null>(null);
  const [onToday, setOnToday] = useState(true);
  const [dayText, setDayText] = useState("");
  const started = useRef(false);
  // Fill the form once, from the saved entry or the company's usual rate; later refreshes never overwrite typing.
  useEffect(() => {
    if (started.current || !pricing || (entryId && !entry)) return;
    started.current = true;
    setFields(startingLaborForm(pricing.labor, entry));
    if (entry?.date && entry.date !== localDay()) {
      setOnToday(false);
      setDayText(typedDay(entry.date));
    }
  }, [pricing, entry, entryId]);

  const asksMarkup = pricing?.labor.asksMarkup ?? false;
  const set = (patch: Partial<LaborForm>) => setFields((current) => (current ? { ...current, ...patch } : current));
  const preview = fields ? laborPreview(fields, asksMarkup) : { hours: 0, markup: 0, total: 0 };
  const running = pricing ? !pricing.labor.startsFlat : false;
  const blocked = !order
    ? null
    : !pricing || !item || !priced
      ? "This item can't be priced from here."
      : entryId
        ? !entry
          ? "This entry is no longer on the order."
          : !entry.canEdit
            ? "This entry is locked, so it can't be changed."
            : null
        : !priced.canAdd
          ? (priced.note ?? "This order's prices can't be changed right now.")
          : null;

  return (
    <OrderForm
      form={form}
      blocked={blocked}
      typed={JSON.stringify([fields, onToday, dayText])}
      saveLabel={entry ? "Update entry" : "Save entry"}
      savedMessage={entry ? "Entry updated" : "Entry saved"}
      removeLabel={entry ? "Remove entry" : null}
      removedMessage="Entry removed"
      onSave={async () => {
        if (!fields || !itemId) return "This form is still loading.";
        const request = laborRequest(fields, asksMarkup, pickedDay(onToday, dayText));
        if ("problem" in request) return request.problem;
        return entry ? updateOrderLabor({ id, entryId: entry.id, ...request.fields }) : addOrderLabor({ id, itemId, ...request.fields });
      }}
      {...(entry ? { onRemove: () => removeOrderLabor({ id, entryId: entry.id }) } : {})}
    >
      {fields && item ? (
        <View>
          <StepIntro
            eyebrow={item.name}
            title={entry ? "Edit entry" : running ? "Add daily entry" : "Add price"}
            detail="This is what you bill for the item. Saving it doesn't send or approve anything."
          />
          <Group title="How is it priced?">
            <View accessibilityRole="radiogroup" accessibilityLabel="How is it priced?" className="flex-row gap-stack">
              <Choice label="Hours" selected={!fields.flat} onPress={() => set({ flat: false })} />
              <Choice label="Flat rate" selected={fields.flat} onPress={() => set({ flat: true })} />
            </View>
          </Group>
          {fields.flat ? (
            <Group title="Amount">
              <Field label="Billable amount ($)" placeholder="0.00" keyboardType="decimal-pad" value={fields.amount} onChangeText={(amount) => set({ amount })} />
            </Group>
          ) : (
            <Group
              title="Time"
              note={fields.crewMath ? "3 workers × 2 days × 8 hours = 48 hours." : "The combined hours worked by everyone."}
            >
              <View accessibilityRole="radiogroup" accessibilityLabel="How are you entering time?" className="flex-row gap-stack">
                <Choice label="Total hours" selected={!fields.crewMath} onPress={() => set({ crewMath: false })} />
                <Choice label="Workers × days" selected={fields.crewMath} onPress={() => set({ crewMath: true })} />
              </View>
              {fields.crewMath ? (
                <View className="flex-row gap-stack">
                  <Field className="flex-1" label="Workers" placeholder="0" keyboardType="decimal-pad" value={fields.workers} onChangeText={(workers) => set({ workers })} />
                  <Field className="flex-1" label="Days" placeholder="0" keyboardType="decimal-pad" value={fields.days} onChangeText={(days) => set({ days })} />
                  <Field className="flex-1" label="Hours a day" placeholder="0" keyboardType="decimal-pad" value={fields.hoursPerDay} onChangeText={(hoursPerDay) => set({ hoursPerDay })} />
                </View>
              ) : (
                <Field label="Hours" placeholder="0" keyboardType="decimal-pad" value={fields.hours} onChangeText={(hours) => set({ hours })} />
              )}
              <Field label="Rate ($ an hour)" placeholder="0.00" keyboardType="decimal-pad" value={fields.rate} onChangeText={(rate) => set({ rate })} />
            </Group>
          )}
          {asksMarkup ? (
            <Group title="Markup">
              <Field label="Markup (%)" placeholder="0" keyboardType="decimal-pad" value={fields.markup} onChangeText={(markup) => set({ markup })} />
            </Group>
          ) : null}
          <View className="pt-group">
            <DayChoice
              label="Work date"
              onToday={onToday}
              text={dayText}
              onChange={(today, text) => {
                setOnToday(today);
                setDayText(text);
              }}
            />
          </View>
          <FormTotal
            label="Billable total"
            amount={preview.total}
            detail={
              [
                fields.flat ? null : hoursLabel(preview.hours),
                preview.markup > 0 ? `includes ${preview.markup}% markup` : null,
                pricing?.maximum ? `${formatMoney(pricing.maximum.remaining)} left of the ${formatMoney(pricing.maximum.amount)} maximum` : null,
              ]
                .filter(Boolean)
                .join(" · ") || null
            }
          />
          <Text variant="caption" className="pt-item">
            Billable only. Add wages and other private costs on the website.
          </Text>
        </View>
      ) : null}
    </OrderForm>
  );
}
