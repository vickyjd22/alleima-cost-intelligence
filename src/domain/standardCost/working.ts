import Decimal from 'decimal.js';
import type { Working, WorkingInput } from './types';

/** Round to 4 dp for stored results (display layers round to 2 dp). */
export const r4 = (d: Decimal | number): number => new Decimal(d).toDecimalPlaces(4).toNumber();
export const r2 = (d: Decimal | number): number => new Decimal(d).toDecimalPlaces(2).toNumber();

/** Compact number formatting used in formula text. */
export const f = (n: number, dp = 2): string => {
  if (!Number.isFinite(n)) return String(n);
  const s = new Decimal(n).toDecimalPlaces(dp).toString();
  return s;
};

export function working(
  id: string, label: string, formula: string, substituted: string, value: number, unit: string,
  inputs: WorkingInput[], source: string,
): Working {
  return { id, label, formula, substituted, value: r4(value), unit, inputs, source };
}
