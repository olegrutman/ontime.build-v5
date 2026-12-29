import { splitWorkDone } from '@/lib/invoiceLineText';

export { splitWorkDone };

export function InvoiceLineDescription({ text }: { text: string | null | undefined }) {
  const { main, note } = splitWorkDone(text);
  if (note === null) return <>{main}</>;
  return (
    <>
      <span className="font-semibold">{main}</span>{' '}
      <mark className="rounded bg-primary/15 px-1 text-foreground">Work done: {note}</mark>
    </>
  );
}
