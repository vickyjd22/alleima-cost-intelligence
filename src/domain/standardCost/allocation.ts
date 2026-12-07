import Decimal from 'decimal.js';
import type { AllocationPool } from '../model';
import { r2 } from './working';

/**
 * Service cost centre allocation by causal driver (manual §15.2, §16.4, Annexure J).
 * Largest-remainder rounding makes the allocated total equal the pool exactly, so the control
 * check "total pool vs allocated" (§15.3) can be demonstrated, and a manual override that breaks
 * the balance is caught by the gate (validation rule V007).
 */
export interface AllocRow { costCentre: string; quantity: number; sharePct: number; amount: number }
export interface AllocResult { poolId: string; rows: AllocRow[]; allocated: number; difference: number; balanced: boolean }

export function allocatePool(pool: AllocationPool, overrides: Record<string, number> = {}): AllocResult {
  const entries = Object.entries(pool.quantities).filter(([, q]) => q > 0);
  const total = entries.reduce((s, [, q]) => s.plus(q), new Decimal(0));
  if (total.lte(0)) return { poolId: pool.id, rows: [], allocated: 0, difference: r2(pool.amount), balanced: false };
  const cents = new Decimal(pool.amount).mul(100).round().toNumber();
  const raw = entries.map(([cc, q]) => {
    const exact = new Decimal(q).div(total).mul(cents);
    return { cc, q, floor: exact.floor().toNumber(), rem: exact.minus(exact.floor()).toNumber() };
  });
  let left = cents - raw.reduce((s, r) => s + r.floor, 0);
  const order = [...raw].sort((a, b) => b.rem - a.rem);
  for (const r of order) { if (left <= 0) break; r.floor += 1; left -= 1; }
  const rows: AllocRow[] = raw.map((r) => {
    const base = r.floor / 100;
    const ov = overrides[`${pool.id}:${r.cc}`];
    return { costCentre: r.cc, quantity: r.q, sharePct: r2(new Decimal(r.q).div(total).mul(100)), amount: ov !== undefined ? ov : base };
  });
  const allocated = rows.reduce((s, r) => s.plus(r.amount), new Decimal(0));
  const diff = new Decimal(pool.amount).minus(allocated);
  return { poolId: pool.id, rows, allocated: r2(allocated), difference: r2(diff), balanced: diff.abs().lt(0.005) };
}

export function allocationGate(pools: AllocationPool[], results: AllocResult[]): { eligible: number; allocated: number; difference: number; balanced: boolean } {
  const allocated = results.reduce((s, r) => s.plus(r.allocated), new Decimal(0));
  const eligible = pools.reduce((s, p) => s.plus(p.amount), new Decimal(0));
  const diff = eligible.minus(allocated);
  return { eligible: r2(eligible), allocated: r2(allocated), difference: r2(diff), balanced: diff.abs().lt(0.005) };
}
