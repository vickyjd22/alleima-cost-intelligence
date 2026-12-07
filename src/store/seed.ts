/**
 * Starting state of the demo ("Reset to sample"). Built from src/data/alleima/masters.ts and
 * run through the real engine and workflow, so the opening numbers are calculated, not typed.
 * Transaction values (stock, production, invoices, month data) are ASSUMPTIONS because the
 * client's PPC, WIP, RM stock and SOPIC files are encrypted; they are labelled in the UI.
 */
import { PRODUCTS, ROUTINGS, PRODUCTIVITY_TABLES, RATE_CARDS, HEATS, PARAMS, PROFIT_CENTRES } from '../data/alleima/masters';
import { PERSONAS, personaById, type Persona } from '../domain/personas';
import { decide, newRecord, submitRecord, type ApprovalKind, type ApprovalRecord, type Actor } from '../domain/workflow';
import { applyMovement, balanceKey } from '../domain/services';
import type { LedgerState } from '../domain/services';
import type { Movement } from '../domain/types';
import type { StandardCostResult } from '../domain/standardCost/types';
import type { AllocationPool, AuditLogEntry, CcMonth, CostRun, ProdEntry, SopicInvoice, WorkOrderRec } from '../domain/model';
import { computeStd, snapshotFor, type Masters } from './helpers';
import { STATE_VERSION, type ScenarioData } from './types';

export { STATE_VERSION };

const actorOf = (p: Persona): Actor => ({ uid: p.uid, name: p.name, roles: p.roles });
const P = (id: string): Persona => {
  const p = personaById(id);
  if (!p) throw new Error(`persona ${id}`);
  return p;
};
const LOC = 'RM-YARD-A';

/* ---------------------------------------------------------- Seed helpers -- */

interface Ctx { counter: number; audit: AuditLogEntry[] }
const nextId = (ctx: Ctx, prefix: string): string => `${prefix}-${String(++ctx.counter).padStart(4, '0')}`;

function log(ctx: Ctx, actor: Persona, events: { id: string; at: string; actorUid: string; action: string; entity: string; entityId: string; detail: string }[]): void {
  for (const e of events) ctx.audit.push({ ...e, actorName: actor.name, role: actor.title });
}

/** Run a record through the real workflow so history and audit exist from the start. */
function approvedRecord(
  ctx: Ctx, kind: ApprovalKind, title: string, summary: string, payload: Record<string, unknown>, maker: Persona, approvers: Persona[], stopAfter?: number, period?: string,
): ApprovalRecord {
  const id = nextId(ctx, 'AP');
  const created = newRecord(id, kind, title, summary, payload, actorOf(maker), period);
  if (!created.record) throw new Error(created.errors.join('; '));
  log(ctx, maker, created.events);
  let rec = created.record;
  const sub = submitRecord(rec, actorOf(maker));
  if (!sub.record) throw new Error(sub.errors.join('; '));
  log(ctx, maker, sub.events);
  rec = sub.record;
  const n = stopAfter ?? approvers.length;
  for (let i = 0; i < n; i++) {
    const ap = approvers[i];
    if (!ap) break;
    const d = decide(rec, 'approve', actorOf(ap), rec.version, 'Seed approval');
    if (!d.record) throw new Error(`${kind}: ${d.errors.join('; ')}`);
    log(ctx, ap, d.events);
    rec = d.record;
  }
  return rec;
}

const iso = (d: string): string => new Date(`${d}T09:00:00.000Z`).toISOString();
const addDays = (d: string, n: number): string => {
  const t = new Date(`${d}T00:00:00.000Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

function movement(id: string, type: 'receipt' | 'issue', qty: number, ref: string, by: string, at: string): Movement {
  return {
    id, plantId: PARAMS.plantId, type, qty, uom: 'kg', ref, status: 'Posted',
    locationFrom: type === 'issue' ? LOC : undefined, locationTo: type === 'receipt' ? LOC : undefined,
    createdBy: by, createdAt: at, updatedBy: by, updatedAt: at, version: 1,
  };
}

/** Deterministic production entries for a work order (actual quantities drift from the standard). */
function genEntries(
  woId: string, std: StandardCostResult, actualGood: number, upToSeq: number, baseDate: string, by: string, hourFactors: number[],
): { entries: ProdEntry[]; rmIssued: number } {
  const ops = std.conversion.ops;
  const N = ops.length;
  const ing = std.material.lines.find((l) => l.line.kind === 'ingoing')?.line;
  const scr = std.material.lines.find((l) => l.line.kind === 'scrapReturn')?.line;
  const scrapShare = ing && scr && ing.kgPer100 > 100 ? Math.min(1, scr.kgPer100 / (ing.kgPer100 - 100)) : 0;
  const a = ops.map((o, i) => Math.round(actualGood * (o.op.kgPer100 / 100) * (1 + (0.02 * (N - 1 - i)) / Math.max(1, N - 1))));
  const entries: ProdEntry[] = [];
  ops.forEach((o, i) => {
    if (o.op.seq > upToSeq) return;
    const inputKg = a[i] ?? 0;
    const goodKg = i < N - 1 ? (a[i + 1] ?? 0) : actualGood;
    const loss = inputKg - goodKg;
    const scrapKg = Math.round(loss * scrapShare);
    const rejectKg = Math.round(loss * 0.05);
    const reworkKg = /straight/i.test(o.op.name) ? Math.round(inputKg * 0.01) : 0;
    const stdHours = actualGood * o.hoursPerKgOutput;
    const f = hourFactors[i % hourFactors.length] ?? 1;
    entries.push({
      id: `E-${woId}-${o.op.seq}`, woId, seq: o.op.seq, inputKg, goodKg, scrapKg, rejectKg, reworkKg,
      hours: o.op.charged ? Math.round(stdHours * f * 100) / 100 : 0, at: iso(addDays(baseDate, i)), by,
    });
  });
  return { entries, rmIssued: a[0] ?? 0 };
}

/** Deterministic pseudo-variation in [0,1) from a string. */
const frac = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
  return (h % 1000) / 1000;
};

/* ------------------------------------------------------------------ Seed -- */

export function buildSeed(): ScenarioData {
  const ctx: Ctx = { counter: 0, audit: [] };
  const masters: Masters = {
    products: PRODUCTS.map((p) => ({ ...p })),
    routings: ROUTINGS.map((r) => JSON.parse(JSON.stringify(r)) as typeof r),
    tables: Object.fromEntries(PRODUCTIVITY_TABLES.map((t) => [t.id, JSON.parse(JSON.stringify(t)) as typeof t])),
    cards: Object.fromEntries(RATE_CARDS.map((c) => [c.costCentre, { ...c }])),
  };
  const analyst = P('costing-analyst');
  const manager = P('costing-manager');
  const finance = P('finance-controller');
  const prod = P('production-manager');
  const sup = P('operator');
  const stores = P('stores');

  /* Effective standard cost run per product (version 1), each through the real approval chain. */
  const runs: CostRun[] = [];
  const approvals: ApprovalRecord[] = [];
  const stds: Record<string, StandardCostResult> = {};
  // Order matters: U-bend takes the CF tube's standard cost.
  for (const pid of ['4156768', '4156801', '4156802', '4156803']) {
    const { routing, result } = computeStd(masters, pid);
    stds[pid] = result;
    const runId = `RUN-${pid}-v1`;
    const rec = approvedRecord(ctx, 'stdCostRun', `Standard cost ${pid} v1`, `Initial standard cost run for ${pid}`, { runId, productId: pid }, analyst, [manager, finance]);
    approvals.push(rec);
    runs.push({
      id: runId, productId: pid, version: 1, status: 'Effective', approvalId: rec.id, snapshot: snapshotFor(masters, routing), result,
      supersedes: null, createdBy: analyst.uid, createdAt: iso('2026-04-01'), effectiveFrom: '2026-04-01', note: 'Opening standard for FY 2026-27',
    });
  }
  const runOf = (pid: string): CostRun => runs.find((r) => r.productId === pid)!;

  /* Stock: receipts, then issues for the seeded work orders. */
  const ledger: LedgerState = { balances: {}, posted: {} };
  const movements: Movement[] = [];
  const post = (m: Movement): void => {
    const r = applyMovement(ledger, m, [], PARAMS.workingPeriod);
    if (!r.ok) throw new Error(`seed movement ${m.id}: ${r.errors.join('; ')}`);
    movements.push({ ...m, status: 'Posted' });
  };
  for (const h of HEATS) post(movement(`RCV|${h.id}`, 'receipt', h.receivedKg, h.id, stores.uid, iso(h.receivedOn)));

  /* Work orders and entries. */
  const workOrders: WorkOrderRec[] = [];
  const entries: ProdEntry[] = [];
  const meta = (by: string, at: string) => ({ createdBy: by, createdAt: at, updatedBy: by, updatedAt: at, version: 1 });
  const wo = (
    id: string, productId: string, qty: number, customer: string, heatId: string, status: WorkOrderRec['status'], extra: Partial<WorkOrderRec> = {},
  ): WorkOrderRec => ({
    id, plantId: PARAMS.plantId, productId, grade: PRODUCTS.find((p) => p.id === productId)?.alloy ?? '', plannedQty: qty, uom: 'kg', status,
    materialReady: status !== 'Draft', qualityClear: status === 'Completed' || status === 'Closed', holdReason: null,
    customer, period: PARAMS.workingPeriod, stdRunId: runOf(productId).id, heatId, rmIssuedKg: 0, orderNo: `SO-${id.slice(-3)}`,
    ...meta(prod.uid, iso('2026-09-01')), ...extra,
  });

  // WO-2609-001: P1, completed, 985 kg good against a 1000 kg order.
  {
    const g = genEntries('WO-2609-001', stds['4156768']!, 985, 12, '2026-09-02', sup.uid, [1, 1.03, 0.98, 1.12, 1.05, 1.08, 0.97, 1.15, 1.02, 1, 1.06, 1]);
    entries.push(...g.entries);
    post(movement('ISS|WO-2609-001|H-0771', 'issue', g.rmIssued, 'H-0771', stores.uid, iso('2026-09-02')));
    workOrders.push(wo('WO-2609-001', '4156768', 1000, 'C-A', 'H-0771', 'Completed', { rmIssuedKg: g.rmIssued }));
  }
  // WO-2609-004: P1, in progress, stuck after pickling since July (WIP ageing).
  {
    const g = genEntries('WO-2609-004', stds['4156768']!, 590, 9, '2026-07-12', sup.uid, [1, 1.02, 1.04, 1.1, 1.0, 1.06, 1.01, 1.08, 1.03]);
    entries.push(...g.entries);
    post(movement('ISS|WO-2609-004|H-0772', 'issue', g.rmIssued, 'H-0772', stores.uid, iso('2026-07-12')));
    workOrders.push(wo('WO-2609-004', '4156768', 600, 'C-C', 'H-0772', 'InProgress', { rmIssuedKg: g.rmIssued }));
  }
  // WO-2609-002: P2 (CF), in progress after operation 4.
  {
    const g = genEntries('WO-2609-002', stds['4156801']!, 800, 4, '2026-09-14', sup.uid, [1, 1.04, 0.97, 1.09]);
    entries.push(...g.entries);
    post(movement('ISS|WO-2609-002|H-0801', 'issue', g.rmIssued, 'H-0801', stores.uid, iso('2026-09-14')));
    workOrders.push(wo('WO-2609-002', '4156801', 800, 'C-B', 'H-0801', 'InProgress', { rmIssuedKg: g.rmIssued }));
  }
  // WO-2609-003: P3 (HF), released, material reserved, nothing issued yet.
  workOrders.push(wo('WO-2609-003', '4156802', 1500, 'C-C', 'H-0901', 'Released'));
  // WO-2609-005: P4 (U-bend), draft.
  workOrders.push(wo('WO-2609-005', '4156803', 400, 'C-D', 'H-0951', 'Draft', { materialReady: false }));

  /* Pending approvals so the inbox is alive: a rate change waiting for the Costing Manager. */
  const pil = masters.cards['820410309']!;
  approvals.push(approvedRecord(
    ctx, 'rateChange', 'Pilgering budget refresh +6% variable', 'Power tariff revision: variable pool of 820410309 up 6%',
    { costCentre: '820410309', baseVersion: pil.version, next: { poolVariable: Math.round(pil.poolVariable * 1.06), poolFixed: pil.poolFixed, budgetHours: pil.budgetHours, allocatedInFixed: pil.allocatedInFixed } },
    analyst, [manager, finance], 0,
  ));

  /* Month data per real cost centre (ASSUMPTION): availability, loading, breakdown, budget vs actual. */
  const real = Object.values(masters.cards).filter((c) => /^82041/.test(c.costCentre));
  const ccMonth: CcMonth[] = real.map((c) => {
    const budgeted = Math.round(c.budgetHours / 12);
    const scheduled = Math.round(budgeted * 1.18);
    const available = Math.round(scheduled * 0.93);
    const k = frac(c.costCentre);
    return {
      costCentre: c.costCentre, scheduledHrs: scheduled, availableHrs: available,
      productiveHrs: Math.round(available * (0.7 + k * 0.16)), breakdownHrs: Math.round(available * (0.02 + frac(c.name) * 0.05)),
      changeoverHrs: Math.round(available * 0.04), budgetedHrs: budgeted,
      actualCost: Math.round(((c.poolVariable + c.poolFixed) / 12) * (0.97 + k * 0.09)),
    };
  });

  /* Service pools to allocate (ASSUMPTION amounts, drivers from manual §15.2 and §16.4). */
  const recv = ['820410309', '820410310', '820410151', '820410300', '820410301', '820410302', '820410352', '820410354', '820410336', '820410335'];
  const qty = (f: (cc: string) => number): Record<string, number> => Object.fromEntries(recv.map((cc) => [cc, f(cc)]));
  const prodHrs = (cc: string): number => ccMonth.find((m) => m.costCentre === cc)?.productiveHrs ?? 0;
  const pools: AllocationPool[] = [
    { id: 'POOL-MAINT', costCentre: '820410171', name: 'Mechanical Maintenance', amount: 1850000, driver: 'Machine hours (productive)', quantities: qty(prodHrs) },
    { id: 'POOL-QC', costCentre: '820410415', name: 'QUALITY', amount: 920000, driver: 'Test hours', quantities: qty((cc) => (['820410336', '820410335', '820410354'].includes(cc) ? 120 + Math.round(frac(cc) * 80) : 0)) },
    { id: 'POOL-SCM', costCentre: '820410319', name: 'Stores', amount: 640000, driver: 'Tonnes handled', quantities: qty((cc) => 20 + Math.round(frac(`${cc}s`) * 140)) },
    { id: 'POOL-HR', costCentre: '820410131', name: 'HR, IR & Admin', amount: 760000, driver: 'Headcount', quantities: qty((cc) => 6 + Math.round(frac(`${cc}h`) * 22)) },
    { id: 'POOL-EHS', costCentre: '820410181', name: 'Environment Safety', amount: 210000, driver: 'Headcount', quantities: qty((cc) => 6 + Math.round(frac(`${cc}h`) * 22)) },
  ];

  /* SOPIC invoices for September (ASSUMPTION) priced over standard cost. */
  const price = (pid: string): number => Math.round((stds[pid]?.total ?? 0) * (PARAMS.markup[pid] ?? 1.2) * 100) / 100;
  const prodAcct = (pid: string): string => PRODUCTS.find((p) => p.id === pid)?.productAccount ?? '';
  const inv = (no: string, d: string, cust: string, pid: string, kg: number, pc: string, dispatch?: number): SopicInvoice => ({
    invoiceNo: no, date: d, customerId: cust, customerName: '', orderNo: `SO-${no.slice(-4)}`, productId: pid, productAccount: prodAcct(pid),
    qty: Math.round(Math.abs(kg) / 6), netWeight: kg, value: Math.round(kg * price(pid) * 100) / 100, profitCentre: pc, dispatchKg: dispatch ?? kg,
  });
  const invoices: SopicInvoice[] = [
    inv('INV-26-1001', '2026-09-03', 'C-A', '4156768', 5200, '514'),
    inv('INV-26-1002', '2026-09-05', 'C-B', '4156801', 4100, '514'),
    inv('INV-26-1003', '2026-09-08', 'C-C', '4156802', 6800, '513'),
    inv('INV-26-1004', '2026-09-12', 'C-A', '4156768', 3100, '514', 3000),
    inv('INV-26-1005', '2026-09-15', 'C-D', '4156803', 1250, '517'),
    inv('0', '2026-09-16', 'C-B', '4156801', 900, '514'),
    inv('INV-26-1007', '2026-09-19', 'C-C', '4156802', 2400, '513'),
    inv('INV-26-1008', '2026-09-22', 'C-B', '4156803', 800, '517'),
    inv('', '2026-09-24', 'C-D', '4156768', 650, '514'),
    inv('INV-26-1010', '2026-09-26', 'C-A', '4156801', 2700, '999'),
    inv('INV-26-1011', '2026-09-30', 'C-C', '4156768', 1900, '514'),
    inv('INV-26-CN-01', '2026-09-28', 'C-B', '4156801', -300, '514'),
  ].map((r) => ({ ...r, customerName: ({ 'C-A': 'Customer A (boiler OEM)', 'C-B': 'Customer B (heat exchanger OEM)', 'C-C': 'Customer C (oil & gas EPC)', 'C-D': 'Customer D (export distributor)' } as Record<string, string>)[r.customerId] ?? r.customerId }));
  // Ledger (ASSUMPTION): has every invoice except the blank-number one (cancelled) and the 30-Sep one (posted 01-Oct).
  const ledgerSales = Math.round(invoices.filter((r, i) => i !== 8 && i !== 10).reduce((s, r) => s + r.value, 0) * 100) / 100;
  const cut = invoices[10]!;
  const timing: ScenarioData['timing'] = [
    { id: 'T1', kind: 'sales', description: `Cut-off: ${cut.invoiceNo} dated 30-Sep is posted in the ledger on 01-Oct`, amount: cut.value, explained: false, note: '' },
    { id: 'T2', kind: 'dispatch', description: 'INV-26-1004: 100 kg invoiced but dispatched on 01-Oct', amount: 100, explained: false, note: '' },
  ];

  const seed: ScenarioData = {
    masters, approvals, runs, workOrders, entries, heats: HEATS.map((h) => ({ ...h })), ledger, movements,
    investigations: [], pools, ccMonth, allocationOverrides: {}, allocationPosted: {},
    invoices, ledgerSales, timing, resolutions: {},
    close: {
      '202609': { period: '202609', manual: {}, locked: false, signOffApprovalId: null, unlockApprovalId: null, lockedAt: null },
    },
    lockedPeriods: [...PARAMS.closedPeriods],
    wipAdjustments: [], abnormalLosses: [],
    audit: ctx.audit, counter: ctx.counter,
  };
  for (const p of PARAMS.closedPeriods) {
    seed.close[p] = { period: p, manual: {}, locked: true, signOffApprovalId: null, unlockApprovalId: null, lockedAt: iso(`${p.slice(0, 4)}-${String(Number(p.slice(4)) + 1).padStart(2, '0')}-12`) };
  }
  void PROFIT_CENTRES;
  void PERSONAS;
  void balanceKey;
  return seed;
}
