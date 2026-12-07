import Decimal from 'decimal.js';
import type { StandardCostResult, Working } from './types';
import { f, r2, working } from './working';

/**
 * Margin waterfall (manual §19.1):
 *   Net Sales Realization -> less RM -> less Conversion -> less Quality/Testing -> less Packing
 *   -> less S&D/Logistics -> Order Contribution / Margin
 */
export interface WaterfallStep { key: string; label: string; amount: number; running: number }
export interface Waterfall { steps: WaterfallStep[]; nsr: number; contribution: number; marginPct: number; working: Working }

export function waterfall(std: StandardCostResult, netWeightKg: number, nsr: number, sdPerKg: number): Waterfall {
  const kg = new Decimal(netWeightKg);
  const byClass = (cls: 'conversion' | 'quality' | 'packing'): Decimal =>
    std.conversion.ops.filter((o) => o.op.costClass === cls).reduce((s, o) => s.plus(o.total), new Decimal(0)).mul(kg);
  const rm = new Decimal(std.material.total).mul(kg);
  const conv = byClass('conversion');
  const qual = byClass('quality');
  const pack = byClass('packing');
  const sd = new Decimal(sdPerKg).mul(kg);
  const lines: [string, string, Decimal][] = [
    ['nsr', 'Net sales realization', new Decimal(nsr)],
    ['rm', 'Less raw material (net of scrap credit)', rm.neg()],
    ['conv', 'Less conversion', conv.neg()],
    ['qual', 'Less quality / testing', qual.neg()],
    ['pack', 'Less packing', pack.neg()],
    ['sd', 'Less selling & distribution / logistics', sd.neg()],
  ];
  let run = new Decimal(0);
  const steps: WaterfallStep[] = lines.map(([key, label, amt]) => {
    run = run.plus(amt);
    return { key, label, amount: r2(amt), running: r2(run) };
  });
  steps.push({ key: 'margin', label: 'Order contribution / margin', amount: r2(run), running: r2(run) });
  const marginPct = new Decimal(nsr).gt(0) ? r2(run.div(nsr).mul(100)) : 0;
  return {
    steps, nsr: r2(nsr), contribution: r2(run), marginPct,
    working: working('margin', 'Order contribution', 'NSR - RM - conversion - quality - packing - S&D',
      `${f(r2(nsr))} - ${f(r2(rm))} - ${f(r2(conv))} - ${f(r2(qual))} - ${f(r2(pack))} - ${f(r2(sd))} = ${f(r2(run))}`,
      r2(run), 'currency', [{ name: 'Net weight kg', value: netWeightKg }, { name: 'Margin %', value: f(marginPct) }], 'Manual §19.1'),
  };
}
