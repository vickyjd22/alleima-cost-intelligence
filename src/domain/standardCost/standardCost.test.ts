import { describe, expect, it } from 'vitest';
import { PRODUCTS, ROUTINGS, PRODUCTIVITY_TABLES, RATE_CARDS } from '../../data/alleima/masters';
import { computeStd, type Masters } from '../../store/helpers';
import { standardCost, hasErrors } from './standardCost';
import { lookupProductivity } from './productivity';
import { hourlyRates, cardFromRates } from './rates';
import { actualCost } from './actualCost';
import { stageWip } from './wip';
import { allocatePool, allocationGate } from './allocation';
import { waterfall } from './profitability';
import type { ProductivityTable } from './types';

const masters = (): Masters => ({
  products: PRODUCTS.map((p) => ({ ...p })),
  routings: ROUTINGS.map((r) => JSON.parse(JSON.stringify(r)) as typeof r),
  tables: Object.fromEntries(PRODUCTIVITY_TABLES.map((t) => [t.id, JSON.parse(JSON.stringify(t)) as typeof t])),
  cards: Object.fromEntries(RATE_CARDS.map((c) => [c.costCentre, { ...c }])),
});
const near = (a: number, b: number, tol = 0.02): void => { expect(Math.abs(a - b)).toBeLessThanOrEqual(tol); };

describe('slide 115 golden example (product 4156768, alloy 2RE10)', () => {
  const { result } = computeStd(masters(), '4156768');

  it('material cost: 28.20 x 1.28 = 36.10, scrap 11.70 x 0.24 = -2.81, net 33.29, yield 78%', () => {
    const [ing, scrap] = result.material.lines;
    near(ing!.totalCost, 36.1, 0.005);
    near(scrap!.totalCost, -2.81, 0.005);
    near(result.material.total, 33.29, 0.005);
    near(result.material.gross, 36.1, 0.005);
    near(result.totalYieldPct, 78, 0.2);
  });

  it('conversion cost of operations matches the slide', () => {
    const op = (n: string, nth = 0): { variable: number; fixed: number; total: number } => result.conversion.ops.filter((o) => o.op.name === n)[nth]!;
    near(op('Cutting').variable, 1.24, 0.005);
    near(op('Cutting').fixed, 0.81, 0.005);
    near(op('Drilling').variable, 3.26, 0.005);
    near(op('Drilling').fixed, 1.78, 0.005);
    near(op('Grinding').variable, 0.36, 0.006);
    near(op('Extrusion').variable, 7.66, 0.006);
    near(op('Extrusion').fixed, 5.57, 0.006);
    near(op('Straightening').total, 1.99, 0.01);
    near(op('Pickling', 0).total, 1.58, 0.01);
    near(op('Inspection').total, 4.62, 0.01);
    near(op('Pickling', 1).total, 1.45, 0.01);
  });

  it('totals: conversion 31.53 (variable 18.10, fixed 13.42), standard cost 64.81 (51.39 / 13.42)', () => {
    near(result.conversion.variable, 18.1);
    near(result.conversion.fixed, 13.42);
    near(result.conversion.total, 31.53);
    near(result.total, 64.81);
    near(result.variable, 51.39);
    near(result.fixed, 13.42);
    expect(hasErrors(result)).toBe(false);
  });

  it('weighing steps carry quantity but no charge', () => {
    const w = result.conversion.ops.filter((o) => !o.op.charged);
    expect(w).toHaveLength(2);
    w.forEach((o) => expect(o.total).toBe(0));
  });

  it('is deterministic and every figure has a working', () => {
    const again = computeStd(masters(), '4156768').result;
    expect(again.total).toBe(result.total);
    expect(result.workings.length).toBeGreaterThan(10);
    expect(result.workings[0]!.formula).toMatch(/material/i);
  });
});

describe('hourly rates (manual §7.6, §9.1)', () => {
  it('rate = budgeted pool / budgeted hours, split variable and fixed', () => {
    const card = cardFromRates({ costCentre: 'X', name: 'x', flow: 'f', source: 'assumption' }, 2000, 740, 485);
    expect(hourlyRates(card)).toEqual({ variable: 740, fixed: 485, total: 1225 });
  });
  it('allocated service cost raises the fixed rate; zero hours gives zero', () => {
    const card = { ...cardFromRates({ costCentre: 'X', name: 'x', flow: 'f', source: 'assumption' }, 1000, 100, 100), allocatedInFixed: 50000 };
    expect(hourlyRates(card).fixed).toBe(150);
    expect(hourlyRates({ ...card, budgetHours: 0 })).toEqual({ variable: 0, fixed: 0, total: 0 });
  });
});

describe('productivity lookup (slide 111)', () => {
  const t = PRODUCTIVITY_TABLES.find((x) => x.id === 'PT-820410309')!;
  it('matches the slide grid points', () => {
    expect(lookupProductivity(t, 18, 1.0)).toMatchObject({ kgPerHr: 100, method: 'exact' });
    expect(lookupProductivity(t, 28, 3.0)).toMatchObject({ kgPerHr: 198, method: 'exact' });
    expect(lookupProductivity(t, 36, 3.6)).toMatchObject({ kgPerHr: 279, method: 'exact' });
  });
  it('interpolates between grid points and clamps outside the table', () => {
    const mid = lookupProductivity(t, 27, 3.0);
    expect(mid.method).toBe('interpolated');
    near(mid.kgPerHr, (189 + 198) / 2, 0.001);
    const out = lookupProductivity(t, 60, 3.0);
    expect(out.method).toBe('clamped');
    expect(out.kgPerHr).toBe(241);
  });
  it('flat table and missing cells', () => {
    const flat: ProductivityTable = { id: 'f', costCentre: 'c', name: 'n', kind: 'flat', flat: 500, ods: [], wts: [], values: [], version: 1, source: 'assumption' };
    expect(lookupProductivity(flat, 10, 1)).toMatchObject({ kgPerHr: 500, method: 'flat' });
    expect(lookupProductivity({ ...flat, flat: 0 }, 10, 1).method).toBe('none');
    const hole: ProductivityTable = { ...t, values: t.values.map((r, i) => (i === 0 ? r.map(() => 0) : r)) };
    expect(lookupProductivity(hole, 18, 1.0).method).toBe('none');
  });
});

describe('edge cases', () => {
  it('zero productivity is reported and costs nothing instead of dividing by zero', () => {
    const m = masters();
    m.tables['PT-911'] = { ...m.tables['PT-911']!, flat: 0 };
    const { result } = computeStd(m, '4156768');
    expect(result.warnings.some((w) => w.code === 'PROD-02' && w.level === 'error')).toBe(true);
    expect(result.conversion.ops.find((o) => o.op.name === 'Cutting')!.total).toBe(0);
    expect(hasErrors(result)).toBe(true);
  });
  it('missing productivity table and missing rate card are errors', () => {
    const m = masters();
    delete m.tables['PT-912'];
    delete m.cards['914'];
    const codes = computeStd(m, '4156768').result.warnings.map((w) => w.code);
    expect(codes).toContain('PROD-01');
    expect(codes).toContain('RATE-01');
  });
  it('yield above 100% (kg per 100 below 100) is rejected', () => {
    const m = masters();
    m.routings[0]!.ops[5]!.kgPer100 = 95;
    const codes = computeStd(m, '4156768').result.warnings.map((w) => w.code);
    expect(codes).toContain('ROUTE-01');
  });
  it('quantity rising along the route is flagged', () => {
    const m = masters();
    m.routings[0]!.ops[3]!.kgPer100 = 130;
    expect(computeStd(m, '4156768').result.warnings.some((w) => w.code === 'ROUTE-02')).toBe(true);
  });
  it('a clamped productivity lookup is a warning, not an error', () => {
    const m = masters();
    m.routings[1]!.ops[0]!.od = 80;
    const r = computeStd(m, '4156801').result;
    expect(r.warnings.some((w) => w.code === 'PROD-03' && w.level === 'warn')).toBe(true);
    expect(hasErrors(r)).toBe(false);
  });
  it('no ingoing product is an error', () => {
    const m = masters();
    m.routings[0]!.materials = [];
    expect(computeStd(m, '4156768').result.warnings.some((w) => w.code === 'MAT-01')).toBe(true);
  });
  it('results are rounded to 4 decimals', () => {
    const { result } = computeStd(masters(), '4156768');
    expect(Number(result.total.toFixed(4))).toBe(result.total);
  });
  it('a U-bend ingoing line takes the standard cost of the CF tube', () => {
    const m = masters();
    const cf = computeStd(m, '4156801').result;
    const ub = computeStd(m, '4156803').result;
    const line = ub.material.lines[0]!.line;
    near(line.varPerKg, cf.variable, 0.0001);
    near(line.fixedPerKg, cf.fixed, 0.0001);
  });
  it('changing a rate changes the cost in the expected direction and amount', () => {
    const m = masters();
    const base = computeStd(m, '4156801').result.total;
    m.cards['820410309'] = { ...m.cards['820410309']!, poolVariable: m.cards['820410309']!.poolVariable * 1.1 };
    const next = computeStd(m, '4156801').result.total;
    const op = computeStd(masters(), '4156801').result.conversion.ops[0]!;
    near(next - base, op.variable * 0.1, 0.001);
  });
});

describe('actual cost and variances (manual §6.3, §14.2, §7.6)', () => {
  const std = standardCost({ routing: computeStd(masters(), '4156768').routing, tables: masters().tables, cards: masters().cards });
  const entries = std.conversion.ops.map((o) => ({
    seq: o.op.seq, inputKg: 0, goodKg: o.op.seq === 12 ? 1000 : 0, scrapKg: 0, rejectKg: 0, reworkKg: 0, hours: 1000 * o.hoursPerKgOutput,
  }));

  it('hand calculation: price -1,040, usage -564, scrap -2,808, efficiency 0, total -4,412', () => {
    const a = actualCost({ std, entries, rmIssuedKg: 1300, rmActualRate: 29 });
    near(a.variances.materialPrice, -1040, 0.01);
    near(a.variances.materialUsage, -564, 0.01);
    near(a.variances.scrapRecovery, -2808, 0.01);
    near(a.variances.efficiency, 0, 2);
    near(a.variances.total, -4412, 2);
  });

  it('identity: standard cost of actual output - actual cost = sum of components', () => {
    const e2 = entries.map((e) => ({ ...e, hours: e.hours * 1.1, scrapKg: e.seq === 6 ? 200 : 0 }));
    const a = actualCost({ std, entries: e2, rmIssuedKg: 1310, rmActualRate: 28.6 });
    near(a.stdTotalForActualOutput - a.actualTotal, a.variances.total, 0.05);
  });

  it('zero variance when actual equals standard', () => {
    const e2 = entries.map((e) => ({ ...e, scrapKg: e.seq === 6 ? 240 : 0 }));
    const a = actualCost({ std, entries: e2, rmIssuedKg: 1280, rmActualRate: 28.2 });
    near(a.variances.total, 0, 2);
  });
});

describe('WIP valuation (manual §13.1)', () => {
  const std = standardCost({ routing: computeStd(masters(), '4156768').routing, tables: masters().tables, cards: masters().cards });
  it('before any operation, WIP is the RM kg at the ingoing rate', () => {
    const w = stageWip(std, 0, 1280);
    near(w.value, 1280 * 28.2, 0.5);
    expect(w.conversionValue).toBe(0);
  });
  it('after the last operation, WIP carries the full gross material plus conversion', () => {
    const w = stageWip(std, 12, 1000);
    near(w.value, 1000 * (std.material.gross + std.conversion.total), 1);
  });
  it('value rises as operations complete', () => {
    const a = stageWip(std, 3, 1150).value;
    const b = stageWip(std, 6, 1090).value;
    expect(b).toBeGreaterThan(a);
  });
});

describe('allocation gate (manual §15.3)', () => {
  const pool = { id: 'P', costCentre: 'c', name: 'n', amount: 1000, driver: 'd', quantities: { a: 1, b: 1, c: 1 } };
  it('allocates exactly the pool even with awkward shares', () => {
    const r = allocatePool(pool);
    expect(r.allocated).toBe(1000);
    expect(r.balanced).toBe(true);
    expect(r.rows.map((x) => x.amount).sort()).toEqual([333.33, 333.33, 333.34]);
  });
  it('a manual override that is not offset unbalances the gate', () => {
    const r = allocatePool(pool, { 'P:a': 400 });
    const g = allocationGate([pool], [r]);
    expect(g.balanced).toBe(false);
    expect(g.difference).toBeLessThan(-66.5);
    expect(g.difference).toBeGreaterThan(-67);
  });
  it('a pool without driver quantities is not balanced', () => {
    expect(allocatePool({ ...pool, quantities: {} }).balanced).toBe(false);
  });
});

describe('profitability waterfall (manual §19.1)', () => {
  const std = standardCost({ routing: computeStd(masters(), '4156768').routing, tables: masters().tables, cards: masters().cards });
  it('contribution = NSR - RM - conversion - quality - packing - S&D', () => {
    const wf = waterfall(std, 1000, 80000, 2.4);
    near(wf.contribution, 80000 - std.total * 1000 - 2400, 1);
    expect(wf.steps[0]!.key).toBe('nsr');
    expect(wf.steps[wf.steps.length - 1]!.key).toBe('margin');
    near(wf.marginPct, (wf.contribution / 80000) * 100, 0.01);
  });
  it('a price below cost gives a negative margin', () => {
    expect(waterfall(std, 1000, 50000, 2.4).contribution).toBeLessThan(0);
  });
});
