import { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Package, CheckCircle2, Plus, ShoppingCart } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { loadEstimatePacks, type EstimatePack } from '@/lib/poWizardData';


interface PackSelectorProps {
  projectId: string;
  supplierId: string | null;
  onSelectPack: (pack: EstimatePack, estimateId: string) => void;
  onSwitchToCatalog: () => void;
}

export function PackSelector({
  projectId,
  supplierId,
  onSelectPack,
  onSwitchToCatalog,
}: PackSelectorProps) {
  const [loading, setLoading] = useState(true);
  const [packs, setPacks] = useState<EstimatePack[]>([]);
  const [estimateId, setEstimateId] = useState<string | null>(null);
  const [estimateName, setEstimateName] = useState<string>('');
  const [orderedPackNames, setOrderedPackNames] = useState<Set<string>>(new Set());
  const [confirmPack, setConfirmPack] = useState<EstimatePack | null>(null);

  useEffect(() => {
    fetchApprovedEstimate();
  }, [projectId, supplierId]);

  const fetchApprovedEstimate = async () => {
    setLoading(true);

    const loaded = await loadEstimatePacks(supabase, projectId, supplierId);
    setEstimateId(loaded.estimateId);
    setEstimateName(loaded.estimateName);
    setPacks(loaded.packs);
    setOrderedPackNames(loaded.orderedPackNames);
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="space-y-3 p-1">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (packs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center px-4">
        <div className="p-3 rounded-full bg-muted mb-3">
          <Package className="h-6 w-6 text-muted-foreground" />
        </div>
        <h3 className="font-medium text-sm mb-1">No approved estimate found</h3>
        <p className="text-xs text-muted-foreground mb-4">
          There are no approved estimates with packs for this project yet.
        </p>
        <Button variant="outline" size="sm" onClick={onSwitchToCatalog}>
          <Plus className="h-4 w-4 mr-1" />
          Order from Full Catalog
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Estimate Name */}
      <div className="px-1">
        <p className="text-xs text-muted-foreground">
          From estimate: <span className="font-medium text-foreground">{estimateName}</span>
        </p>
      </div>

      {/* Pack List */}
        <div className="space-y-2 px-1">
          {packs.map((pack) => {
            const matchedCount = pack.items.filter(i => i.catalog_item_id).length;
            const totalCount = pack.items.length;
            const allMatched = matchedCount === totalCount;
            const isOrdered = orderedPackNames.has(pack.name);

            const handlePackClick = () => {
              if (!estimateId) return;
              if (isOrdered) {
                setConfirmPack(pack);
              } else {
                onSelectPack(pack, estimateId);
              }
            };

            return (
              <Card
                key={pack.name}
                className={`cursor-pointer transition-colors ${isOrdered ? 'border-state-open/30 bg-state-open/50 hover:border-state-open' : 'hover:border-primary/50'}`}
                onClick={handlePackClick}
              >
                <CardContent className="p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <Package className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="font-medium text-sm truncate">{pack.name}</p>
                          {isOrdered && (
                            <Badge className="text-[10px] bg-state-open-bg text-state-open-foreground border-state-open/30">
                              <ShoppingCart className="h-3 w-3 mr-0.5" />
                              Already Ordered
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {totalCount} item{totalCount !== 1 ? 's' : ''}
                        </p>
                      </div>
                    </div>
                    {allMatched && (
                      <CheckCircle2 className="h-4 w-4 text-state-approved shrink-0" />
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

      {/* Confirm re-order dialog */}
      <AlertDialog open={!!confirmPack} onOpenChange={(open) => !open && setConfirmPack(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Pack Already Ordered</AlertDialogTitle>
            <AlertDialogDescription>
              "{confirmPack?.name}" already has a purchase order. Are you sure you want to create another PO for this pack?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmPack && estimateId) {
                  onSelectPack(confirmPack, estimateId);
                  setConfirmPack(null);
                }
              }}
            >
              Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
