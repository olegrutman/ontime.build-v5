import { useSearchParams } from '@/lib/router-compat';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RefreshCw, BarChart3 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useYearlyReport } from '@/hooks/useYearlyReport';
import { reportTotals, reportMonths, validReportRange, remainingProfitTotal, type ReportKpiMetric } from '@/lib/yearlyReporting';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { KPICard } from '@/components/ui/kpi-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ProjectReportBreakdown } from './ProjectReportBreakdown';
import { ReportKpiBreakdown } from './ReportKpiBreakdown';

export function YearlyReportPanel({ projectId }: {projectId?:string | undefined}) {
 const { userOrgRoles,permissions,loading }=useAuth();
 const org=userOrgRoles[0]?.organization;
 const [params,setParams]=useSearchParams();
 const now=new Date().getFullYear();
 const start=params.get('start') || `${now}-01-01`, end=params.get('end') || `${now}-12-31`;
 const cash=params.get('basis')==='cash', pending=params.get('pending')==='1';
 const valid=validReportRange(start,end);
 const allowed=!!permissions?.canViewRates;
 const query=useYearlyReport(org?.id,start,end,projectId,allowed);
 const update=(values:Record<string,string>)=>setParams(previous=>{const next=new URLSearchParams(previous);Object.entries(values).forEach(([k,v])=>next.set(k,v));return next;});
 const year=start.slice(0,4);
 const selectedYear=start===`${year}-01-01` && end===`${year}-12-31` && params.get('period')!=='custom' ? year : 'custom';
 const years=[...new Set([now+1,...Array.from({length:10},(_,i)=>now-i),Number(year)])].filter(n=>n>=1900 && n<=2200).sort((a,b)=>b-a);
 const totals=reportTotals(query.data?.projects || [],cash,pending);
 const remainingProfit=remainingProfitTotal(query.data?.projects || [],pending);
 const months=valid?reportMonths(start,end,query.data?.monthly || [],cash):[];
 const money=(n:number|null)=>n===null?'Not recorded':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
 if(loading) return <Skeleton className="h-64 w-full" />;
 if(!allowed) return <Card><CardContent className="p-6"><h2 className="text-xl">Financial reporting access required</h2><p className="text-sm text-muted-foreground mt-2">Your company administrator can grant permission to view financials.</p></CardContent></Card>;
 return <div className="space-y-5 min-w-0" data-testid="yearly-report">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{org?.name} · {projectId?'Project report':'Company report'}</p><h1 className="text-3xl mt-1">Yearly reporting</h1><p className="text-sm text-muted-foreground mt-1">What you billed, what you collected, and the work still left to bill.</p></div>
   <Button variant="outline" onClick={()=>query.refetch()} disabled={query.isFetching || !valid} className="gap-2"><RefreshCw className={`h-4 w-4 ${query.isFetching?'animate-spin':''}`} />Refresh report</Button>
  </div>
  <Card><CardContent className="p-4 space-y-4">
   <div className="flex flex-wrap gap-4 items-end">
    <div className="w-40"><Label htmlFor="report-year">Reporting year</Label><Select value={selectedYear} onValueChange={v=>v==='custom'?update({period:'custom'}):update({start:`${v}-01-01`,end:`${v}-12-31`,period:'year'})}><SelectTrigger id="report-year" className="mt-1"><SelectValue /></SelectTrigger><SelectContent>{years.map(y=><SelectItem key={y} value={String(y)}>{y}</SelectItem>)}<SelectItem value="custom">Custom dates</SelectItem></SelectContent></Select></div>
    <div className="flex-1 min-w-[130px]"><Label htmlFor="report-start">Start date</Label><Input id="report-start" type="date" value={start} onChange={e=>update({start:e.target.value,period:'custom'})} className="mt-1" /></div>
    <div className="flex-1 min-w-[130px]"><Label htmlFor="report-end">End date</Label><Input id="report-end" type="date" value={end} onChange={e=>update({end:e.target.value,period:'custom'})} className="mt-1" /></div>
    <div className="flex gap-1 rounded-xl bg-muted p-1" role="group" aria-label="Reporting basis"><Button variant={cash?'ghost':'default'} size="sm" aria-pressed={!cash} onClick={()=>update({basis:'billed'})}>Billed</Button><Button variant={cash?'default':'ghost'} size="sm" aria-pressed={cash} onClick={()=>update({basis:'cash'})}>Cash</Button></div>
   </div>
   <div className="flex items-start gap-3 border-t pt-4"><Switch id="include-pending" checked={pending} onCheckedChange={v=>update({pending:v?'1':'0'})} /><div><Label htmlFor="include-pending">Include pending orders in forecast</Label><p className="text-xs text-muted-foreground mt-1">Optional, unapproved work. This never changes billed income, cash or profit.</p></div></div>
   {!valid && <p role="alert" className="text-sm text-destructive">Choose valid start and end dates, in order, no more than ten years apart.</p>}
  </CardContent></Card>
  {query.isError && <Card><CardContent className="p-4"><p role="alert" className="text-sm text-destructive">The report could not be loaded. {query.error.message}</p><Button variant="outline" className="mt-3" onClick={()=>query.refetch()}>Try again</Button></CardContent></Card>}
  {query.isLoading && valid && <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">{[1,2,3,4].map(i=><Skeleton key={i} className="h-40" />)}</div>}
  {query.data && valid && !query.isError && <>
   <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-5">
    {([
     {metric:'income' as ReportKpiMetric,label:cash?'Collected in period':'Billed in period',value:totals.income,subtitle:cash?'Confirmed receipts, using payment dates':'Approved invoices, using approval dates'},
     {metric:'costs' as ReportKpiMetric,label:cash?'Paid out in period':'Recorded costs in period',value:totals.costs,subtitle:cash?'Confirmed invoice payments only':'Approved received invoices + private expense entries'},
     {metric:'profit' as ReportKpiMetric,label:cash?'Cash balance in period':'Recorded profit in period',value:totals.profit,subtitle:cash?'Collected minus confirmed payments':'Billed minus recorded costs; not a tax statement'},
     {metric:'unbilled' as ReportKpiMetric,label:'Remaining to bill',value:totals.forecast,subtitle:pending?'Known remaining work + pending proposals':'Known approved value minus billed through end date',suffix:totals.unknown?`${totals.unknown} project${totals.unknown===1?'':'s'} missing agreement value`:undefined},
     {metric:'remaining-profit' as ReportKpiMetric,label:'Remaining potential profit',value:remainingProfit.value,subtitle:pending?'Unbilled + pending revenue minus their calculated finishing costs':'Unbilled approved revenue minus finishing costs calculated from your records',suffix:remainingProfit.unknown?`${remainingProfit.unknown} of ${query.data.projects.length} project${query.data.projects.length===1?'':'s'} could not be calculated · open to see why`:undefined},
    ]).map(card=><KPICard key={card.metric} label={card.label} value={card.value} isText textValue={card.metric==='remaining-profit' && remainingProfit.unknown ? (remainingProfit.unknown===query.data.projects.length ? 'Not calculated yet' : `${money(card.value)} · known`) : money(card.value)} subtitle={card.subtitle} suffix={card.suffix}>
     <ReportKpiBreakdown projects={query.data.projects} metric={card.metric} cash={cash} pending={pending} search={params.toString()} orgId={org?.id} end={end} />
    </KPICard>)}
   </div>
   <Card><CardContent className="p-4 grid gap-4 sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">Collected in period</p><p className="font-mono text-lg" data-testid="report-collected">{money(totals.collected)}</p></div><div><p className="text-xs text-muted-foreground">Billed but uncollected through end date</p><p className="font-mono text-lg">{money(totals.unpaid)}</p></div><div><p className="text-xs text-muted-foreground">Pending proposals · not approved</p><p className="font-mono text-lg" data-testid="report-pending">{money(totals.pending)}</p></div></CardContent></Card>
   {query.data.projects.length===0 ? <Card><CardContent className="p-6 text-sm text-muted-foreground">No accessible company projects to report. Practice projects are excluded.</CardContent></Card> : <>
    <Card><CardHeader><CardTitle className="flex gap-2 items-center"><BarChart3 className="h-5 w-5" />{cash?'Monthly confirmed cash':'Monthly billing & recorded costs'}</CardTitle></CardHeader><CardContent><div className="h-64 w-full min-w-0" role="img" aria-label="Monthly income and costs chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={months} margin={{left:0,right:8}}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="month" tickFormatter={v=>v.slice(5)} fontSize={12} /><YAxis width={58} fontSize={12} tickFormatter={v=>`$${Math.round(v/1000)}k`} /><Tooltip formatter={(v:number)=>formatCurrency(v)} /><Legend /><Bar isAnimationActive={false} dataKey="income" name={cash?'Collected':'Billed'} fill="hsl(var(--type-sov))" radius={[4,4,0,0]} /><Bar isAnimationActive={false} dataKey="costs" name={cash?'Paid out':'Recorded costs'} fill="hsl(var(--primary))" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div></CardContent></Card>
    <Card><CardHeader><CardTitle>Project breakdown</CardTitle><p className="text-sm text-muted-foreground">Period results and unbilled work are shown up front. Open View details for the original-plan comparison and variances.</p></CardHeader><CardContent className="space-y-4">
     {query.data.projects.map(r=><ProjectReportBreakdown key={`${r.id}-${end}`} row={r} cash={cash} pending={pending} search={params.toString()} orgId={org?.id} end={end} />)}
    </CardContent></Card>
   </>}
   <Card><CardHeader><CardTitle>How to read this report</CardTitle></CardHeader><CardContent className="text-sm text-muted-foreground space-y-2">
    <p>Billed uses approved/paid invoices dated by approval, including tax. Drafts, rejected invoices and pending orders do not count as earned money. General Contractor income uses the owner billing ledger, never subcontractor bills as income.</p>
    <p>Cash uses confirmed received payments and owner collections dated within your range. Private costs, including equipment invoices, have no payment confirmation date and are excluded from Cash; they are included in recorded costs on Billed. Do not log an approved received invoice again as a private expense.</p>
    <p>Remaining to bill is unbilled work, not unpaid invoices, profit or guaranteed work scheduled for next year. It uses current agreement values and current pending proposals, less billing through your end date. Older periods are not historical contract snapshots. Missing agreement values stay “Not recorded” and are excluded from the known total.</p>
    <p>Recorded costs are not a complete forecast of future spending. This report is an operational view, not a certified financial or tax statement.</p>
    <p>Remaining potential profit is a forecast, not earned income or cash. Finishing costs are calculated from what is already saved: amounts crews and subcontractors are still owed under agreements and approved orders but have not billed, material estimates and placed orders not yet billed, and material or equipment lines on unfinished orders. A project with no material estimate or order has $0 material cost. A Crew’s finishing costs come from its private job budget minus spending. Bills you have already approved are recorded costs and are not counted again. The calculation cannot foresee overruns or work nobody has entered, so you can replace it with your own number on any project; that number stays in use across date ranges until you remove it. Billed/Cash does not change this forecast.</p>
   </CardContent></Card>
  </>}
 </div>;
}
