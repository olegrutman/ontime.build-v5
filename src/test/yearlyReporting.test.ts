import { describe,it,expect } from 'vitest';
import { projectReportComparison,reportForecast,reportTotals,reportMonths,validReportRange,workOrderBaselineParts,workOrderAgreementDifference,reportKpiProjectValue,type ReportProject } from '@/lib/yearlyReporting';
const row:ReportProject={id:'a',name:'Job',approved_value:100000,pending_value:12000,billed:30000,costs:18000,collected:20000,paid:11000,equipment:2000,private_cost:3000,billed_to_date:70000,unpaid:10000,remaining:30000};
describe('yearly reporting rules',()=>{
 it('pending toggle changes only forecast, never income or profit',()=>{
  const off=reportTotals([row],false,false),on=reportTotals([row],false,true);
  expect(off.forecast).toBe(30000);expect(on.forecast).toBe(42000);
  expect(on.income).toBe(30000);expect(on.profit).toBe(12000);expect(on.pending).toBe(12000);
 });
 it('cash uses received and paid amounts, not billed income or recorded equipment invoices',()=>{
  const r=reportTotals([row],true,true);expect(r.income).toBe(20000);expect(r.costs).toBe(11000);expect(r.profit).toBe(9000);
 });
 it('unknown agreements stay unknown instead of invented zero backlog',()=>{
  expect(reportForecast({...row,remaining:null},true)).toBeNull();expect(reportTotals([{...row,remaining:null}],false,true).unknown).toBe(1);
 });
 it('sums each project without offsetting one project remaining against another',()=>{
  expect(reportTotals([row,{...row,id:'b',remaining:0}],false,false).remaining).toBe(30000);
 });
 it('fills missing months and uses each basis',()=>{
  expect(reportMonths('2026-01-01','2026-03-31',[{month:'2026-02',billed:100,costs:60,collected:80,paid:20}],true)).toEqual([
   {month:'2026-01',income:0,costs:0,profit:0},{month:'2026-02',income:80,costs:20,profit:60},{month:'2026-03',income:0,costs:0,profit:0}]);
 });
 it('rejects reversed, impossible and excessive date ranges',()=>{
  expect(validReportRange('2026-02-30','2026-03-01')).toBe(false);expect(validReportRange('2026-12-31','2026-01-01')).toBe(false);
  expect(validReportRange('2000-01-01','2026-01-01')).toBe(false);expect(validReportRange('2026-01-01','2026-12-31')).toBe(true);
 });
});

describe('KPI project breakdown values', () => {
 it('uses the same billed and cash basis as each headline', () => {
  expect(reportKpiProjectValue(row,'income',false,false)).toBe(30000);
  expect(reportKpiProjectValue(row,'costs',false,false)).toBe(18000);
  expect(reportKpiProjectValue(row,'profit',false,false)).toBe(12000);
  expect(reportKpiProjectValue(row,'income',true,false)).toBe(20000);
  expect(reportKpiProjectValue(row,'costs',true,false)).toBe(11000);
  expect(reportKpiProjectValue(row,'profit',true,false)).toBe(9000);
 });
 it('shows per-project unbilled work with the same pending and unknown rules as the headline', () => {
  expect(reportKpiProjectValue(row,'unbilled',false,false)).toBe(30000);
  expect(reportKpiProjectValue(row,'unbilled',false,true)).toBe(42000);
  expect(reportKpiProjectValue({...row,remaining:null},'unbilled',false,true)).toBeNull();
  const rows=[row,{...row,id:'b',billed:10000,costs:4000,collected:7000,paid:3000,remaining:5000,pending_value:2000}];
  for(const metric of ['income','costs','profit','unbilled'] as const){
   const displayed=rows.reduce((sum,r)=>sum+(reportKpiProjectValue(r,metric,false,true)??0),0);
   const totals=reportTotals(rows,false,true);
   const expected=metric==='income'?totals.income:metric==='costs'?totals.costs:metric==='profit'?totals.profit:totals.forecast;
   expect(displayed).toBe(expected);
  }
 });
});

describe('original plan comparisons', () => {
 const planned = {...row, original_value:100000, original_cost:60000};
 it('calculates original potential profit and signed billed variances', () => {
  expect(projectReportComparison(planned,false).map(r=>[r.original,r.actual,r.variance])).toEqual([[100000,30000,-70000],[60000,18000,-42000],[40000,12000,-28000]]);
 });
 it('switches actuals and variances to cash without changing the plan', () => {
  expect(projectReportComparison(planned,true).map(r=>[r.original,r.actual,r.variance])).toEqual([[100000,20000,-80000],[60000,11000,-49000],[40000,9000,-31000]]);
 });
 it('preserves missing cost and profit baselines instead of inventing zero budgets', () => {
  const r=projectReportComparison({...planned,original_cost:null},false);
  expect(r[1]!.original).toBeNull();expect(r[1]!.variance).toBeNull();expect(r[2]!.original).toBeNull();expect(r[2]!.actual).toBe(12000);
 });
 it('preserves explicit zero originals and over-budget positive variances', () => {
  expect(projectReportComparison({...planned,original_value:0,original_cost:0},false).map(r=>r.variance)).toEqual([30000,18000,12000]);
 });
 it('pending forecast toggle never enters the original comparison',()=>{
  const original=projectReportComparison(planned,false);
  reportForecast(planned,true);
  expect(projectReportComparison(planned,false)).toEqual(original);
 });
 it('uses approved work orders as the plan on remodel projects and keeps fixed contract amounts apart',()=>{
  const wo={...planned,baseline_kind:'work_orders' as const,work_order_count:3,work_order_value:90000,work_order_cost:55000};
  const r=projectReportComparison(wo,false);
  expect(r.map(x=>x.originalLabel)).toEqual(['Approved work order value','Approved work order cost','Potential profit']);
  expect(r[2]!.original).toBe(40000);
  expect(workOrderBaselineParts(wo)).toEqual({count:3,value:90000,cost:55000,contractValue:10000,contractCost:5000});
  expect(projectReportComparison(planned,false)[0]!.originalLabel).toBe('Original contract value');
 });
});

describe('work order agreement reconciliation', () => {
 const wo:ReportProject={...row,baseline_kind:'work_orders',original_value:111701,work_order_value:111701,work_order_count:8,approved_value:116701};
 it('breaks down an agreement that is higher than its approved work orders',()=>{
  expect(workOrderAgreementDifference(wo)).toEqual({agreement:116701,orders:111701,fixed:0,expected:111701,difference:5000,direction:'higher'});
 });
 it('reports lower agreements including a zero-dollar agreement',()=>{
  expect(workOrderAgreementDifference({...wo,approved_value:106701})?.difference).toBe(-5000);
  expect(workOrderAgreementDifference({...wo,approved_value:0})?.direction).toBe('lower');
 });
 it('does not flag a reconciled agreement or a legitimate fixed starting amount',()=>{
  expect(workOrderAgreementDifference({...wo,approved_value:111701})).toBeNull();
  expect(workOrderAgreementDifference({...wo,original_value:116701})).toBeNull();
  expect(workOrderAgreementDifference({...wo,original_value:121701})?.fixed).toBe(10000);
 });
 it('compares exact cents while ignoring fractional-cent calculation noise',()=>{
  expect(workOrderAgreementDifference({...wo,approved_value:111701.0000001})).toBeNull();
  expect(workOrderAgreementDifference({...wo,approved_value:111701.01})?.difference).toBe(0.01);
 });
 it('never compares fixed-price projects or invents missing totals',()=>{
  expect(workOrderAgreementDifference({...wo,baseline_kind:'contract'})).toBeNull();
  for(const key of ['approved_value','original_value','work_order_value'] as const){
   expect(workOrderAgreementDifference({...wo,[key]:null})).toBeNull();
   expect(workOrderAgreementDifference({...wo,[key]:undefined})).toBeNull();
   expect(workOrderAgreementDifference({...wo,[key]:NaN})).toBeNull();
  }
 });
 it('does not use pending orders, selected-period results, or cash in reconciliation',()=>{
  expect(workOrderAgreementDifference({...wo,pending_value:5000,billed:116701,collected:116701,costs:1,remaining:0})).toEqual(workOrderAgreementDifference(wo));
 });
});
