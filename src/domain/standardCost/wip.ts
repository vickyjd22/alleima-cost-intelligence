import Decimal from 'decimal.js';
import type { StandardCostResult, Working } from './types';
import { f, r2, r4, working } from './working';

/**
 * WIP valuation (manual §13.1):
 *   WIP = direct RM + process conversion cost to date - applicable recoveries
 *
 * Standard stage valuation: a lot with `kg` physically at the stage after operation n equals
 * kg x 100 / k(n+1) kg of finished output, where k(n+1) is the kg-per-100 of the next operation
 * (100 after the last one). Each output-equivalent kg carries the gross material cost plus the
 * conversion cost of operations 1..n.
 */
export interface StageWip {
  seqDone: number;
  kg: number;
  outputEquivalentKg: number;
  materialValue: number;
  conversionValue: number;
  value: number;
  perKg: number;
  working: Working;
}

export function stageWip(std: StandardCostResult, seqDone: number, kg: number): StageWip {
  const opsAll = std.conversion.ops;
  const next = opsAll.find((o) => o.op.seq === seqDone + 1);
  const kNext = new Decimal(next ? next.op.kgPer100 : 100);
  const outEq = new Decimal(kg).mul(100).div(kNext);
  const cumConv = opsAll.filter((o) => o.op.seq <= seqDone).reduce((s, o) => s.plus(o.total), new Decimal(0));
  const material = outEq.mul(std.material.gross);
  const conv = outEq.mul(cumConv);
  const value = material.plus(conv);
  return {
    seqDone, kg: r2(kg), outputEquivalentKg: r2(outEq), materialValue: r2(material), conversionValue: r2(conv), value: r2(value),
    perKg: kg > 0 ? r4(value.div(kg)) : 0,
    working: working(
      `wip-${seqDone}`, `WIP after operation ${seqDone}`, 'kg x 100 / kg-per-100 of next op x (gross material + conversion of ops 1..n)',
      `${f(kg)} x 100 / ${kNext.toString()} = ${f(r2(outEq))} output-eq kg x (${f(std.material.gross)} + ${f(r4(cumConv))}) = ${f(r2(value))}`,
      r2(value), 'currency',
      [{ name: 'kg at stage', value: kg }, { name: 'Gross material per kg output', value: std.material.gross }, { name: 'Conversion to date per kg output', value: r4(cumConv) }],
      'Manual §13.1',
    ),
  };
}

export type AgeBucket = '0-30' | '31-60' | '61-90' | '>90';
export const ageBucket = (days: number): AgeBucket => (days <= 30 ? '0-30' : days <= 60 ? '31-60' : days <= 90 ? '61-90' : '>90');

/** Age WIP from the last confirmed production movement (manual §13.3). */
export function ageDays(lastMovementIso: string, periodEndIso: string): number {
  const ms = new Date(periodEndIso).getTime() - new Date(lastMovementIso).getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}
