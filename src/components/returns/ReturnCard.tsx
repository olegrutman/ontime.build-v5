import { Card, CardContent } from '@/components/ui/card';
import { ReturnStatusBadge } from './ReturnStatusBadge';
import { Return, UrgencyType, URGENCY_COLORS } from '@/types/return';
import { returnCardCredit, returnReasonLine } from '@/lib/returnView';
import { Badge } from '@/components/ui/badge';
import { Package, Calendar } from 'lucide-react';
import { format } from 'date-fns';

interface ReturnCardProps {
  returnData: Return;
  onClick: () => void;
  canViewPricing: boolean;
}

export function ReturnCard({ returnData, onClick, canViewPricing }: ReturnCardProps) {
  const itemCount = returnData.return_items?.length ?? 0;
  const credit = returnCardCredit(returnData, canViewPricing);

  return (
    <Card
      className="cursor-pointer hover:shadow-md transition-shadow"
      onClick={onClick}
      data-sasha-card="Return"
    >
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-sm">{returnData.return_number}</span>
          <ReturnStatusBadge status={returnData.status} />
        </div>

        <p className="text-xs text-muted-foreground line-clamp-1">
          {returnReasonLine(returnData)}
        </p>

        <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Package className="h-3.5 w-3.5" />
            {itemCount} item{itemCount !== 1 ? 's' : ''}
          </span>
          {returnData.pickup_date && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {format(new Date(returnData.pickup_date), 'MMM d')}
            </span>
          )}
          {returnData.urgency && returnData.urgency !== 'Standard' && (
            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${URGENCY_COLORS[returnData.urgency as UrgencyType] || ''}`}>
              {returnData.urgency}
            </Badge>
          )}
        </div>

        {credit && (
          <div className="text-xs font-medium text-state-approved-foreground">
            {credit.label}: ${credit.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
