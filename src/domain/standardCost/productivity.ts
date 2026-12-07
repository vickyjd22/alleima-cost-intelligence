import type { ProductivityTable } from './types';

export interface ProductivityLookup {
  kgPerHr: number;
  method: 'exact' | 'interpolated' | 'clamped' | 'flat' | 'none';
  note: string;
}

const EPS = 1e-9;

/** Index pair [lo, hi] bracketing x in a sorted axis, plus whether x was outside the axis. */
function bracket(axis: number[], x: number): { lo: number; hi: number; outside: boolean } {
  const n = axis.length;
  if (n === 0) return { lo: 0, hi: 0, outside: true };
  const first = axis[0]!;
  const last = axis[n - 1]!;
  if (x <= first) return { lo: 0, hi: 0, outside: x < first - EPS };
  if (x >= last) return { lo: n - 1, hi: n - 1, outside: x > last + EPS };
  for (let i = 0; i < n - 1; i++) {
    const a = axis[i]!;
    const b = axis[i + 1]!;
    if (x >= a - EPS && x <= b + EPS) return { lo: i, hi: i + 1, outside: false };
  }
  return { lo: n - 1, hi: n - 1, outside: true };
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Productivity (kg/h) of a direct cost centre for the incoming material size (slide 111):
 * rows = wall thickness, columns = outside dimension.
 *  - exact grid point -> that value
 *  - inside the grid  -> bilinear interpolation
 *  - outside the grid -> clamped to the nearest edge (flagged so the user can extend the table)
 *  - flat table       -> the single kg/h value
 */
export function lookupProductivity(table: ProductivityTable, od: number, wt: number): ProductivityLookup {
  if (table.kind === 'flat') {
    const v = table.flat ?? 0;
    return v > 0
      ? { kgPerHr: v, method: 'flat', note: `Flat productivity ${v} kg/h` }
      : { kgPerHr: 0, method: 'none', note: 'Productivity is zero or missing' };
  }
  if (!table.ods.length || !table.wts.length) return { kgPerHr: 0, method: 'none', note: 'Empty table' };
  const c = bracket(table.ods, od);
  const r = bracket(table.wts, wt);
  const at = (ri: number, ci: number): number => table.values[ri]?.[ci] ?? 0;
  const q11 = at(r.lo, c.lo);
  const q12 = at(r.lo, c.hi);
  const q21 = at(r.hi, c.lo);
  const q22 = at(r.hi, c.hi);
  if (q11 <= 0 || q12 <= 0 || q21 <= 0 || q22 <= 0) {
    return { kgPerHr: 0, method: 'none', note: 'A table cell around this size is blank or zero' };
  }
  const tc = c.hi === c.lo ? 0 : (od - table.ods[c.lo]!) / (table.ods[c.hi]! - table.ods[c.lo]!);
  const tr = r.hi === r.lo ? 0 : (wt - table.wts[r.lo]!) / (table.wts[r.hi]! - table.wts[r.lo]!);
  const value = lerp(lerp(q11, q12, tc), lerp(q21, q22, tc), tr);
  if (c.outside || r.outside) {
    return { kgPerHr: value, method: 'clamped', note: `OD ${od} / wall ${wt} is outside the table; nearest edge used` };
  }
  const onGrid = (tc === 0 || tc === 1) && (tr === 0 || tr === 1);
  const ci = tc === 1 ? c.hi : c.lo;
  const ri = tr === 1 ? r.hi : r.lo;
  return onGrid
    ? { kgPerHr: value, method: 'exact', note: `Table cell OD ${table.ods[ci]} x wall ${table.wts[ri]}` }
    : { kgPerHr: value, method: 'interpolated', note: `Interpolated between grid points around OD ${od} / wall ${wt}` };
}
