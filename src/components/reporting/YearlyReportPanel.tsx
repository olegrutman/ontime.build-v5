import { useSearchParams } from '@/lib/router-compat';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RefreshCw, BarChart3 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useYearlyReport } from '@/hooks/useYearlyReport';
import { reportMonths, validReportRange } from '@/lib/yearlyReporting';
import { REPORT_ACCESS, REPORT_BREAKDOWN_NOTE, REPORT_EMPTY, REPORT_HOW_TO_READ, REPORT_PENDING_SWITCH, REPORT_PERIOD_PROBLEM, reportKpiCards, reportMoney, reportStrip } from '@/lib/yearlyReportView';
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
 const strip=reportStrip(query.data?.projects || [],cash,pending);
 const months=valid?reportMonths(start,end,query.data?.monthly || [],cash):[];
 const money=reportMoney;
 if(loading) return <Skeleton className="h-64 w-full" />;
 if(!allowed) return <Card><CardContent className="p-6"><h2 className="text-xl">{REPORT_ACCESS.title}</h2><p className="text-sm text-muted-foreground mt-2">{REPORT_ACCESS.text}</p></CardContent></Card>;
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
   <div className="flex items-start gap-3 border-t pt-4"><Switch id="include-pending" checked={pending} onCheckedChange={v=>update({pending:v?'1':'0'})} /><div><Label htmlFor="include-pending">{REPORT_PENDING_SWITCH.label}</Label><p className="text-xs text-muted-foreground mt-1">{REPORT_PENDING_SWITCH.detail}</p></div></div>
   {!valid && <p role="alert" className="text-sm text-destructive">{REPORT_PERIOD_PROBLEM}</p>}
  </CardContent></Card>
  {query.isError && <Card><CardContent className="p-4"><p role="alert" className="text-sm text-destructive">The report could not be loaded. {query.error.message}</p><Button variant="outline" className="mt-3" onClick={()=>query.refetch()}>Try again</Button></CardContent></Card>}
  {query.isLoading && valid && <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">{[1,2,3,4].map(i=><Skeleton key={i} className="h-40" />)}</div>}
  {query.data && valid && !query.isError && <>
   <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-5">
    {reportKpiCards(query.data.projects,cash,pending).map(card=><KPICard key={card.metric} label={card.label} value={card.value} isText textValue={card.text} subtitle={card.subtitle} suffix={card.suffix}>
     <ReportKpiBreakdown projects={query.data.projects} metric={card.metric} cash={cash} pending={pending} search={params.toString()} orgId={org?.id} end={end} />
    </KPICard>)}
   </div>
   <Card><CardContent className="p-4 grid gap-4 sm:grid-cols-3">{strip.map(item=><div key={item.key}><p className="text-xs text-muted-foreground">{item.label}</p><p className="font-mono text-lg" data-testid={item.key==='unpaid'?undefined:`report-${item.key}`}>{money(item.value)}</p></div>)}</CardContent></Card>
   {query.data.projects.length===0 ? <Card><CardContent className="p-6 text-sm text-muted-foreground">{REPORT_EMPTY}</CardContent></Card> : <>
    <Card><CardHeader><CardTitle className="flex gap-2 items-center"><BarChart3 className="h-5 w-5" />{cash?'Monthly confirmed cash':'Monthly billing & recorded costs'}</CardTitle></CardHeader><CardContent><div className="h-64 w-full min-w-0" role="img" aria-label="Monthly income and costs chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={months} margin={{left:0,right:8}}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="month" tickFormatter={v=>v.slice(5)} fontSize={12} /><YAxis width={58} fontSize={12} tickFormatter={v=>`$${Math.round(v/1000)}k`} /><Tooltip formatter={(v:number)=>formatCurrency(v)} /><Legend /><Bar isAnimationActive={false} dataKey="income" name={cash?'Collected':'Billed'} fill="hsl(var(--type-sov))" radius={[4,4,0,0]} /><Bar isAnimationActive={false} dataKey="costs" name={cash?'Paid out':'Recorded costs'} fill="hsl(var(--primary))" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div></CardContent></Card>
    <Card><CardHeader><CardTitle>Project breakdown</CardTitle><p className="text-sm text-muted-foreground">{REPORT_BREAKDOWN_NOTE}</p></CardHeader><CardContent className="space-y-4">
     {query.data.projects.map(r=><ProjectReportBreakdown key={`${r.id}-${end}`} row={r} cash={cash} pending={pending} search={params.toString()} orgId={org?.id} end={end} />)}
    </CardContent></Card>
   </>}
   <Card><CardHeader><CardTitle>How to read this report</CardTitle></CardHeader><CardContent className="text-sm text-muted-foreground space-y-2">
    {REPORT_HOW_TO_READ.map(text=><p key={text}>{text}</p>)}
   </CardContent></Card>
  </>}
 </div>;
}
