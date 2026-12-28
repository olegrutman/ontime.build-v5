import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { Group, StepIntro } from "@/components/order-create-parts";
import { OrderForm, useOrderForm } from "@/components/order-form";
import { ChipRow, Field, FormTotal } from "@/components/order-pricing";
import { Text } from "@/components/ui/Text";
import { addOrderMaterial, removeOrderMaterial, updateOrderMaterial } from "@/lib/api.gen";
import { fieldText, type MaterialForm, materialRequest, materialTotal } from "@/lib/order-pricing";
import { formatMoney } from "@/lib/order-review";

/** A material on the order: what, how many, the unit cost and markup. Only the company that provides materials adds one. */
export function OrderMaterialScreen({ id, rowId }: { id: string; rowId: string | null }) {
  const form = useOrderForm(id);
  const { order } = form;
  const pricing = order?.priceEntry ?? null;
  const materials = pricing?.materials ?? null;
  const row = rowId ? (materials?.rows.find((entry) => entry.id === rowId) ?? null) : null;

  const [fields, setFields] = useState<MaterialForm | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !materials || (rowId && !row)) return;
    started.current = true;
    setFields(
      row
        ? { description: row.description, quantity: fieldText(row.quantity), unit: row.unit, unitCost: fieldText(row.unitCost), markup: row.markupPercent ? String(row.markupPercent) : "" }
        : { description: "", quantity: "", unit: materials.units[0] ?? "ea", unitCost: "", markup: "" },
    );
  }, [materials, row, rowId]);

  const asksMarkup = materials?.asksMarkup ?? false;
  const set = (patch: Partial<MaterialForm>) => setFields((current) => (current ? { ...current, ...patch } : current));
  const blocked = !order
    ? null
    : !materials
      ? "Materials can't be changed from here."
      : rowId
        ? !row
          ? "This material is no longer on the order."
          : !row.canEdit
            ? (materials.note ?? "This material can't be changed from here.")
            : null
        : !materials.canAdd
          ? (materials.note ?? "Materials can't be added to this order right now.")
          : null;

  return (
    <OrderForm
      form={form}
      blocked={blocked}
      typed={JSON.stringify(fields)}
      saveLabel={row ? "Update material" : "Add material"}
      savedMessage={row ? "Material updated" : "Material added"}
      removeLabel={row ? "Remove" : null}
      removedMessage="Material removed"
      onSave={async () => {
        if (!fields) return "This form is still loading.";
        const request = materialRequest(fields, asksMarkup);
        if ("problem" in request) return request.problem;
        return row ? updateOrderMaterial({ id, rowId: row.id, ...request.fields }) : addOrderMaterial({ id, unit: fields.unit, ...request.fields });
      }}
      {...(row ? { onRemove: () => removeOrderMaterial({ id, rowId: row.id }) } : {})}
    >
      {fields ? (
        <View>
          <StepIntro eyebrow={order?.number ?? order?.title ?? "Order"} title={row ? "Edit material" : "Add material"} />
          <Group title="What">
            <Field label="Description" placeholder="Such as 2x6x10 studs" value={fields.description} onChangeText={(description) => set({ description })} autoFocus={!row} />
          </Group>
          <Group title="How many">
            <Field label="Quantity" placeholder="0" keyboardType="decimal-pad" value={fields.quantity} onChangeText={(quantity) => set({ quantity })} />
            {row ? (
              <Text variant="caption">Unit: {fields.unit}</Text>
            ) : (
              <ChipRow label="Unit" options={materials?.units ?? []} value={fields.unit} onPick={(unit) => set({ unit })} />
            )}
          </Group>
          <Group title="Price" note="Leave the cost empty to price it later.">
            <Field label={`Unit cost ($ per ${fields.unit})`} placeholder="0.00" keyboardType="decimal-pad" value={fields.unitCost} onChangeText={(unitCost) => set({ unitCost })} />
            {asksMarkup ? <Field label="Markup (%)" placeholder="0" keyboardType="decimal-pad" value={fields.markup} onChangeText={(markup) => set({ markup })} /> : null}
          </Group>
          <FormTotal
            label="Material total"
            amount={materialTotal(fields, asksMarkup)}
            detail={pricing?.maximum ? `${formatMoney(pricing.maximum.remaining)} left of the ${formatMoney(pricing.maximum.amount)} maximum` : null}
          />
        </View>
      ) : null}
    </OrderForm>
  );
}
