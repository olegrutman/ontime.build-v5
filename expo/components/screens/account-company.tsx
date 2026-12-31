import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { Field, SettingsPage } from "@/components/account-parts";
import { AskFirst } from "@/components/ask-first";
import { Choice } from "@/components/choice";
import { DateField } from "@/components/native/DateField";
import { Toggle } from "@/components/native/Toggle";
import { ActionBar, Group } from "@/components/order-create-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { type CompanyDraft, type PricingDraft, companyDraft, companyProblem, pricingDraft, pricingInput } from "@/lib/account";
import { type GetAccountOutput, getAccount, setCompanyLogo, updateCompanyPricing, updateMyCompany } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { localDay } from "@/lib/invoice-review";
import { decisionFailure } from "@/lib/order-failure";
import { photosAvailable, pickPhotos, preparePhoto } from "@/lib/photos";
import { dayDate, isoDay } from "@/lib/reports";
import { useLoad } from "@/lib/use-load";

/** The website's Organization Information, Company Logo and Pricing Defaults cards. */
export function AccountCompanyScreen() {
  const toast = useToast();
  const { load, refresh, setData } = useLoad(getAccount, "Couldn't load your company. Check your connection.");
  const account = load.state === "ready" ? load.data : null;
  const company = account?.company ?? null;
  const [draft, setDraft] = useState<CompanyDraft | null>(null);
  const [prices, setPrices] = useState<PricingDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [priceProblem, setPriceProblem] = useState<string | null>(null);
  const [logoProblem, setLogoProblem] = useState<string | null>(null);
  const [removingLogo, setRemovingLogo] = useState(false);
  useEffect(() => {
    if (company && !draft) setDraft(companyDraft(company));
    if (account?.pricing && !prices) setPrices(pricingDraft(account.pricing));
  }, [company, account, draft, prices]);
  const edit = (change: Partial<CompanyDraft>) => {
    setProblem(null);
    setDraft((current) => (current ? { ...current, ...change } : current));
  };
  const editPrice = (change: Partial<PricingDraft>) => {
    setPriceProblem(null);
    setPrices((current) => (current ? { ...current, ...change } : current));
  };
  const locked = !company?.canEdit;

  const run = async (work: () => Promise<GetAccountOutput>, done: string, fail: (message: string) => void, fallback: string) => {
    if (saving) return;
    setSaving(true);
    try {
      const next = await work();
      setData(() => next);
      if (next.company) setDraft(companyDraft(next.company));
      if (next.pricing) setPrices(pricingDraft(next.pricing));
      success();
      toast.show({ message: done, symbol: "checkmark" });
    } catch (error) {
      fail(decisionFailure(error, fallback));
    }
    setSaving(false);
  };
  const save = () => {
    if (!draft || !company) return;
    const wrong = companyProblem(draft, company.needsTrade);
    if (wrong) return setProblem(wrong);
    setProblem(null);
    void run(() => updateMyCompany(draft), "Company updated", setProblem, "Your company wasn't saved. Check your connection and try again.");
  };
  const savePrices = () => {
    if (!prices) return;
    const input = pricingInput(prices);
    if (typeof input === "string") return setPriceProblem(input);
    setPriceProblem(null);
    void run(() => updateCompanyPricing(input), "Pricing defaults saved", setPriceProblem, "The pricing defaults weren't saved. Check your connection and try again.");
  };
  const chooseLogo = async () => {
    setLogoProblem(null);
    const picked = await pickPhotos("library");
    if (picked.problem) return setLogoProblem(picked.problem);
    const photo = picked.photos[0];
    if (!photo) return;
    try {
      const image = await preparePhoto(photo);
      await run(() => setCompanyLogo({ image }), "Logo saved", setLogoProblem, "The logo wasn't saved. Check your connection and try again.");
    } catch {
      setLogoProblem("That picture couldn't be read. Choose another one.");
    }
  };

  return (
    <SettingsPage
      title="Company"
      detail={company ? "Your company details" : undefined}
      load={load}
      onRetry={() => void refresh("first")}
      bar={
        company && !locked ? (
          <ActionBar problem={problem} saving={saving}>
            <Button variant="accent" className="flex-1" onPress={save}>
              Save company
            </Button>
          </ActionBar>
        ) : undefined
      }
    >
      {account && !company ? <Text className="pt-group">You aren't part of a company yet.</Text> : null}
      {account && company && draft ? (
        <View>
          {locked ? <Text className="pt-item text-muted-foreground">Only someone who manages your company can change these details.</Text> : null}
          <Group title="Company">
            <Field label="Company name" value={draft.name} onChangeText={(name) => edit({ name })} locked={locked || company.nameLocked} note={company.nameLocked ? "The name is locked because you are active on projects." : undefined} maxLength={160} />
            <Field label="Company type" value={company.kind} locked />
            <Field label="Company code" value={company.code} locked />
            <Field label="Company phone" value={draft.phone} onChangeText={(phone) => edit({ phone })} locked={locked} placeholder="(303)669-1130" keyboardType="phone-pad" maxLength={30} />
          </Group>
          <Group title="Address">
            <Field label="Street address" value={draft.street} onChangeText={(street) => edit({ street })} locked={locked} placeholder="123 Main St" textContentType="streetAddressLine1" maxLength={200} />
            <Field label="City" value={draft.city} onChangeText={(city) => edit({ city })} locked={locked} placeholder="Denver" textContentType="addressCity" maxLength={100} />
            <View className="flex-row gap-stack">
              <View className="flex-1">
                <Field label="State" value={draft.state} onChangeText={(state) => edit({ state })} locked={locked} placeholder="CO" textContentType="addressState" autoCapitalize="characters" maxLength={60} />
              </View>
              <View className="flex-1">
                <Field label="ZIP code" value={draft.zip} onChangeText={(zip) => edit({ zip })} locked={locked} placeholder="80202" keyboardType="number-pad" textContentType="postalCode" maxLength={20} />
              </View>
            </View>
          </Group>
          {company.needsTrade ? (
            <Group title="Trade">
              <View accessibilityRole="radiogroup" accessibilityLabel="Trade" className="flex-row flex-wrap gap-stack">
                {account.choices.trades.map((trade) => (
                  <View key={trade} className="min-w-[30%] flex-1">
                    <Choice label={trade} selected={draft.trade === trade} disabled={locked} onPress={() => edit({ trade })} />
                  </View>
                ))}
              </View>
              {draft.trade === "Other" ? <Field label="Trade name" value={draft.tradeCustom} onChangeText={(tradeCustom) => edit({ tradeCustom })} locked={locked} placeholder="Custom trade" maxLength={80} /> : null}
            </Group>
          ) : null}
          <Group title="License and insurance">
            <Field label="License number" value={draft.licenseNumber} onChangeText={(licenseNumber) => edit({ licenseNumber })} locked={locked} placeholder="Optional" maxLength={80} />
            {draft.insuranceExpires ? (
              <View className="gap-stack">
                <DateField label="Insurance expires" value={dayDate(draft.insuranceExpires)} onChange={(date) => (locked ? undefined : edit({ insuranceExpires: isoDay(date) }))} />
                {locked ? null : (
                  <Button variant="ghost" onPress={() => edit({ insuranceExpires: null })}>
                    Remove insurance date
                  </Button>
                )}
              </View>
            ) : locked ? (
              <Text variant="caption">No insurance expiration date.</Text>
            ) : (
              <Button variant="tinted" onPress={() => edit({ insuranceExpires: localDay() })}>
                Add insurance expiration date
              </Button>
            )}
          </Group>

          <Group title="Company logo" note="Appears on invoices, purchase orders, and other downloadable documents">
            <View className="flex-row items-center gap-item">
              {company.logoUrl ? (
                <Image source={{ uri: company.logoUrl }} contentFit="contain" accessibilityLabel="Company logo" style={{ width: 120, height: 56 }} className="rounded-control bg-card" />
              ) : (
                <View className="h-[56px] w-[120px] items-center justify-center rounded-control bg-secondary">
                  <Text variant="caption">No logo</Text>
                </View>
              )}
              {locked ? null : (
                <View className="flex-1 gap-stack">
                  <Button variant="tinted" disabled={saving || !photosAvailable} onPress={() => void chooseLogo()}>
                    {company.logoUrl ? "Replace logo" : "Choose a logo"}
                  </Button>
                </View>
              )}
            </View>
            {!locked && !photosAvailable ? <Text variant="caption">Choosing a logo needs the latest version of the app.</Text> : null}
            {logoProblem ? (
              <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                {logoProblem}
              </Text>
            ) : null}
            {!locked && company.logoUrl ? (
              removingLogo ? (
                <AskFirst
                  question="Remove the logo? Your documents will show the company name only."
                  cancel="Keep it"
                  confirm="Remove logo"
                  danger
                  busy={saving}
                  onCancel={() => setRemovingLogo(false)}
                  onConfirm={() => void run(() => setCompanyLogo({ image: null }), "Logo removed", setLogoProblem, "The logo wasn't removed. Check your connection and try again.").then(() => setRemovingLogo(false))}
                />
              ) : (
                <Button variant="ghost" onPress={() => setRemovingLogo(true)}>
                  Remove logo
                </Button>
              )
            ) : null}
          </Group>

          {account.pricing && prices ? (
            <Group title="Pricing defaults" note="Pre-fill values for change orders and estimates">
              <Field label="Default hourly rate ($)" value={prices.hourlyRate} onChangeText={(hourlyRate) => editPrice({ hourlyRate })} locked={locked} placeholder="0.00" keyboardType="decimal-pad" maxLength={12} />
              <Field label="Labor markup (%)" value={prices.markupPercent} onChangeText={(markupPercent) => editPrice({ markupPercent })} locked={locked} placeholder="0" keyboardType="decimal-pad" maxLength={6} />
              <Field label="Minimum service charge ($)" value={prices.minimumCharge} onChangeText={(minimumCharge) => editPrice({ minimumCharge })} locked={locked} placeholder="0.00" keyboardType="decimal-pad" maxLength={12} />
              <View className="flex-row gap-stack">
                <View className="flex-1">
                  <Field label="Default crew size" value={prices.crewSize} onChangeText={(crewSize) => editPrice({ crewSize })} locked={locked} placeholder="1" keyboardType="number-pad" maxLength={4} />
                </View>
                <View className="flex-1">
                  <Field label="Work day hours" value={prices.workdayHours} onChangeText={(workdayHours) => editPrice({ workdayHours })} locked={locked} placeholder="8" keyboardType="decimal-pad" maxLength={5} />
                </View>
              </View>
              {account.pricing.crewInputBase !== null ? (
                <Toggle
                  label="Use crew input as pricing base by default"
                  detail="New orders with a crew involved start from the crew's submitted hours, using your rate and markup above."
                  value={account.pricing.crewInputBase}
                  disabled={locked || saving}
                  onChange={(crewInputBase) => {
                    const input = pricingInput(prices);
                    if (typeof input === "string") return setPriceProblem(input);
                    void run(() => updateCompanyPricing({ ...input, crewInputBase }), crewInputBase ? "Crew input is the pricing base" : "Crew input is no longer the pricing base", setPriceProblem, "The setting wasn't changed. Check your connection and try again.");
                  }}
                />
              ) : null}
              {priceProblem ? (
                <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                  {priceProblem}
                </Text>
              ) : null}
              {locked ? null : (
                <Button variant="tinted" disabled={saving} onPress={savePrices}>
                  Save pricing defaults
                </Button>
              )}
            </Group>
          ) : null}
        </View>
      ) : null}
    </SettingsPage>
  );
}
