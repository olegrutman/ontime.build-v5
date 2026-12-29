import { useState } from "react";
import { View } from "react-native";

import { Choice } from "@/components/choice";
import { Group } from "@/components/order-create-parts";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { dayText, parseDay, periodPicks } from "@/lib/invoice-create";
import { dayLabel } from "@/lib/invoice-review";

/** The billing period every invoice needs: the website's quick picks, or the two dates typed. */
export function BillingPeriod({ start, end, onChange }: { start: string | null; end: string | null; onChange: (start: string | null, end: string | null) => void }) {
  const [startText, setStartText] = useState<string | null>(null);
  const [endText, setEndText] = useState<string | null>(null);
  return (
    <Group title="Billing period" note={start && end ? `${dayLabel(start)} to ${dayLabel(end)}` : "Required. Pick one or type the dates."}>
      <View className="flex-row flex-wrap gap-stack">
        {periodPicks({ periodStart: start }).map((pick) => (
          <View key={pick.label} className="min-w-[46%] flex-1">
            <Choice
              label={pick.label}
              selected={start === pick.start && end === pick.end}
              onPress={() => {
                setStartText(null);
                setEndText(null);
                onChange(pick.start, pick.end);
              }}
            />
          </View>
        ))}
      </View>
      <View className="flex-row gap-stack">
        <View className="flex-1 gap-inline">
          <Text variant="caption" className="font-body-medium">
            Period start
          </Text>
          <Input
            className="bg-card"
            accessibilityLabel="Period start"
            placeholder="Month/day/year"
            keyboardType="numbers-and-punctuation"
            value={startText ?? dayText(start)}
            onChangeText={(value) => {
              setStartText(value);
              onChange(parseDay(value), end);
            }}
          />
        </View>
        <View className="flex-1 gap-inline">
          <Text variant="caption" className="font-body-medium">
            Period end
          </Text>
          <Input
            className="bg-card"
            accessibilityLabel="Period end"
            placeholder="Month/day/year"
            keyboardType="numbers-and-punctuation"
            value={endText ?? dayText(end)}
            onChangeText={(value) => {
              setEndText(value);
              onChange(start, parseDay(value));
            }}
          />
        </View>
      </View>
    </Group>
  );
}
