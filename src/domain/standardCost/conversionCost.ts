import Decimal from 'decimal.js';
import type { ConversionResult, OpResult, ProductivityTable, RateCard, RoutingOp, Warning } from './types';
import { lookupProductivity } from './productivity';
import { hourlyRates } from './rates';
import { f, r4, working } from './working';

const SRC = 'Slide 115 · Conversion cost calculation; Slide 111 · Productivity tables; Manual §7.6, §15.1';

/**
 * Conversion cost per kg of finished output, per operation (slide 115):
 *   cost per kg = (hourly rate / productivity kg per hour) x (kg of material at the op per 100 kg output / 100)
 * Variable and fixed are calculated separately. Weighing steps carry quantity but no charge.
 */
export function conversionCost(
  ops: RoutingOp[],
  tables: Record<string, ProductivityTable>,
  cards: Record<string, RateCard>,
  warnings: Warning[] = [],
): ConversionResult {
  const results: OpResult[] = [];
  let prevKg = Number.POSITIVE_INFINITY;
  for (const op of ops) {
    if (op.kgPer100 < 100) warnings.push({ level: 'error', code: 'ROUTE-01', message: `Op ${op.seq} ${op.name}: kg per 100 output is ${op.kgPer100} (< 100), i.e. yield above 100%.` });
    if (op.kgPer100 > prevKg) warnings.push({ level: 'warn', code: 'ROUTE-02', message: `Op ${op.seq} ${op.name}: material quantity rises from the previous step; yield should step down along the route.` });
    prevKg = op.kgPer100;

    const factor = new Decimal(op.kgPer100).div(100);
    if (!op.charged) {
      results.push({
        op, productivity: 0, method: 'none', hourlyVariable: 0, hourlyFixed: 0,
        variable: 0, fixed: 0, total: 0, hoursPerKgOutput: 0,
        working: working(`op-${op.seq}`, `${op.seq} ${op.name} (CC ${op.costCentre})`, 'weighing step: no hourly charge', '0', 0, 'per kg output',
          [{ name: 'kg per 100 kg output', value: op.kgPer100 }], SRC),
      });
      continue;
    }
    const table = tables[op.tableId];
    const card = cards[op.costCentre];
    if (!table) warnings.push({ level: 'error', code: 'PROD-01', message: `Op ${op.seq} ${op.name}: productivity table ${op.tableId} not found.` });
    if (!card) warnings.push({ level: 'error', code: 'RATE-01', message: `Op ${op.seq} ${op.name}: no rate card for cost centre ${op.costCentre}.` });
    const lookup = table ? lookupProductivity(table, op.od, op.idt) : { kgPerHr: 0, method: 'none' as const, note: 'no table' };
    if (table && lookup.kgPerHr <= 0) warnings.push({ level: 'error', code: 'PROD-02', message: `Op ${op.seq} ${op.name}: productivity is zero or missing (${lookup.note}); cost per kg cannot be calculated.` });
    if (lookup.method === 'clamped') warnings.push({ level: 'warn', code: 'PROD-03', message: `Op ${op.seq} ${op.name}: ${lookup.note}.` });
    const rate = card ? hourlyRates(card) : { variable: 0, fixed: 0, total: 0 };
    const prod = new Decimal(lookup.kgPerHr);
    const v = prod.gt(0) ? new Decimal(rate.variable).div(prod).mul(factor) : new Decimal(0);
    const fx = prod.gt(0) ? new Decimal(rate.fixed).div(prod).mul(factor) : new Decimal(0);
    results.push({
      op, productivity: lookup.kgPerHr, method: lookup.method, hourlyVariable: rate.variable, hourlyFixed: rate.fixed,
      variable: r4(v), fixed: r4(fx), total: r4(v.plus(fx)),
      hoursPerKgOutput: prod.gt(0) ? r4(factor.div(prod)) : 0,
      working: working(
        `op-${op.seq}`, `${op.seq} ${op.name} (CC ${op.costCentre})`,
        '(hourly rate / productivity kg per h) x (kg per 100 kg output / 100)',
        `variable ${f(rate.variable)} / ${f(lookup.kgPerHr)} x ${f(op.kgPer100)}/100 = ${f(r4(v))}; fixed ${f(rate.fixed)} / ${f(lookup.kgPerHr)} x ${f(op.kgPer100)}/100 = ${f(r4(fx))}`,
        r4(v.plus(fx)), 'per kg output',
        [
          { name: 'Variable cost per hour', value: rate.variable },
          { name: 'Fixed cost per hour', value: rate.fixed },
          { name: 'Productivity (kg/h)', value: `${f(lookup.kgPerHr)} · ${lookup.note}` },
          { name: 'kg per 100 kg output', value: op.kgPer100 },
          { name: 'Incoming size (OD / ID-T)', value: `${op.od} / ${op.idt}` },
        ],
        SRC,
      ),
    });
  }
  const sum = (k: 'variable' | 'fixed' | 'total'): number =>
    r4(results.reduce((s, r) => s.plus(r[k]), new Decimal(0)));
  return { ops: results, variable: sum('variable'), fixed: sum('fixed'), total: sum('total') };
}
