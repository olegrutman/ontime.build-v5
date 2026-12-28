import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { Choice } from "@/components/choice";
import { RowSeparator, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { reviewCrewHours, type GetOrderOutput } from "@/lib/api.gen";
import { crewDecisions, workDate, type CrewChoice } from "@/lib/crew-review";
import { success } from "@/lib/haptics";
import { decisionFailure } from "@/lib/order-failure";
import { formatMoney } from "@/lib/order-review";
import { useThemeColors } from "@/lib/theme";

type Review = NonNullable<GetOrderOutput["crewReview"]>;

/**
 * A crew's pricing waiting on the hiring company: accept or reject each entry, then confirm them all at once.
 * Nothing is saved until the confirmation, the same as on the website.
 */
export function CrewHoursReview({
  orderId,
  review,
  onSaved,
}: {
  orderId: string;
  review: Review;
  onSaved: (order: GetOrderOutput) => void;
}) {
  const colors = useThemeColors();
  const toast = useToast();
  const [choices, setChoices] = useState<Record<string, CrewChoice | undefined>>({});
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const ids = review.entries.map((entry) => entry.id);
  const decided = ids.filter((id) => choices[id]).length;
  const choose = (id: string, choice: CrewChoice) => {
    setProblem(null);
    setChoices((previous) => ({ ...previous, [id]: choice }));
  };

  const confirm = async () => {
    if (saving) return;
    const { problem: missing, decisions } = crewDecisions(ids, choices);
    if (missing) {
      setProblem(missing);
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const saved = await reviewCrewHours({ id: orderId, submissionId: review.submissionId, decisions });
      const rejected = decisions.filter((decision) => !decision.accept).length;
      setChoices({});
      onSaved(saved);
      success();
      toast.show({
        message: rejected > 0 ? `${decisions.length - rejected} accepted, ${rejected} sent back to ${review.crewName}` : `All ${review.crewName} hours accepted`,
        symbol: "checkmark",
      });
    } catch (error) {
      setProblem(decisionFailure(error, "Your decisions didn't save. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View>
      <SectionTitle>Crew hours to review</SectionTitle>
      <View className="px-margin">
        <Text className="font-body-semibold">{review.crewName}</Text>
        <Text variant="caption" className="mt-inline">
          {review.versionLabel} · {review.entries.length === 1 ? "1 entry" : `${review.entries.length} entries`} · {formatMoney(review.total)}
        </Text>
        <Text variant="caption" className="mt-inline">
          Nothing is saved until you confirm your decisions.
        </Text>
      </View>
      {review.entries.map((entry, index) => {
        const choice = choices[entry.id];
        const date = workDate(entry.date);
        return (
          <View key={entry.id}>
            {index > 0 ? <RowSeparator /> : null}
            <View className="gap-stack px-margin py-item">
              <View className="flex-row items-start gap-item">
                <View className="flex-1">
                  <Text className="font-body-semibold">{entry.itemName}</Text>
                  <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{date ? `${date} · ${entry.detail}` : entry.detail}</Text>
                </View>
                <Text className="font-mono" style={{ fontVariant: ["tabular-nums"] }}>
                  {formatMoney(entry.amount)}
                </Text>
              </View>
              <View accessibilityRole="radiogroup" accessibilityLabel={`Decision for ${entry.itemName}`} className="flex-row gap-stack">
                <Choice label="Accept" selected={choice?.accept === true} disabled={saving} onPress={() => choose(entry.id, { accept: true, reason: "" })} />
                <Choice
                  label="Reject"
                  selected={choice?.accept === false}
                  disabled={saving}
                  onPress={() => choose(entry.id, { accept: false, reason: choice?.accept === false ? choice.reason : "" })}
                />
              </View>
              {choice?.accept === false ? (
                <Input
                  accessibilityLabel={`Reason ${review.crewName} will see for ${entry.itemName}`}
                  placeholder={`Reason ${review.crewName} will see`}
                  value={choice.reason}
                  onChangeText={(text) => choose(entry.id, { accept: false, reason: text })}
                  multiline
                  editable={!saving}
                  className="min-h-[66px]"
                  style={{ textAlignVertical: "top" }}
                />
              ) : null}
            </View>
          </View>
        );
      })}
      <View className="gap-stack px-margin pt-item">
        {problem ? (
          <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        {saving ? (
          <View accessibilityLabel="Saving" className="min-h-[44px] items-center justify-center">
            <ActivityIndicator color={colors.mutedForeground} />
          </View>
        ) : (
          <View className="gap-stack">
            {decided < ids.length && ids.length > 1 ? (
              <Button
                variant="tinted"
                onPress={() => {
                  setProblem(null);
                  setChoices((previous) => Object.fromEntries(ids.map((id) => [id, previous[id] ?? { accept: true, reason: "" }])));
                }}
              >
                Accept all remaining
              </Button>
            ) : null}
            <Button variant="accent" onPress={() => void confirm()}>
              {`Confirm decisions (${decided} of ${ids.length})`}
            </Button>
          </View>
        )}
      </View>
    </View>
  );
}
