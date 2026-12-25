import {describe,it,expect} from 'vitest';
import {remainingPotentialProfit,remainingProfitTotal,validRemainingCost,type ReportProject} from '@/lib/yearlyReporting';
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
});
