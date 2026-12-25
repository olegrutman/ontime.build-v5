import {describe,it,expect} from 'vitest';
import {applyFinishingCosts,finishingCostLines,remainingPotentialProfit,remainingProfitTotal,remainingProfitGap,pickRemainingEstimate,validRemainingCost,type ReportProject} from '@/lib/yearlyReporting';
const row = {remaining:100000,remaining_cost:70000,pending_value:20000,pending_cost:12000} as ReportProject;
describe('remaining potential profit',()=>{
 it('subtracts finishing costs from unbilled revenue',()=>expect(remainingPotentialProfit(row,false)).toBe(30000));
 it('includes both pending revenue and pending costs only when requested',()=>expect(remainingPotentialProfit(row,true)).toBe(38000));
 it('does not invent missing finishing costs',()=>expect(remainingPotentialProfit({...row,remaining_cost:null},false)).toBeNull());
 it('requires pending costs when there are pending proposals',()=>expect(remainingPotentialProfit({...row,pending_cost:null},true)).toBeNull());
 it('ignores missing pending costs when toggle is off',()=>expect(remainingPotentialProfit({...row,pending_cost:null},false)).toBe(30000));
 it('needs no pending estimate when no pending work exists',()=>expect(remainingPotentialProfit({...row,pending_value:0,pending_cost:null},true)).toBe(30000));
 it('keeps forecast losses visible',()=>expect(remainingPotentialProfit({...row,remaining_cost:120000},false)).toBe(-20000));
 it('excludes unknowns explicitly from the known total',()=>expect(remainingProfitTotal([row,{...row,remaining:null}],false)).toEqual({value:30000,unknown:1}));
 it('uses exact cents',()=>expect(remainingPotentialProfit({...row,remaining:1234.56,remaining_cost:234.55},false)).toBe(1000.01));
 it('validates nonnegative currency without treating empty as zero',()=>{expect(validRemainingCost('')).toBe(false);expect(validRemainingCost('-1')).toBe(false);expect(validRemainingCost('0')).toBe(true);expect(validRemainingCost('12.345')).toBe(false);});
 it('names what is missing',()=>{expect(remainingProfitGap({...row,remaining:null},false)).toBe('revenue');expect(remainingProfitGap({...row,remaining_cost:null},false)).toBe('cost');expect(remainingProfitGap({...row,pending_cost:null},true)).toBe('pending-cost');expect(remainingProfitGap(row,true)).toBeNull();});
 it('shows zero when nothing is left to bill and no estimate exists',()=>expect(remainingPotentialProfit({...row,remaining:0,remaining_cost:null},false)).toBe(0));
 it('still uses a saved estimate when nothing is left to bill',()=>expect(remainingPotentialProfit({...row,remaining:0,remaining_cost:500},false)).toBe(-500));
 it('keeps the latest estimate at or before the report end date',()=>expect(pickRemainingEstimate([{as_of_date:'2026-06-30'},{as_of_date:'2026-12-31'},{as_of_date:'2027-03-31'}],'2027-01-15')?.as_of_date).toBe('2026-12-31'));
 it('falls back to the earliest later estimate',()=>expect(pickRemainingEstimate([{as_of_date:'2026-12-31'},{as_of_date:'2027-03-31'}],'2026-06-30')?.as_of_date).toBe('2026-12-31'));
 it('has no estimate when none was saved',()=>expect(pickRemainingEstimate([],'2026-12-31')).toBeNull());
 it('calculates remaining profit from recorded finishing costs without a saved number',()=>{
  const r=applyFinishingCosts({...row,remaining:146200.01,remaining_cost:null,auto_remaining_cost:79501,auto_pending_cost:0},null);
  expect(r.remaining_cost_source).toBe('calculated');expect(remainingPotentialProfit(r,false)).toBe(66699.01);
 });
 it('treats a project with no material estimate as zero material cost, not as missing',()=>{
  const parts={labor:60000,materials:0,other:0,basis:'agreements' as const};
  const r=applyFinishingCosts({...row,remaining:100000,auto_remaining_cost:60000,auto_cost_parts:parts},null);
  expect(remainingProfitGap(r,false)).toBeNull();expect(remainingPotentialProfit(r,false)).toBe(40000);
  expect(finishingCostLines(parts).map(l=>l.value)).toEqual([60000,0,0]);
 });
 it("lets the company's own saved number replace the calculation",()=>{
  const r=applyFinishingCosts({...row,auto_remaining_cost:79501},{remaining_cost:70000,pending_cost:null,as_of_date:'2026-12-31'});
  expect(r.remaining_cost).toBe(70000);expect(r.remaining_cost_source).toBe('saved');expect(r.remaining_cost_as_of).toBe('2026-12-31');
 });
 it('uses calculated pending-order costs unless the company saved its own',()=>{
  expect(applyFinishingCosts({...row,auto_remaining_cost:1,auto_pending_cost:5000},null).pending_cost).toBe(5000);
  expect(applyFinishingCosts({...row,auto_pending_cost:5000},{remaining_cost:1,pending_cost:12000,as_of_date:'2026-12-31'}).pending_cost).toBe(12000);
 });
 it('still names the gap when nothing on record can support a calculation',()=>{
  const r=applyFinishingCosts({...row,auto_remaining_cost:null},null);
  expect(r.remaining_cost).toBeNull();expect(r.remaining_cost_source).toBeNull();expect(remainingProfitGap(r,false)).toBe('cost');
 });
});
