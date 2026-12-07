/**
 * Derived views of the scenario state. Pure functions: tests and screens call the same code.
 */
import type { ScenarioData } from './types';
import type { CostRun, ProdEntry, WorkOrderRec, SopicInvoice } from '../domain/model';
import { actualCost, isMaterial, type ActualResult } from '../domain/standardCost/actualCost';
import { ageBucket, ageDays, stageWip, type StageWip, type AgeBucket } from '../domain/standardCost/wip';
import { allocatePool, allocationGate, type AllocResult } from '../domain/standardCost/allocation';
import { waterfall, type Waterfall } from '../domain/standardCost/profitability';
import { reconcileSopic, pcBridge } from '../lib/reconciliation';
import { isPlaceholderInvoice } from '../lib/validation';
import { PARAMS, PROFIT_CENTRES } from '../data/alleima/masters';
import { balanceKey } from '../domain/services';
import { waitingOn, type ApprovalRecord } from '../domain/workflow';
import type { Role } from '../lib/permissions';
import type { AutoFacts } from '../domain/close';
import { effectiveRun } from './helpers';

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
const r2 = (n: number): number => Math.round(n * 100) / 100;

export const runOf = (s: ScenarioData, wo: WorkOrderRec): CostRun | undefined => s.runs.find((r) => r.id === wo.stdRunId);
export const entriesOf = (s: ScenarioData, woId: string): ProdEntry[] => s.entries.filter((e) => e.woId === woId).sort((a, b) => a.seq - b.seq);

/** Actual landed rate of the heat; falls back to the standard rate for internal transfers (rate 0). */
export function heatRate(s: ScenarioData, wo: WorkOrderRec, run: CostRun): number {
  const h = s.heats.find((x) => x.id === wo.heatId);
  if (h && h.landedRate > 0) return h.landedRate;
  const ing = run.result.material.lines.find((l) => l.line.kind === 'ingoing')?.line;
  return ing ? ing.varPerKg + ing.fixedPerKg : 0;
}

export const isRouteComplete = (s: ScenarioData, wo: WorkOrderRec): boolean => {
  const run = runOf(s, wo);
  if (!run) return false;
  const last = run.snapshot.routing.ops[run.snapshot.routing.ops.length - 1]?.seq ?? 0;
  return entriesOf(s, wo.id).some((e) => e.seq === last);
};

export function woActual(s: ScenarioData, wo: WorkOrderRec): ActualResult | null {
  const run = runOf(s, wo);
  const entries = entriesOf(s, wo.id);
  if (!run || !entries.length) return null;
  return actualCost({ std: run.result, entries, rmIssuedKg: wo.rmIssuedKg, rmActualRate: heatRate(s, wo, run) });
}

/* -------------------------------------------------------------- Variances -- */

export interface VarianceRow {
  woId: string;
  category: 'Material price' | 'Material usage' | 'Scrap recovery' | 'Efficiency';
  baseline: number;
  actual: number;
  /** favourable positive */
  amount: number;
  material: boolean;
  investigationId: string | null;
}

export function varianceRows(s: ScenarioData): VarianceRow[] {
  const rows: VarianceRow[] = [];
  for (const wo of s.workOrders) {
    if (!isRouteComplete(s, wo)) continue;
    const a = woActual(s, wo);
    const run = runOf(s, wo);
    if (!a || !run) continue;
    const threshold = PARAMS.varianceMaterialityPct;
    const stdTotal = a.stdTotalForActualOutput;
    const rate = heatRate(s, wo, run);
    const comps: [VarianceRow['category'], number, number, number][] = [
      ['Material price', r2(a.rmIssuedKg * a.stdIngoingRate), r2(a.rmIssuedKg * rate), a.variances.materialPrice],
      ['Material usage', r2((a.goodOutputKg * (run.result.material.lines.find((l) => l.line.kind === 'ingoing')?.line.kgPer100 ?? 100) / 100) * a.stdIngoingRate), r2(a.rmIssuedKg * a.stdIngoingRate), a.variances.materialUsage],
      ['Scrap recovery', r2(a.stdScrapKg * a.stdScrapRate), r2(a.actualScrapKg * a.stdScrapRate), a.variances.scrapRecovery],
      ['Efficiency', a.conversionStd, a.conversionActual, a.variances.efficiency],
    ];
    for (const [category, baseline, actual, amount] of comps) {
      const inv = s.investigations.find((i) => i.woId === wo.id && i.category === category);
      rows.push({ woId: wo.id, category, baseline, actual, amount, material: isMaterial(amount, stdTotal, threshold), investigationId: inv?.id ?? null });
    }
  }
  return rows;
}

/* -------------------------------------------------------------------- WIP -- */

export interface WipRow {
  wo: WorkOrderRec;
  seqDone: number;
  opName: string;
  stage: StageWip;
  actualAccumulated: number;
  adjustment: number;
  carrying: number;
  lastAt: string;
  days: number;
  bucket: AgeBucket;
}

export function wipRows(s: ScenarioData): WipRow[] {
  const rows: WipRow[] = [];
  for (const wo of s.workOrders) {
    if (wo.status === 'Completed' || wo.status === 'Closed' || wo.status === 'Draft') continue;
    const run = runOf(s, wo);
    const entries = entriesOf(s, wo.id);
    const last = entries[entries.length - 1];
    if (!run || !last) continue;
    const stage = stageWip(run.result, last.seq, last.goodKg);
    const a = woActual(s, wo);
    const adj = sum(s.wipAdjustments.filter((w) => w.woId === wo.id && w.applied).map((w) => w.amount));
    const actualAcc = a ? r2(a.materialActual + a.conversionActual) : 0;
    const days = ageDays(last.at, PARAMS.periodEnd);
    rows.push({
      wo, seqDone: last.seq, opName: run.snapshot.routing.ops.find((o) => o.seq === last.seq)?.name ?? '', stage,
      actualAccumulated: actualAcc, adjustment: adj, carrying: r2(stage.value + adj), lastAt: last.at, days, bucket: ageBucket(days),
    });
  }
  return rows;
}

/** Kg control: issued = WIP/FG + scrap + reject + process loss, and no gaps between stages (§13.2). */
export function chainGaps(s: ScenarioData): { woId: string; seq: number; gapKg: number }[] {
  const gaps: { woId: string; seq: number; gapKg: number }[] = [];
  for (const wo of s.workOrders) {
    const es = entriesOf(s, wo.id);
    for (let i = 0; i < es.length - 1; i++) {
      const gap = r2(es[i]!.goodKg - es[i + 1]!.inputKg);
      if (Math.abs(gap) > 0.5) gaps.push({ woId: wo.id, seq: es[i]!.seq, gapKg: gap });
    }
  }
  return gaps;
}

export function rmTie(s: ScenarioData): { issuedWo: number; issuedLedger: number; negative: string[]; ok: boolean } {
  const issuedWo = sum(s.workOrders.map((w) => w.rmIssuedKg));
  const issuedLedger = sum(s.movements.filter((m) => m.type === 'issue').map((m) => m.qty));
  const negative = Object.entries(s.ledger.balances).filter(([, v]) => v < 0).map(([k]) => k);
  return { issuedWo, issuedLedger, negative, ok: Math.abs(issuedWo - issuedLedger) < 0.5 && negative.length === 0 };
}

export const heatBalanceOf = (s: ScenarioData, heatId: string): number => s.ledger.balances[balanceKey(PARAMS.plantId, 'RM-YARD-A', heatId)] ?? 0;

/* ------------------------------------------------------------- Allocation -- */

export function allocationView(s: ScenarioData): { results: AllocResult[]; gate: ReturnType<typeof allocationGate>; posted: boolean } {
  const results = s.pools.map((p) => allocatePool(p, s.allocationOverrides));
  return { results, gate: allocationGate(s.pools, results), posted: !!s.allocationPosted[PARAMS.workingPeriod] };
}

/* ---------------------------------------------------------- Reconciliation -- */

export interface EffectiveInvoice extends SopicInvoice { key: string; cancelled: boolean; resolvedAs?: string }

export function effectiveInvoices(s: ScenarioData): EffectiveInvoice[] {
  return s.invoices.map((r, i) => {
    const key = String(i);
    const res = s.resolutions[key];
    if (!res) return { ...r, key, cancelled: false };
    if (res.action === 'cancelled') return { ...r, key, cancelled: true, resolvedAs: 'Cancelled' };
    if (res.action === 'pc') return { ...r, key, cancelled: false, profitCentre: res.newPc ?? r.profitCentre, resolvedAs: `PC corrected to ${res.newPc}` };
    return { ...r, key, cancelled: false, invoiceNo: res.ref, resolvedAs: res.action === 'creditNote' ? 'Credit note' : 'Matched to billing doc' };
  });
}

export function reconView(s: ScenarioData): {
  rows: EffectiveInvoice[];
  matched: EffectiveInvoice[];
  invalid: EffectiveInvoice[];
  pcOpen: EffectiveInvoice[];
  matchedValue: number;
  matchedKg: number;
  ledger: number;
  difference: number;
  timingSales: number;
  residualValue: number;
  dispatchKg: number;
  dispatchDiff: number;
  timingDispatch: number;
  residualDispatch: number;
  pcSummary: ReturnType<typeof pcBridge>;
  closed: boolean;
} {
  const rows = effectiveInvoices(s).filter((r) => !r.cancelled);
  const rec = reconcileSopic(rows, PROFIT_CENTRES);
  const matched = rec.matched as EffectiveInvoice[];
  const invalid = rec.invoiceZeroExceptions as EffectiveInvoice[];
  const pcOpen = rec.pcExceptions as EffectiveInvoice[];
  const matchedValue = r2(sum(matched.map((r) => r.value)));
  const matchedKg = sum(matched.map((r) => r.netWeight));
  const difference = r2(matchedValue - s.ledgerSales);
  const timingSales = r2(sum(s.timing.filter((t) => t.kind === 'sales' && t.explained).map((t) => t.amount)));
  const dispatchKg = sum(matched.map((r) => r.dispatchKg));
  const dispatchDiff = r2(matchedKg - dispatchKg);
  const timingDispatch = r2(sum(s.timing.filter((t) => t.kind === 'dispatch' && t.explained).map((t) => t.amount)));
  const residualValue = r2(difference - timingSales);
  const residualDispatch = r2(dispatchDiff - timingDispatch);
  const closed = invalid.length === 0 && pcOpen.length === 0 && Math.abs(residualValue) < 0.5 && Math.abs(residualDispatch) < 0.5;
  return {
    rows, matched, invalid, pcOpen, matchedValue, matchedKg, ledger: s.ledgerSales, difference, timingSales, residualValue,
    dispatchKg, dispatchDiff, timingDispatch, residualDispatch, pcSummary: pcBridge(matched), closed,
  };
}

/* ----------------------------------------------------------- Profitability -- */

export interface ProfitRow { invoice: EffectiveInvoice; wf: Waterfall; productId: string }

export function profitRows(s: ScenarioData): ProfitRow[] {
  const v = reconView(s);
  const out: ProfitRow[] = [];
  for (const inv of v.matched) {
    const run = effectiveRun(s.runs, inv.productId);
    if (!run) continue;
    out.push({ invoice: inv, productId: inv.productId, wf: waterfall(run.result, inv.netWeight, inv.value, PARAMS.sdPerKg) });
  }
  return out;
}

/* ---------------------------------------------------------------- Approvals -- */

export function pendingFor(s: ScenarioData, uid: string, roles: Role[]): ApprovalRecord[] {
  return s.approvals.filter((r) => {
    const w = waitingOn(r);
    if (!w) return false;
    if (r.status === 'InReview') return r.makerUid !== uid && w.roles.some((x) => roles.includes(x)) && !r.history.some((h) => h.action === 'StepApproved' && h.uid === uid);
    return r.makerUid === uid;
  });
}

/* ------------------------------------------------------------------- Close -- */

export function closeFacts(s: ScenarioData, period: string): AutoFacts {
  const rm = rmTie(s);
  const gaps = chainGaps(s);
  const alloc = allocationView(s);
  const recon = reconView(s);
  const profits = profitRows(s);
  const vars = varianceRows(s).filter((v) => v.material);
  const unassigned = vars.filter((v) => !v.investigationId || !s.investigations.find((i) => i.id === v.investigationId)?.owner);
  const pendingWip = s.wipAdjustments.filter((w) => !w.applied).length;
  const allocOk = alloc.posted && alloc.gate.balanced && !!s.allocationPosted[period];
  return {
    rmBalances: { ok: rm.ok, detail: rm.ok ? `Issues ${rm.issuedWo} kg tie to the stock ledger` : `WO issues ${rm.issuedWo} kg vs ledger ${rm.issuedLedger} kg${rm.negative.length ? '; negative balance found' : ''}` },
    productionChain: { ok: gaps.length === 0, detail: gaps.length === 0 ? 'Every stage input reconciles to prior stage output' : `${gaps.length} stage gap(s), first ${gaps[0]!.woId} op ${gaps[0]!.seq}: ${gaps[0]!.gapKg} kg` },
    wipTie: { ok: gaps.length === 0 && pendingWip === 0, detail: pendingWip ? `${pendingWip} WIP adjustment(s) awaiting approval` : gaps.length ? 'Stage gaps in traveller chain' : 'WIP kg + FG kg + losses = RM issued' },
    allocation: { ok: allocOk, detail: allocOk ? 'Allocation posted; pool = allocated' : alloc.gate.balanced ? 'Allocation balanced but not posted' : `Pool vs allocated difference ${alloc.gate.difference}` },
    salesRecon: { ok: recon.closed, detail: recon.closed ? 'SOPIC, ledger and dispatch reconcile; no open exceptions' : `${recon.invalid.length} invoice exception(s), ${recon.pcOpen.length} PC exception(s), residual ${recon.residualValue}` },
    profitability: { ok: profits.length > 0, detail: `${profits.length} invoice margin(s) generated` },
    costFinancial: { ok: recon.closed && allocOk, detail: recon.closed && allocOk ? 'Costing bridged to ledger within documented differences' : 'Needs sales reconciliation and allocation to be complete' },
    variances: { ok: unassigned.length === 0, detail: unassigned.length === 0 ? `${vars.length} material variance(s), all with an owner` : `${unassigned.length} material variance(s) without an investigation owner` },
    wipValuation: { ok: pendingWip === 0, detail: pendingWip === 0 ? 'WIP valued at standard stage cost' : `${pendingWip} adjustment(s) pending` },
  };
}

/* -------------------------------------------------------------------- KPIs -- */

export interface Kpi {
  key: string; label: string; basis: string; value: number | null; unit: string; standard: number | null; deviation: number | null; trigger: string; status: 'ok' | 'warn' | 'na'; note?: string;
}

export function kpis(s: ScenarioData): Kpi[] {
  const done = s.workOrders.filter((w) => isRouteComplete(s, w));
  const acts = done.map((w) => ({ w, a: woActual(s, w) })).filter((x): x is { w: WorkOrderRec; a: ActualResult } => !!x.a);
  const good = sum(acts.map((x) => x.a.goodOutputKg));
  const mk = (key: string, label: string, basis: string, value: number | null, unit: string, standard: number | null, trigger: string, limit: number, pts = false, note?: string, mode: 'abs' | 'above' | 'below' = 'abs'): Kpi => {
    const dev = value !== null && standard !== null ? (pts ? value - standard : standard !== 0 ? ((value - standard) / standard) * 100 : 0) : null;
    return { key, label, basis, value, unit, standard, deviation: dev === null ? null : r2(dev), trigger, status: value === null ? 'na' : dev !== null && (mode === 'above' ? dev > limit : mode === 'below' ? dev < -limit : Math.abs(dev) > limit) ? 'warn' : 'ok', note };
  };
  const rmActual = good > 0 ? sum(acts.map((x) => x.a.materialActual)) / good : null;
  const rmStd = good > 0 ? sum(acts.map((x) => x.a.materialStd)) / good : null;
  const convActual = good > 0 ? sum(acts.map((x) => x.a.conversionActual)) / good : null;
  const convStd = good > 0 ? sum(acts.map((x) => x.a.conversionStd)) / good : null;
  const issued = sum(acts.map((x) => x.a.rmIssuedKg));
  const yieldActual = issued > 0 ? (good / issued) * 100 : null;
  const yieldStd = acts.length ? sum(acts.map((x) => x.a.stdYieldPct * x.a.goodOutputKg)) / good : null;
  const cc = s.ccMonth;
  const avail = sum(cc.map((c) => c.availableHrs));
  const inputAll = sum(s.entries.map((e) => e.inputKg));
  const wip = wipRows(s);
  const oldest = wip.length ? Math.max(...wip.map((w) => w.days)) : null;
  const margins = profitRows(s);
  const nsr = sum(margins.map((m) => m.wf.nsr));
  const contribution = sum(margins.map((m) => m.wf.contribution));
  const alloc = allocationView(s);
  const T = PARAMS.triggers;
  return [
    mk('rm', 'RM cost per kg', 'RM cost ÷ good output kg', rmActual === null ? null : r2(rmActual), 'per kg', rmStd === null ? null : r2(rmStd), `±${T.rmPct}% vs standard`, T.rmPct),
    mk('yield', 'Yield %', 'Good output ÷ input', yieldActual === null ? null : r2(yieldActual), '%', yieldStd === null ? null : r2(yieldStd), `±${T.yieldPts} pts vs standard`, T.yieldPts, true),
    mk('conv', 'Conversion cost per kg', 'Conversion cost ÷ good output kg', convActual === null ? null : r2(convActual), 'per kg', convStd === null ? null : r2(convStd), `±${T.conversionPct}% vs standard`, T.conversionPct),
    mk('load', 'Machine loading %', 'Productive hours ÷ available hours', avail > 0 ? r2((sum(cc.map((c) => c.productiveHrs)) / avail) * 100) : null, '%', 80, 'Below plan by >10%', 10, true, 'Plan 80% is an assumption', 'below'),
    mk('brk', 'Breakdown %', 'Breakdown hours ÷ available hours', avail > 0 ? r2((sum(cc.map((c) => c.breakdownHrs)) / avail) * 100) : null, '%', 5, '>5% or trend deterioration', 0, true, undefined, 'above'),
    mk('rework', 'Rework %', 'Rework qty ÷ total processed', inputAll > 0 ? r2((sum(s.entries.map((e) => e.reworkKg)) / inputAll) * 100) : null, '%', 2, 'Above approved norm', 0, true, 'Norm 2% is an assumption', 'above'),
    mk('reject', 'Rejection %', 'Reject qty ÷ total processed', inputAll > 0 ? r2((sum(s.entries.map((e) => e.rejectKg)) / inputAll) * 100) : null, '%', 1, 'Above approved norm', 0, true, 'Norm 1% is an assumption', 'above'),
    mk('wipage', 'Oldest WIP', 'Days since last movement', oldest, 'days', 30, '>30/60/90 day bands', 0, true, undefined, 'above'),
    mk('cons', 'Consumable variance', 'Actual vs standard consumption', null, '', null, `±${T.consumablePct}%`, 0, false, 'Consumable issues are not captured in this demo'),
    mk('energy', 'Energy per ton', 'Utility cost ÷ production ton', null, '', null, `±${T.energyPct}%`, 0, false, 'Utility meter data is not captured in this demo'),
    mk('margin', 'Order margin', 'Net realization − full relevant cost', nsr > 0 ? r2((contribution / nsr) * 100) : null, '%', null, 'Below approved floor', 0, true),
    mk('pool', 'Cost pool reconciliation', 'Allocated − source cost', alloc.gate.difference, 'currency', 0, 'Must equal zero', 0.005, true),
  ];
}
void isPlaceholderInvoice;

/* ---------------------------------------------------------- Demo scenarios -- */

export interface ScenarioStatus { ready: boolean; note: string; canPrepare: boolean }

/** Is the sample data still in the state a scenario starts from? Used by the Demo Guide. */
export function scenarioStatus(s: ScenarioData, id: string): ScenarioStatus {
  const openOf = (kind: string): ApprovalRecord[] => s.approvals.filter((a) => a.kind === kind && (a.status === 'Draft' || a.status === 'InReview' || a.status === 'Rejected'));
  switch (id) {
    case 'new-std-cost': {
      const eff = effectiveRun(s.runs, '4156768');
      const open = s.runs.find((r) => r.productId === '4156768' && (r.status === 'Draft' || r.status === 'InReview' || r.status === 'Rejected'));
      if (!eff) return { ready: false, note: 'Product 4156768 has no effective standard cost.', canPrepare: false };
      if (open) return { ready: false, note: `Run ${open.id} is still open. Finish or withdraw it, or start fresh.`, canPrepare: false };
      return { ready: true, note: `Ready. The effective run is ${eff.id} (${eff.result.total.toFixed(2)} per kg).`, canPrepare: false };
    }
    case 'rate-change': {
      const open = openOf('rateChange').find((a) => String(a.payload.costCentre) === '820410309');
      if (open) return { ready: true, note: `Ready. "${open.title}" (${open.id}) is ${open.status === 'InReview' ? 'in review' : open.status.toLowerCase()}.`, canPrepare: false };
      return { ready: false, note: 'The seeded Pilgering request has already been decided, so there is nothing to approve. Press Prepare to raise a new one (your other data is kept).', canPrepare: true };
    }
    case 'reject-resubmit': {
      const t = s.masters.tables['PT-CF-3'];
      const open = openOf('productivityChange').find((a) => String(a.payload.tableId) === 'PT-CF-3');
      if (open) return { ready: false, note: `Request ${open.id} for PT-CF-3 is still open. Finish it or start fresh.`, canPrepare: false };
      return { ready: true, note: `Ready. PT-CF-3 is v${t?.version ?? 1} at ${t?.flat ?? '?'} kg/h; use that value as the starting point.`, canPrepare: false };
    }
    case 'variance': {
      const free = varianceRows(s).filter((v) => v.material && !v.investigationId);
      return free.length ? { ready: true, note: `Ready. ${free.length} material variance(s) have no investigation yet.`, canPrepare: false }
        : { ready: false, note: 'Every material variance already has an investigation. Start fresh to repeat.', canPrepare: false };
    }
    case 'wip-recon': {
      const lot = wipRows(s).some((r) => r.wo.id === 'WO-2609-004' && r.adjustment === 0);
      const posted = !!s.allocationPosted['202609'];
      const rec = reconView(s).closed;
      return lot && !posted && !rec ? { ready: true, note: 'Ready. The stuck lot, the unposted allocation and the invoice exceptions are all still open.', canPrepare: false }
        : { ready: false, note: 'Parts of this scenario were already done (WIP adjustment, allocation or reconciliation). Start fresh to repeat.', canPrepare: false };
    }
    case 'month-close': {
      const locked = s.lockedPeriods.includes('202609');
      return locked ? { ready: false, note: 'September is already locked. Use step 5 to request unlock, or start fresh.', canPrepare: false }
        : { ready: true, note: 'Ready. September 2026 is open.', canPrepare: false };
    }
    default:
      return { ready: true, note: '', canPrepare: false };
  }
}
