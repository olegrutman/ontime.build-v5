import { useParams, Navigate } from '@/lib/router-compat';
import { PickerShell } from '@/components/change-orders/picker-v3/PickerShell';

export default function COPickerV3Page() {
  const { id, coId } = useParams<{ id: string; coId: string }>();
  if (!id) return <Navigate to="/dashboard" replace />;
  return <PickerShell projectId={id} addToCoId={coId} />;
}
