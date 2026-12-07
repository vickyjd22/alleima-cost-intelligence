import Decimal from 'decimal.js';
import type { RateCard } from './types';

export interface HourlyRates { variable: number; fixed: number; total: number }

/**
 * Budgeted hourly rate of a direct cost centre (manual §7.6 and §9.1):
 *   rate = budgeted cost pool / budgeted charging hours
 * split into variable and fixed. Fixed includes cost received from service centres.
 */
export function hourlyRates(card: RateCard): HourlyRates {
  const hours = new Decimal(card.budgetHours);
  if (hours.lte(0)) return { variable: 0, fixed: 0, total: 0 };
  const variable = new Decimal(card.poolVariable).div(hours);
  const fixed = new Decimal(card.poolFixed).plus(card.allocatedInFixed).div(hours);
  return {
    variable: variable.toDecimalPlaces(4).toNumber(),
    fixed: fixed.toDecimalPlaces(4).toNumber(),
    total: variable.plus(fixed).toDecimalPlaces(4).toNumber(),
  };
}

/** Build a rate card whose derived hourly rates equal the given rates (used for slide data). */
export function cardFromRates(
  base: Pick<RateCard, 'costCentre' | 'name' | 'flow' | 'source'>, budgetHours: number, variableRate: number, fixedRate: number,
): RateCard {
  return {
    ...base, budgetHours,
    poolVariable: variableRate * budgetHours, poolFixed: fixedRate * budgetHours,
    allocatedInFixed: 0, version: 1,
  };
}
