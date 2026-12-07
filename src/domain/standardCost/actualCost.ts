import Decimal from 'decimal.js';
import type { StandardCostResult, Working } from './types';
import { f, r2, r4, working } from './working';

/**
 * Actual cost of a work order and its variances against the standard.
 *
 * Actual conversion is charged at the approved standard hourly rate (manual §7.6: actual
 * utilisation is charged to WIP at the standard rate). Therefore the order-level variances are:
 *   Material price variance   = AQ x (SR - AR)                        §6.3
 *   Material usage variance   = (SQ - AQ) x SR                        §6.3
 *   Scrap recovery variance   = actual credit - standard credit       §14.2
 *   Efficiency variance (op)  = (std hours - actual hours) x std rate
 * and  standard cost of actual output - actual cost = sum of the four  (tested identity).
 * Positive = favourable.  Yield variance (§14.3) is shown as analysis; it overlaps usage.
 */

export interface EntryInput { seq: number; inputKg: number; goodKg: number; scrapKg: number; rejectKg: number; reworkKg: number; hours: number }

export interface ActualInput {
  std: StandardCostResult;
  entries: EntryInput[];
  rmIssuedKg: number;
  /** actual landed rate per kg of the ingoing item (weighted if several heats) */
  rmActualRate: number;
  /** actual credit rate per kg of returned scrap; defaults to the standard credit rate */
  scrapActualRate?: number;
  /** Good finished output in kg. Defaults to the last operation's good kg. */
  goodOutputKg?: number;
}

export interface OpActual {
  seq: number;
  name: string;
  costCentre: string;
  stdHours: number;
  actualHours: number;
  stdRatePerHr: number;
  stdCost: number;
  actualCost: number;
  efficiencyVariance: number;
  stdYieldPct: number;
  actualYieldPct: number;
  inputKg: number;
  goodKg: number;
  working: Working;
}

export interface ActualResult {
  goodOutputKg: number;
  rmIssuedKg: number;
  stdIngoingRate: number;
  stdScrapRate: number;
  stdScrapKg: number;
  actualScrapKg: number;
  materialActual: number;
  materialStd: number;
  conversionActual: number;
  conversionStd: number;
  actualTotal: number;
  stdTotalForActualOutput: number;
  actualPerKg: number;
  stdPerKg: number;
  ops: OpActual[];
  variances: {
    materialPrice: number;
    materialUsage: number;
    scrapRecovery: number;
    efficiency: number;
    total: number;
    /** analysis only (not additive): §14.3 */
    yield: number;
  };
  actualYieldPct: number;
  stdYieldPct: number;
  workings: Working[];
}

const sum = (xs: Decimal[]): Decimal => xs.reduce((a, b) => a.plus(b), new Decimal(0));

export function actualCost(inp: ActualInput): ActualResult {
  const { std, entries } = inp;
  const ingoing = std.material.lines.find((l) => l.line.kind === 'ingoing')?.line;
  const scrapLine = std.material.lines.find((l) => l.line.kind === 'scrapReturn')?.line;
  const SR = new Decimal(ingoing ? ingoing.varPerKg + ingoing.fixedPerKg : 0);
  const SRs = new Decimal(scrapLine ? scrapLine.varPerKg + scrapLine.fixedPerKg : 0);
  const kIn = new Decimal(ingoing?.kgPer100 ?? 100);
  const kScrap = new Decimal(scrapLine?.kgPer100 ?? 0);

  const lastEntry = [...entries].sort((a, b) => b.seq - a.seq)[0];
  const good = new Decimal(inp.goodOutputKg ?? lastEntry?.goodKg ?? 0);
  const AQ = new Decimal(inp.rmIssuedKg);
  const AR = new Decimal(inp.rmActualRate);
  const ASK = sum(entries.map((e) => new Decimal(e.scrapKg)));
  const ARs = new Decimal(inp.scrapActualRate ?? SRs.toNumber());

  const SQ = good.mul(kIn).div(100);
  const stdScrapKg = good.mul(kScrap).div(100);

  const materialActual = AQ.mul(AR).minus(ASK.mul(ARs));
  const materialStd = SQ.mul(SR).minus(stdScrapKg.mul(SRs));

  const mpv = AQ.mul(SR.minus(AR));
  const muv = SQ.minus(AQ).mul(SR);
  const srv = ASK.mul(ARs).minus(stdScrapKg.mul(SRs));

  const ops: OpActual[] = std.conversion.ops.filter((o) => o.op.charged).map((o) => {
    const rows = entries.filter((e) => e.seq === o.op.seq);
    const actualHours = sum(rows.map((e) => new Decimal(e.hours)));
    const inputKg = sum(rows.map((e) => new Decimal(e.inputKg)));
    const goodKg = sum(rows.map((e) => new Decimal(e.goodKg)));
    const stdHours = good.mul(o.hoursPerKgOutput);
    const rate = new Decimal(o.hourlyVariable).plus(o.hourlyFixed);
    const eff = stdHours.minus(actualHours).mul(rate);
    const stdYield = 100; // per-op expected yield from routing: next kg / this kg
    const nextOp = std.conversion.ops.find((x) => x.op.seq === o.op.seq + 1);
    const expOut = nextOp ? nextOp.op.kgPer100 : 100;
    const stdYieldPct = o.op.kgPer100 > 0 ? (expOut / o.op.kgPer100) * stdYield : 100;
    const actYield = inputKg.gt(0) ? goodKg.div(inputKg).mul(100) : new Decimal(0);
    return {
      seq: o.op.seq, name: o.op.name, costCentre: o.op.costCentre,
      stdHours: r4(stdHours), actualHours: r4(actualHours), stdRatePerHr: r4(rate),
      stdCost: r2(stdHours.mul(rate)), actualCost: r2(actualHours.mul(rate)), efficiencyVariance: r2(eff),
      stdYieldPct: r2(stdYieldPct), actualYieldPct: r2(actYield), inputKg: r2(inputKg), goodKg: r2(goodKg),
      working: working(
        `eff-${o.op.seq}`, `Efficiency variance ${o.op.seq} ${o.op.name}`, '(std hours - actual hours) x std rate per hour',
        `(${f(r4(stdHours))} - ${f(r4(actualHours))}) x ${f(r4(rate))} = ${f(r2(eff))}`, r2(eff), 'currency',
        [{ name: 'Good output kg', value: r2(good) }, { name: 'Std hours/kg output', value: o.hoursPerKgOutput }, { name: 'Actual hours', value: r4(actualHours) }],
        'Manual §7.6, §9.4, §15.4',
      ),
    };
  });

  const conversionActual = sum(ops.map((o) => new Decimal(o.actualCost)));
  const conversionStd = sum(ops.map((o) => new Decimal(o.stdCost)));
  const efficiency = sum(ops.map((o) => new Decimal(o.efficiencyVariance)));

  const actualTotal = materialActual.plus(conversionActual);
  const stdTotal = materialStd.plus(conversionStd);
  const total = mpv.plus(muv).plus(srv).plus(efficiency);

  // §14.3 yield variance: actual output at standard cost - expected output at standard cost.
  const expectedGood = AQ.mul(100).div(kIn);
  const yieldVar = good.minus(expectedGood).mul(std.total);

  const workings: Working[] = [
    working('act-mpv', 'Material price variance', 'actual qty x (std rate - actual rate)',
      `${f(r2(AQ))} x (${f(r4(SR))} - ${f(r4(AR))}) = ${f(r2(mpv))}`, r2(mpv), 'currency',
      [{ name: 'Actual qty kg', value: r2(AQ) }, { name: 'Std rate/kg', value: r4(SR) }, { name: 'Actual landed rate/kg', value: r4(AR) }], 'Manual §6.3'),
    working('act-muv', 'Material usage variance', '(std qty for actual output - actual qty) x std rate',
      `(${f(r2(SQ))} - ${f(r2(AQ))}) x ${f(r4(SR))} = ${f(r2(muv))}`, r2(muv), 'currency',
      [{ name: 'Good output kg', value: r2(good) }, { name: 'Ingoing kg per 100 kg output', value: kIn.toString() }], 'Manual §6.3'),
    working('act-srv', 'Scrap recovery variance', 'actual scrap credit - std scrap credit',
      `${f(r2(ASK.mul(ARs)))} - ${f(r2(stdScrapKg.mul(SRs)))} = ${f(r2(srv))}`, r2(srv), 'currency',
      [{ name: 'Actual scrap returned kg', value: r2(ASK) }, { name: 'Std scrap kg', value: r2(stdScrapKg) }], 'Manual §14.2'),
    working('act-yield', 'Yield variance (analysis)', 'actual output - expected output at std yield, x std cost per kg',
      `(${f(r2(good))} - ${f(r2(expectedGood))}) x ${f(std.total)} = ${f(r2(yieldVar))}`, r2(yieldVar), 'currency',
      [{ name: 'Std total yield %', value: f(std.totalYieldPct) }], 'Manual §14.3 (overlaps usage variance; not added to the total)'),
  ];

  return {
    goodOutputKg: r2(good), rmIssuedKg: r2(AQ), stdIngoingRate: r4(SR), stdScrapRate: r4(SRs),
    stdScrapKg: r2(stdScrapKg), actualScrapKg: r2(ASK),
    materialActual: r2(materialActual), materialStd: r2(materialStd),
    conversionActual: r2(conversionActual), conversionStd: r2(conversionStd),
    actualTotal: r2(actualTotal), stdTotalForActualOutput: r2(stdTotal),
    actualPerKg: good.gt(0) ? r4(actualTotal.div(good)) : 0,
    stdPerKg: good.gt(0) ? r4(stdTotal.div(good)) : 0,
    ops,
    variances: {
      materialPrice: r2(mpv), materialUsage: r2(muv), scrapRecovery: r2(srv), efficiency: r2(efficiency), total: r2(total), yield: r2(yieldVar),
    },
    actualYieldPct: AQ.gt(0) ? r2(good.div(AQ).mul(100)) : 0,
    stdYieldPct: std.totalYieldPct,
    workings: [...workings, ...ops.map((o) => o.working)],
  };
}

/** Cost-centre level variances (manual §15.4): cost variance + utilization variance. */
export function costCentreVariance(
  stdRatePerHr: number, budgetedHours: number, actualCreditedHours: number, budgetedCost: number, actualCost: number,
): { cost: number; utilization: number; total: number; working: Working } {
  const util = new Decimal(stdRatePerHr).mul(new Decimal(actualCreditedHours).minus(budgetedHours));
  const cost = new Decimal(budgetedCost).minus(actualCost);
  const total = util.plus(cost);
  return {
    cost: r2(cost), utilization: r2(util), total: r2(total),
    working: working('cc-var', 'Cost centre variance', 'cost variance (budget - actual) + utilization variance (std rate x (credited - budgeted hours))',
      `(${f(budgetedCost)} - ${f(actualCost)}) + ${f(stdRatePerHr)} x (${f(actualCreditedHours)} - ${f(budgetedHours)}) = ${f(r2(total))}`,
      r2(total), 'currency', [{ name: 'Budgeted hours', value: budgetedHours }, { name: 'Credited hours', value: actualCreditedHours }], 'Manual §15.4'),
  };
}

/** Annex D: is a variance material enough to require an investigation record? */
export const isMaterial = (variance: number, baseline: number, thresholdPct: number): boolean =>
  baseline > 0 && (Math.abs(variance) / baseline) * 100 >= thresholdPct;
