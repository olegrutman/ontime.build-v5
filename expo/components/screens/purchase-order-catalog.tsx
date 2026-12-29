import { Image } from "expo-image";
import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Choice } from "@/components/choice";
import { ActionBar, StepIntro } from "@/components/order-create-parts";
import { Field } from "@/components/order-pricing";
import { Pill } from "@/components/pill";
import { OpenRow, QuantityFields } from "@/components/po-builder-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { addFieldReportMaterial, browseFieldReportCatalog, browsePurchaseOrderCatalog, getPurchaseOrderPacks } from "@/lib/api.gen";
import { materialAddInput } from "@/lib/field-reports";
import { success, tick } from "@/lib/haptics";
import { decisionFailure } from "@/lib/order-failure";
import { readable } from "@/lib/layout";
import {
  type Catalog,
  type CatalogProduct,
  type CatalogRequest,
  type Pack,
  type Quantity,
  addProduct,
  loadPack,
  nextCatalogRequest,
  showAllRequest,
  startingQuantity,
  updateDraft,
  useSession,
} from "@/lib/po-builder";
import { itemCount } from "@/lib/purchase-orders";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

type Row =
  | { kind: "heading"; key: string; text: string }
  | { kind: "open"; key: string; title: string; detail: string | null; count: number | null; value: string }
  | { kind: "estimate"; key: string }
  | { kind: "product"; key: string; product: CatalogProduct }
  | { kind: "pack"; key: string; pack: Pack };

function readRequest(at: string): CatalogRequest {
  if (!at) return {};
  try {
    const parsed: unknown = JSON.parse(at);
    return parsed && typeof parsed === "object" ? (parsed as CatalogRequest) : {};
  } catch {
    return {};
  }
}

function ProductCard({ product, selected, onPress }: { product: CatalogProduct; selected: boolean; onPress: () => void }) {
  const packaging = product.engineered ? "Priced per linear foot" : product.packageSize ? `${product.packageName ?? "Package"} of ${product.packageSize} ${product.unit}` : `Sold by ${product.unit}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={[product.name, product.sku, product.detail, packaging, product.image?.label].filter(Boolean).join(", ")}
      accessibilityHint={selected ? undefined : "Chooses this product"}
      disabled={selected}
      onPress={onPress}
      className={cn("mx-margin gap-inline rounded-card p-inset", selected ? "bg-primary/15" : "bg-card active:bg-secondary")}
    >
      <View className="flex-row gap-item">
        {product.image ? (
          <View className="h-[72px] w-[72px] overflow-hidden rounded-control border-hairline border-border bg-white">
            <Image source={{ uri: product.image.url }} style={{ width: "100%", height: "100%" }} contentFit="contain" transition={150} accessibilityLabel={product.image.alt} />
          </View>
        ) : null}
        <View className="flex-1 gap-inline">
          <Text className="font-body-semibold">{product.name}</Text>
          <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
            {[product.sku, product.detail].filter(Boolean).join(" · ")}
          </Text>
          {product.description ? (
            <Text variant="caption" numberOfLines={selected ? undefined : 2}>
              {product.description}
            </Text>
          ) : null}
          <Text variant="caption" className="font-body-semibold">
            {packaging}
          </Text>
        </View>
      </View>
      {product.image?.label ? (
        <Text variant="caption" className="font-body-semibold">
          {product.image.label}
        </Text>
      ) : null}
    </Pressable>
  );
}

function PackCard({ pack, onPress }: { pack: Pack; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[pack.name, itemCount(pack.items.length), pack.ordered ? "Already ordered" : null].filter(Boolean).join(", ")}
      accessibilityHint="Loads this pack's items onto the purchase order"
      onPress={onPress}
      className="mx-margin gap-inline rounded-card bg-card p-inset active:bg-secondary"
    >
      <View className="flex-row flex-wrap items-center gap-stack">
        <Text className="font-body-semibold">{pack.name}</Text>
        {pack.ordered ? <Pill tone="amber">Already ordered</Pill> : null}
      </View>
      <Text variant="caption">{[itemCount(pack.items.length), pack.matched ? "All matched to the catalog" : "Some items not in the catalog"].join(" · ")}</Text>
      <Text variant="caption" numberOfLines={2}>
        {pack.items.map((item) => item.description).join(", ")}
      </Text>
    </Pressable>
  );
}

/**
 * One step of adding materials: the supplier's categories, a type list, the next question, the matching products
 * with the quantity for the chosen one, or the approved estimate's packs. Each step is its own screen, so Back
 * returns to the last real choice.
 */
export function PurchaseOrderCatalogScreen({ sessionKey, at, packs }: { sessionKey: string; at: string; packs: boolean }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const session = useSession(sessionKey);
  const request = readRequest(at);
  const supplier = session?.suppliers.find((entry) => entry.id === session.draft.supplierId) ?? null;
  const projectId = session?.projectId ?? "";
  const supplierId = supplier?.id ?? "";
  // A material request for a draft Field Report: same catalog, saved to the report instead of an order.
  const field = session?.field ?? null;
  const reportId = field?.reportId ?? "";

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim().length >= 2 ? query.trim() : ""), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const fetcher = useCallback(async (): Promise<{ catalog: Catalog | null; estimate: { id: string; name: string } | null; packs: Pack[] }> => {
    if (packs) {
      const found = await getPurchaseOrderPacks({ id: projectId, supplierId });
      return { catalog: null, estimate: found.estimate, packs: found.packs };
    }
    const asked = { supplierId, ...request, ...(search ? { search } : {}) };
    return { catalog: reportId ? await browseFieldReportCatalog({ id: reportId, ...asked }) : await browsePurchaseOrderCatalog({ id: projectId, ...asked }), estimate: null, packs: [] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packs, projectId, reportId, supplierId, at, search]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load the catalog. Check your connection.", "This catalog isn't available to your account.");
  const searched = useRef(`${supplierId} ${search}`);
  useEffect(() => {
    if (searched.current === `${supplierId} ${search}`) return;
    searched.current = `${supplierId} ${search}`;
    void refresh("first");
  }, [supplierId, search, refresh]);

  const data = load.state === "ready" ? load.data : null;
  const catalog = data?.catalog ?? null;
  const [picked, setPicked] = useState<CatalogProduct | null>(null);
  const [quantity, setQuantity] = useState<Quantity | null>(null);
  const [asking, setAsking] = useState<Pack | null>(null);
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const home = () =>
    field
      ? router.dismissTo({ pathname: "/field-report/[id]", params: { id: field.reportId } })
      : sessionKey.startsWith("edit-")
      ? router.dismissTo({ pathname: "/purchase-order-edit/[id]", params: { id: sessionKey.slice(5) } })
      : router.dismissTo({ pathname: "/purchase-order-new/[projectId]", params: { projectId: sessionKey.slice(4) } });
  const open = (next: CatalogRequest) => router.push({ pathname: "/purchase-order-catalog/[key]", params: { key: sessionKey, at: JSON.stringify(next) } });

  const choose = (product: CatalogProduct) => {
    tick();
    setPicked(product);
    setQuantity(startingQuantity(product));
  };
  const add = async () => {
    if (!picked || !quantity || saving) return;
    if (field) {
      setSaving(true);
      setProblem(null);
      try {
        await addFieldReportMaterial({ id: field.reportId, supplierId, ...materialAddInput(picked, quantity, location, field.replaceItemId) });
        success();
        toast.show({ message: "Material added to report", symbol: "checkmark" });
        home();
      } catch (error) {
        setProblem(decisionFailure(error, "The material wasn't added. Check your connection and try again."));
        setSaving(false);
      }
      return;
    }
    updateDraft(sessionKey, (draft) => addProduct(draft, picked, quantity, Date.now()));
    success();
    toast.show({ message: "Item added", symbol: "checkmark" });
    home();
  };
  const applyPack = (pack: Pack) => {
    if (!data?.estimate) return;
    const estimateId = data.estimate.id;
    updateDraft(sessionKey, (draft) => loadPack(draft, estimateId, pack));
    success();
    toast.show({ message: `Pack "${pack.name}" loaded with ${itemCount(pack.items.length)}`, symbol: "checkmark" });
    home();
  };

  const rows: Row[] = [];
  if (packs && data) {
    for (const pack of data.packs) rows.push({ kind: "pack", key: `pack-${pack.name}`, pack });
  } else if (catalog) {
    if (picked) rows.push({ kind: "product", key: picked.id, product: picked });
    else {
      if (catalog.view === "home") {
        if (supplier?.hasEstimate) rows.push({ kind: "estimate", key: "estimate" });
        if (catalog.categories.length > 0) rows.push({ kind: "heading", key: "h-categories", text: "Browse by category" });
        for (const category of catalog.categories) rows.push({ kind: "open", key: category.key, title: category.name, detail: null, count: category.count, value: category.key });
        if (catalog.recent.length > 0) rows.push({ kind: "heading", key: "h-recent", text: "Recently ordered" });
        for (const product of catalog.recent) rows.push({ kind: "product", key: `recent-${product.id}`, product });
      }
      for (const type of catalog.types) rows.push({ kind: "open", key: `type-${type.value}`, title: type.label, detail: null, count: type.count, value: type.value });
      for (const option of catalog.choice?.options ?? []) rows.push({ kind: "open", key: `option-${option.value}`, title: option.label, detail: null, count: option.count, value: option.value });
      for (const product of catalog.products) rows.push({ kind: "product", key: product.id, product });
    }
  }

  const title = packs ? "From estimate" : picked ? (field ? "How many?" : "Order quantity") : field && catalog?.view === "home" ? "Choose materials" : (catalog?.title ?? (field ? "Choose materials" : "Add Materials"));
  const trail = catalog?.applied.map((entry) => `${entry.label}: ${entry.value}`).join(" › ") ?? "";
  const detail = packs
    ? data?.estimate
      ? `From estimate: ${data.estimate.name}${session && session.draft.lines.length > 0 ? ". Loading a pack replaces the items already on this order." : ""}`
      : undefined
    : picked
      ? undefined
      : field && catalog?.view === "home"
        ? "Select the exact product and quantity. Prices are not shown or saved."
        : [catalog?.caption, trail].filter(Boolean).join(" · ") || undefined;
  const empty = !!data && rows.length === 0;
  const canSkip = !picked && !!catalog?.choice;
  const hasBar = !!session && (!!picked || !!asking || canSkip);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "Back",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
        }}
      />
      <FlatList
        className="flex-1 bg-background"
        data={session && supplier ? rows : []}
        keyExtractor={(row) => row.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (hasBar ? 0 : insets.bottom) + space.group, gap: space.stack }]}
        ListHeaderComponent={
          <View className="gap-item px-margin pb-stack">
            {!session || !supplier ? (
              <View className="gap-item">
                <Text>{sessionKey.startsWith("field-") ? "This material request is no longer open. Go back to the report and start it again." : "This purchase order is no longer open. Go back and start it again."}</Text>
                <Button variant="tinted" onPress={() => router.back()}>
                  Go back
                </Button>
              </View>
            ) : (
              <>
                <StepIntro eyebrow={supplier.name} title={title} {...(detail ? { detail } : {})} />
                {field && !picked && !search && catalog?.view === "home" && session.suppliers.length > 1 ? (
                  <View className="gap-inline">
                    <Text variant="caption" className="font-body-semibold">
                      Catalog
                    </Text>
                    <View accessibilityRole="radiogroup" accessibilityLabel="Catalog" className="flex-row flex-wrap gap-stack">
                      {session.suppliers.map((entry) => (
                        <Choice key={entry.id} label={entry.name} selected={entry.id === supplierId} onPress={() => updateDraft(sessionKey, (draft) => ({ ...draft, supplierId: entry.id }))} />
                      ))}
                    </View>
                  </View>
                ) : null}
                {!packs && !picked ? (
                  <Input
                    accessibilityLabel="Search catalog"
                    placeholder="Search product, SKU or dimensions"
                    value={query}
                    onChangeText={setQuery}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                    clearButtonMode="while-editing"
                  />
                ) : null}
                {load.state === "loading" ? <ListSkeleton label="Loading the catalog" /> : null}
                {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
                {picked && catalog && catalog.products.length > 1 ? (
                  <Button
                    variant="ghost"
                    className="self-start"
                    onPress={() => {
                      setPicked(null);
                      setQuantity(null);
                    }}
                  >
                    {`Show all ${catalog.products.length} products`}
                  </Button>
                ) : null}
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          session && supplier && empty ? (
            <View className="gap-item px-margin">
              <Text className="text-muted-foreground">
                {packs
                  ? "There are no approved estimates with packs for this project yet."
                  : search
                    ? "No results. Try a different term or SKU."
                    : "No products found."}
              </Text>
              {packs ? (
                <Button variant="tinted" onPress={() => router.replace({ pathname: "/purchase-order-catalog/[key]", params: { key: sessionKey } })}>
                  Order from Full Catalog
                </Button>
              ) : null}
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          if (item.kind === "heading") {
            return (
              <Text variant="caption" className="px-margin pt-item font-body-semibold uppercase tracking-wide">
                {item.text}
              </Text>
            );
          }
          if (item.kind === "estimate") {
            return (
              <OpenRow
                title="From Project Estimate"
                detail="Packs from the approved estimate"
                onPress={() => router.push({ pathname: "/purchase-order-catalog/[key]", params: { key: sessionKey, packs: "1" } })}
              />
            );
          }
          if (item.kind === "open") {
            return <OpenRow title={item.title} detail={item.detail} count={item.count} onPress={() => catalog && open(nextCatalogRequest(request, catalog, item.value))} />;
          }
          if (item.kind === "pack") {
            return <PackCard pack={item.pack} onPress={() => (item.pack.ordered ? setAsking(item.pack) : applyPack(item.pack))} />;
          }
          return <ProductCard product={item.product} selected={picked?.id === item.product.id} onPress={() => choose(item.product)} />;
        }}
        ListFooterComponent={
          picked && quantity ? (
            <View className="gap-item px-margin pt-item">
              <QuantityFields product={picked} quantity={quantity} onChange={setQuantity} />
              {field ? <Field label="Where is it needed? (optional)" placeholder="For example: front elevation" value={location} onChangeText={setLocation} maxLength={120} /> : null}
            </View>
          ) : undefined
        }
      />
      {hasBar ? (
        asking ? (
          <ActionBar>
            <View className="flex-1 gap-stack">
              <Text className="font-body-semibold">Pack Already Ordered</Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">
                {`"${asking.name}" already has a purchase order. Are you sure you want to create another PO for this pack?`}
              </Text>
              <View className="flex-row items-center gap-stack">
                <Button variant="ghost" className="min-w-[96px]" onPress={() => setAsking(null)}>
                  Cancel
                </Button>
                <Button variant="accent" className="flex-1" onPress={() => applyPack(asking)}>
                  Continue
                </Button>
              </View>
            </View>
          </ActionBar>
        ) : picked ? (
          <ActionBar problem={problem} saving={saving}>
            <Button variant="accent" className="flex-1" onPress={() => void add()}>
              {field ? "Add to report" : "Add to PO"}
            </Button>
          </ActionBar>
        ) : (
          <ActionBar>
            <Button variant="tinted" className="flex-1" onPress={() => catalog && open(showAllRequest(request, catalog))}>
              {`Skip — View All ${catalog?.choice?.total ?? 0} Products`}
            </Button>
          </ActionBar>
        )
      ) : null}
    </KeyboardAvoidingView>
  );
}
