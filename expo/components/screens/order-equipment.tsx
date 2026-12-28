import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { Group, StepIntro } from "@/components/order-create-parts";
import { OrderForm, useOrderForm } from "@/components/order-form";
import { ChipRow, Field, FormTotal } from "@/components/order-pricing";
import { addOrderEquipment, removeOrderEquipment, updateOrderEquipment } from "@/lib/api.gen";
import { type EquipmentForm, equipmentRequest, equipmentTotal, fieldText } from "@/lib/order-pricing";
import { formatMoney } from "@/lib/order-review";

/** Equipment on the order: what, for how long, its cost and markup. Only the company that provides equipment adds it. */
export function OrderEquipmentScreen({ id, rowId }: { id: string; rowId: string | null }) {
  const form = useOrderForm(id);
  const { order } = form;
  const pricing = order?.priceEntry ?? null;
  const equipment = pricing?.equipment ?? null;
  const row = rowId ? (equipment?.rows.find((entry) => entry.id === rowId) ?? null) : null;

  const [fields, setFields] = useState<EquipmentForm | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !equipment || (rowId && !row)) return;
    started.current = true;
    setFields(
      row
        ? { description: row.description, duration: row.duration ?? "", cost: fieldText(row.cost), markup: row.markupPercent ? String(row.markupPercent) : "" }
        : { description: "", duration: "", cost: "", markup: "" },
    );
  }, [equipment, row, rowId]);

  const asksMarkup = equipment?.asksMarkup ?? false;
  const set = (patch: Partial<EquipmentForm>) => setFields((current) => (current ? { ...current, ...patch } : current));
  const blocked = !order
    ? null
    : !equipment
      ? "Equipment can't be changed from here."
      : rowId
        ? !row
          ? "This equipment is no longer on the order."
          : !row.canEdit && !row.canRemove
            ? (equipment.note ?? "This equipment can't be changed from here.")
            : null
        : !equipment.canAdd
          ? (equipment.note ?? "Equipment can't be added to this order right now.")
          : null;

  return (
    <OrderForm
      form={form}
      blocked={blocked}
      typed={JSON.stringify(fields)}
      saveLabel={row ? "Update equipment" : "Add equipment"}
      savedMessage={row ? "Equipment updated" : "Equipment added"}
      removeLabel={row ? "Remove" : null}
      removedMessage="Equipment removed"
      onSave={async () => {
        if (!fields) return "This form is still loading.";
        if (row && !row.canEdit) return "This equipment's price is locked now that the order has been sent. You can still remove it.";
        const request = equipmentRequest(fields, asksMarkup);
        if ("problem" in request) return request.problem;
        return row ? updateOrderEquipment({ id, rowId: row.id, ...request.fields }) : addOrderEquipment({ id, ...request.fields });
      }}
      {...(row ? { onRemove: () => removeOrderEquipment({ id, rowId: row.id }) } : {})}
    >
      {fields ? (
        <View>
          <StepIntro eyebrow={order?.number ?? order?.title ?? "Order"} title={row ? "Edit equipment" : "Add equipment"} />
          <Group title="What">
            <Field label="Equipment" placeholder="Such as Scissor lift" value={fields.description} onChangeText={(description) => set({ description })} />
            {row ? null : (
              <ChipRow label="Common equipment" options={equipment?.suggestions ?? []} value={fields.description} onPick={(description) => set({ description })} />
            )}
          </Group>
          <Group title="How long">
            <Field label="Duration (optional)" placeholder="Such as 2 days" value={fields.duration} onChangeText={(duration) => set({ duration })} />
          </Group>
          <Group title="Price">
            <Field label="Cost ($)" placeholder="0.00" keyboardType="decimal-pad" value={fields.cost} onChangeText={(cost) => set({ cost })} />
            {asksMarkup ? <Field label="Markup (%)" placeholder="0" keyboardType="decimal-pad" value={fields.markup} onChangeText={(markup) => set({ markup })} /> : null}
          </Group>
          <FormTotal
            label="Equipment total"
            amount={equipmentTotal(fields, asksMarkup)}
            detail={pricing?.maximum ? `${formatMoney(pricing.maximum.remaining)} left of the ${formatMoney(pricing.maximum.amount)} maximum` : null}
          />
        </View>
      ) : null}
    </OrderForm>
  );
}
