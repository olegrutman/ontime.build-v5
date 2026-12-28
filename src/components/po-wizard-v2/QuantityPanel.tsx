import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Minus, Plus, Check, Package, Ruler } from 'lucide-react';
import { CatalogProduct, POWizardV2LineItem } from '@/types/poWizardV2';
import { TrimQuantityCalculator } from '@/components/purchase-orders/TrimQuantityCalculator';
import { parseBoardLengthFeet } from '@/lib/trimMaterial';

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

interface QuantityPanelProps {
  product: CatalogProduct;
  onAdd: (item: POWizardV2LineItem) => void;
  onUpdate?: ((item: POWizardV2LineItem) => void) | undefined;
  onClose: () => void;
  editingItem?: POWizardV2LineItem | null | undefined;
  estimateUnitPrice?: number | null | undefined;
  estimateItemId?: string | null | undefined;
  estimatePackName?: string | null | undefined;
  hidePricing?: boolean | undefined;
  workspaceMode?: boolean | undefined;
  focusedMode?: boolean | undefined;
  trimWindowCount?: number | null | undefined;
  submitLabel?: string | undefined;
}

export function QuantityPanel({ product, onAdd, onUpdate, onClose, editingItem, estimateUnitPrice, estimateItemId, estimatePackName, hidePricing = false, workspaceMode = false, focusedMode = false, trimWindowCount = null, submitLabel }: QuantityPanelProps) {
  const isEditing = !!editingItem;
  
  const isEngineered = product.category === 'Engineered' && product.uom_default === 'LF';
  const hasBundle = !!product.bundle_type && (product.bundle_qty ?? 0) > 0;
  const bundleQty = product.bundle_qty || 0;

  const [pieces, setPieces] = useState(() => 
    editingItem?.is_engineered ? editingItem.quantity : 1
  );
  const [lengthFt, setLengthFt] = useState(() => 
    editingItem?.length_ft || 12
  );
  const computedLf = pieces * lengthFt;

  const [orderMode, setOrderMode] = useState<'bundle' | 'each'>(() => {
    if (editingItem) return editingItem.unit_mode === 'BUNDLE' ? 'bundle' : 'each';
    return hasBundle ? 'bundle' : 'each';
  });
  const [quantity, setQuantity] = useState(() => {
    if (editingItem && !editingItem.is_engineered) {
      return editingItem.unit_mode === 'BUNDLE' && hasBundle ? editingItem.quantity / bundleQty : editingItem.quantity;
    }
    return 1;
  });
  const [notes, setNotes] = useState(() => editingItem?.item_notes || '');

  const isPackageOrder = hasBundle && orderMode === 'bundle';
  const baseQuantity = isPackageOrder ? quantity * bundleQty : quantity;
  const quantityUnitLabel = product.uom_default === 'EA' ? 'pieces' : product.uom_default;
  const [appliedTrimPieces, setAppliedTrimPieces] = useState<number | null>(null);
  const trimBoardLengthFeet = trimWindowCount && !isEngineered && product.uom_default === 'EA' && /\b(trim|casing|brick\s*mou?ld)\b/i.test(`${product.name || ''} ${product.description}`)
    ? parseBoardLengthFeet(`${product.name || ''} ${product.description} ${product.dimension || ''} ${product.length || ''}`)
    : null;

  const applyTrimPieces = (requestedPieces: number) => {
    setQuantity(isPackageOrder ? Math.max(1, Math.ceil(requestedPieces / bundleQty)) : requestedPieces);
    setAppliedTrimPieces(requestedPieces);
  };

  const changeOrderMode = (mode: 'bundle' | 'each') => {
    setOrderMode(mode);
    setQuantity(1);
    setAppliedTrimPieces(null);
  };

  const formatSpecs = () => {
    const parts: string[] = [];
    if (product.dimension) parts.push(product.dimension);
    if (product.length) parts.push(product.length);
    if (product.color) parts.push(product.color);
    if (product.thickness) parts.push(product.thickness);
    if (product.wood_species) parts.push(product.wood_species);
    return parts.join(' · ');
  };

  // Compute line total for display
  const resolvedUnitPrice = editingItem?.unit_price ?? estimateUnitPrice ?? null;
  const displayLineTotal = isEngineered
    ? (resolvedUnitPrice != null ? computedLf * resolvedUnitPrice : null)
    : (resolvedUnitPrice != null ? baseQuantity * resolvedUnitPrice : null);

  const handleSubmit = () => {
    const resolvedEstItemId = editingItem?.source_estimate_item_id ?? estimateItemId ?? null;
    const resolvedPackName = editingItem?.source_pack_name ?? estimatePackName ?? null;
    const resolvedPriceSource = editingItem?.price_source ?? (resolvedUnitPrice != null && resolvedEstItemId ? 'FROM_ESTIMATE' as const : null);

    if (isEngineered) {
      const computedLineTotal = resolvedUnitPrice != null ? pieces * lengthFt * resolvedUnitPrice : null;
      const item: POWizardV2LineItem = {
        id: editingItem?.id || crypto.randomUUID(),
        catalog_item_id: product.id,
        supplier_sku: product.supplier_sku,
        name: product.name || product.description,
        specs: formatSpecs(),
        quantity: pieces,
        unit_mode: 'EACH',
        uom: 'LF',
        length_ft: lengthFt,
        computed_lf: computedLf,
        is_engineered: true,
        item_notes: notes || undefined,
        unit_price: resolvedUnitPrice,
        line_total: computedLineTotal,
        source_estimate_item_id: resolvedEstItemId,
        source_pack_name: resolvedPackName,
        price_source: resolvedPriceSource,
        original_unit_price: editingItem?.original_unit_price ?? resolvedUnitPrice,
      };
      if (isEditing && onUpdate) onUpdate(item); else onAdd(item);
    } else {
      const computedLineTotal = resolvedUnitPrice != null ? baseQuantity * resolvedUnitPrice : null;
      const item: POWizardV2LineItem = {
        id: editingItem?.id || crypto.randomUUID(),
        catalog_item_id: product.id,
        supplier_sku: product.supplier_sku,
        name: product.name || product.description,
        specs: formatSpecs(),
        quantity: baseQuantity,
        unit_mode: isPackageOrder ? 'BUNDLE' : 'EACH',
        bundle_count: isPackageOrder ? bundleQty : undefined,
        bundle_name: isPackageOrder ? product.bundle_type ?? undefined : undefined,
        uom: product.uom_default,
        item_notes: notes || undefined,
        unit_price: resolvedUnitPrice,
        line_total: computedLineTotal,
        source_estimate_item_id: resolvedEstItemId,
        source_pack_name: resolvedPackName,
        price_source: resolvedPriceSource,
        original_unit_price: editingItem?.original_unit_price ?? resolvedUnitPrice,
      };
      if (isEditing && onUpdate) onUpdate(item); else onAdd(item);
    }
    onClose();
  };

  const incrementPieces = () => setPieces(p => p + 1);
  const decrementPieces = () => setPieces(p => Math.max(1, p - 1));
  const incrementLength = () => setLengthFt(l => Math.min(60, l + 1));
  const decrementLength = () => setLengthFt(l => Math.max(1, l - 1));
  const incrementQty = () => { setAppliedTrimPieces(null); setQuantity(q => q + 1); };
  const decrementQty = () => { setAppliedTrimPieces(null); setQuantity(q => Math.max(1, q - 1)); };

  return (
    <div className={workspaceMode ? "border-t pt-5" : "h-full overflow-y-auto min-h-0"}>
      {workspaceMode && <h3 className="font-heading text-xl font-semibold uppercase mb-4">Order quantity</h3>}
      <div className={workspaceMode ? "grid grid-cols-1 lg:grid-cols-2 gap-4 items-start" : "p-4 space-y-5"}>
        {/* Product summary card */}
        <div className={workspaceMode ? 'hidden' : 'rounded-xl border bg-muted/30 p-4'}>
          <h3 className="font-semibold text-sm">{product.name || product.description}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{product.supplier_sku} · {formatSpecs()}</p>
          {isEngineered && (
            <p className="text-xs text-primary mt-1 flex items-center gap-1">
              <Ruler className="h-3 w-3" /> Priced per Linear Foot
            </p>
          )}
        </div>

        {trimBoardLengthFeet && trimWindowCount && (
          <div className={workspaceMode ? 'lg:col-span-2' : ''}>
            <TrimQuantityCalculator
              initialWindowCount={trimWindowCount}
              boardLengthFeet={trimBoardLengthFeet}
              onApply={applyTrimPieces}
            />
            {appliedTrimPieces !== null && appliedTrimPieces !== baseQuantity && (
              <p className="mt-2 text-xs text-muted-foreground" role="status">
                Calculator requested {appliedTrimPieces} pieces. Ordering {baseQuantity} pieces ({quantity} {product.bundle_type?.toLowerCase()}{quantity === 1 ? '' : 's'} × {bundleQty}) to keep whole packages.
              </p>
            )}
          </div>
        )}

        {isEngineered ? (
          <>
            {/* Pieces */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">Pieces</Label>
              <div className="flex items-center justify-center gap-4">
                <Button variant="outline" className="wz-stepper-btn" onClick={decrementPieces} disabled={pieces <= 1}>
                  <Minus className="h-4 w-4" />
                </Button>
                <Input
                  type="number" value={pieces}
                  onChange={(e) => setPieces(Math.max(1, parseInt(e.target.value) || 0))}
                  onBlur={() => { if (!pieces || pieces < 1) setPieces(1); }}
                  className="text-2xl font-bold w-20 text-center h-12 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  min={1}
                />
                <Button variant="outline" className="wz-stepper-btn" onClick={incrementPieces}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Length */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">Length (ft)</Label>
              <div className="flex items-center justify-center gap-4">
                <Button variant="outline" className="wz-stepper-btn" onClick={decrementLength} disabled={lengthFt <= 1}>
                  <Minus className="h-4 w-4" />
                </Button>
                <Input
                  type="number" value={lengthFt}
                  onChange={(e) => setLengthFt(Math.min(60, Math.max(1, parseInt(e.target.value) || 0)))}
                  onBlur={() => { if (!lengthFt || lengthFt < 1) setLengthFt(1); }}
                  className="text-2xl font-bold w-20 text-center h-12 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  min={1} max={60}
                />
                <Button variant="outline" className="wz-stepper-btn" onClick={incrementLength} disabled={lengthFt >= 60}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* LF total */}
            <div className="wz-totals-bar text-center">
              <p className="text-xs text-secondary-foreground/70 mb-1">
                {pieces} {pieces === 1 ? 'piece' : 'pieces'} × {lengthFt} ft
              </p>
              <span className="wz-totals-value">{computedLf} LF</span>
            </div>
          </>
        ) : hasBundle ? (
          <>
            {/* Order mode toggle */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">{workspaceMode ? 'Packaging' : 'Order As'}</Label>
              <div className="flex gap-2">
                <Button variant={orderMode === 'bundle' ? (workspaceMode ? 'outline' : 'default') : 'outline'}
                  className={`flex-1 min-w-0 h-auto min-h-10 whitespace-normal ${workspaceMode && orderMode === 'bundle' ? 'bg-command text-command-foreground hover:bg-command/90 hover:text-command-foreground' : ''}`}
                  aria-pressed={orderMode === 'bundle'}
                  onClick={() => changeOrderMode('bundle')}
                >
                  <Package className="h-4 w-4 mr-1" />
                  {product.bundle_type} ({bundleQty})
                </Button>
                <Button variant={orderMode === 'each' ? (workspaceMode ? 'outline' : 'default') : 'outline'}
                  className={`flex-1 min-w-0 h-auto min-h-10 whitespace-normal ${workspaceMode && orderMode === 'each' ? 'bg-command text-command-foreground hover:bg-command/90 hover:text-command-foreground' : ''}`}
                  aria-pressed={orderMode === 'each'}
                  onClick={() => changeOrderMode('each')}
                >
                  Individual
                </Button>
              </div>
            </div>

            {/* Quantity stepper */}
            <div className="space-y-2">
              <Label htmlFor="package-quantity" className="text-xs text-muted-foreground uppercase tracking-wide">Quantity ({quantityUnitLabel})</Label>
              <div className="flex items-center justify-center gap-3">
                <Button variant="outline" className="wz-stepper-btn" aria-label={isPackageOrder ? 'Remove one package' : 'Decrease quantity'} onClick={decrementQty} disabled={quantity <= 1}>
                  <Minus className="h-4 w-4" />
                </Button>
                <Input
                  id="package-quantity" type="number" value={baseQuantity}
                  onChange={(e) => {
                    const entered = Math.max(1, Number(e.target.value) || 1);
                    setAppliedTrimPieces(null);
                    setQuantity(isPackageOrder ? Math.max(1, Math.ceil(entered / bundleQty)) : entered);
                  }}
                  onBlur={() => { if (!quantity || quantity < 1) setQuantity(1); }}
                  className="text-2xl font-bold w-28 min-w-0 text-center h-12 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  min={isPackageOrder ? bundleQty : 1}
                  step={isPackageOrder ? bundleQty : 1}
                />
                <Button variant="outline" className="wz-stepper-btn" aria-label={isPackageOrder ? 'Add one package' : 'Increase quantity'} onClick={incrementQty}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {isPackageOrder && (
              <p className={`text-xs text-center text-muted-foreground ${workspaceMode ? 'lg:col-start-2 -mt-2' : ''}`}>
                {quantity} {product.bundle_type?.toLowerCase()}{quantity === 1 ? '' : product.bundle_type?.toLowerCase() === 'box' ? 'es' : 's'} × {bundleQty} {quantityUnitLabel}
              </p>
            )}
          </>
        ) : (
          /* Standard quantity */
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wide">{isPackageOrder ? `${product.bundle_type} count` : `Quantity (${product.uom_default})`}</Label>
            <div className="flex items-center justify-center gap-4">
              <Button variant="outline" className="wz-stepper-btn" onClick={decrementQty} disabled={quantity <= 1}>
                <Minus className="h-4 w-4" />
              </Button>
              <Input
                type="number" value={quantity}
                onChange={(e) => { setAppliedTrimPieces(null); setQuantity(Math.max(1, parseInt(e.target.value) || 0)); }}
                onBlur={() => { if (!quantity || quantity < 1) setQuantity(1); }}
                className="text-2xl font-bold w-20 text-center h-12 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                min={1}
              />
              <Button variant="outline" className="wz-stepper-btn" onClick={incrementQty}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Line total bar */}
        {!hidePricing && displayLineTotal != null && (
          <div className={`wz-totals-bar flex items-center justify-between ${workspaceMode ? 'lg:col-span-2' : ''}`}>
            <span className="text-sm text-secondary-foreground/70">Line Total</span>
            <span className="wz-totals-value">{formatCurrency(displayLineTotal)}</span>
          </div>
        )}

        {/* Notes */}
        <div className={`space-y-1.5 ${workspaceMode ? 'lg:col-start-1' : ''}`}>
          <Label className="text-xs text-muted-foreground uppercase tracking-wide">Notes (Optional)</Label>
          <Input
            placeholder="Add a note for this item..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="h-11 text-sm"
          />
        </div>

        {/* Submit */}
        <Button variant={workspaceMode && !focusedMode ? 'secondary' : 'default'} className={`w-full h-12 text-sm ${workspaceMode ? 'lg:col-start-2 lg:self-end' : ''}`} onClick={handleSubmit}>
          <Check className="h-4 w-4 mr-2" />
          {isEditing ? (submitLabel || 'Update Item') : (submitLabel || 'Add to PO')}
        </Button>
      </div>
    </div>
  );
}
