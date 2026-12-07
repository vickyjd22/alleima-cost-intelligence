/**
 * End-to-end scenario tests: the demo script of the guide, run against the real store, engine
 * and workflow. Each test asserts the headline numbers and the control that should fire.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { useScenario, type StoreActor } from './scenario';
import { personaById } from '../domain/personas';
import { scenarioStatus, allocationView, closeFacts, kpis, pendingFor, profitRows, reconView, varianceRows, wipRows, woActual, chainGaps, rmTie } from './selectors';
import { CALENDAR, ANNEX_B, ENHANCED, closeReadiness } from '../domain/close';
import { SCENARIOS } from '../domain/scenarios';
import { effectiveRun } from './helpers';

const who = (id: string): StoreActor => { const p = personaById(id)!; return { uid: p.uid, name: p.name, title: p.title, roles: p.roles }; };
const analyst = who('costing-analyst');
const manager = who('costing-manager');
const finance = who('finance-controller');
const plant = who('plant-head');
const prod = who('production-manager');
const eng = who('engineering');
const sup = who('operator');
const stores = who('stores');
const quality = who('quality');
const st = () => useScenario.getState();
const near = (a: number, b: number, t = 0.02): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(t);

/** Approve a record through its whole chain with the given approvers. */
function approveAll(id: string, approvers: StoreActor[]): void {
  for (const a of approvers) {
    const rec = st().approvals.find((x) => x.id === id)!;
    const r = st().decideRecord(a, id, 'approve', 'ok', rec.version);
    expect(r.errors).toEqual([]);
  }
}

beforeEach(() => st().reset());

describe('seed', () => {
  it('has four effective standard costs and slide 115 is 64.81', () => {
    expect(st().runs.filter((r) => r.status === 'Effective')).toHaveLength(4);
    near(effectiveRun(st().runs, '4156768')!.result.total, 64.81);
  });
  it('has a pending rate change waiting on the Costing Manager, not on the analyst', () => {
    expect(pendingFor(st(), manager.uid, manager.roles).some((r) => r.kind === 'rateChange')).toBe(true);
    expect(pendingFor(st(), finance.uid, finance.roles).some((r) => r.kind === 'rateChange')).toBe(false);
  });
  it('stock, production chains and issues reconcile', () => {
    expect(rmTie(st()).ok).toBe(true);
    expect(chainGaps(st())).toEqual([]);
  });
});

describe('scenario 2: rate change approval moves standard cost only after approval', () => {
  it('runs the chain, bumps the rate card and creates a superseding run', () => {
    const rate = st().approvals.find((a) => a.kind === 'rateChange')!;
    const before = effectiveRun(st().runs, '4156801')!;
    const cardBefore = st().masters.cards['820410309']!;
    expect(st().decideRecord(analyst, rate.id, 'approve', '', rate.version).ok).toBe(false); // APR-01
    approveAll(rate.id, [manager, finance]);
    const cardAfter = st().masters.cards['820410309']!;
    expect(cardAfter.version).toBe(cardBefore.version + 1);
    expect(cardAfter.poolVariable).toBeGreaterThan(cardBefore.poolVariable);
    // effective run is unchanged until a new run is approved (COST-02)
    expect(effectiveRun(st().runs, '4156801')!.result.total).toBe(before.result.total);

    const created = st().raiseRun(analyst, '4156801', 'after rate change');
    expect(created.ok).toBe(true);
    const run = st().runs.find((r) => r.id === created.id)!;
    expect(run.result.total).toBeGreaterThan(before.result.total);
    expect(run.supersedes).toBe(before.id);
    const sub = st().submit(analyst, run.approvalId!);
    expect(sub.ok).toBe(true);
    approveAll(run.approvalId!, [manager, finance]);
    expect(st().runs.find((r) => r.id === run.id)!.status).toBe('Effective');
    expect(st().runs.find((r) => r.id === before.id)!.status).toBe('Superseded');
  });
  it('an effective run is immutable', () => {
    const eff = effectiveRun(st().runs, '4156768')!;
    const r = st().recalculateRun(analyst, eff.id);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/COST-02/);
  });
  it('a second open run for the same product is refused', () => {
    expect(st().raiseRun(analyst, '4156768', 'a').ok).toBe(true);
    expect(st().raiseRun(analyst, '4156768', 'b').ok).toBe(false);
  });
  it('only a costing maker can raise a run', () => {
    expect(st().raiseRun(finance, '4156768', 'x').ok).toBe(false);
  });
});

describe('scenario 3: productivity change, reject, revise, resubmit', () => {
  it('follows the guide: reject needs a comment, revise bumps version, stale review is blocked', () => {
    const tid = 'PT-CF-3';
    const base = st().masters.tables[tid]!.flat!;
    const raised = st().raiseProductivityChange(eng, tid, { flat: 1500 }, 'new furnace pace');
    expect(raised.ok).toBe(true);
    const id = raised.id!;
    expect(st().submit(eng, id).ok).toBe(true);
    const v1 = st().approvals.find((a) => a.id === id)!.version;
    expect(st().decideRecord(prod, id, 'reject', '', v1).ok).toBe(false);
    expect(st().decideRecord(prod, id, 'reject', 'above theoretical pace', v1).ok).toBe(true);
    expect(st().approvals.find((a) => a.id === id)!.status).toBe('Rejected');
    expect(st().reviseApproval(eng, id, { summary: 'evidence attached', payload: { change: { flat: 1100 } } }).ok).toBe(true);
    expect(st().submit(eng, id).ok).toBe(true);
    const stale = st().decideRecord(prod, id, 'approve', '', v1);
    expect(stale.ok).toBe(false);
    expect(stale.errors[0]).toMatch(/APR-02/);
    approveAll(id, [prod, manager, finance]);
    const t = st().masters.tables[tid]!;
    expect(t.flat).toBe(1100);
    expect(t.flat).not.toBe(base);
    expect(t.version).toBe(2);
  });
  it('validates input before raising', () => {
    expect(st().raiseProductivityChange(eng, 'PT-CF-3', { flat: 0 }, 'x').ok).toBe(false);
    expect(st().raiseProductivityChange(eng, 'PT-CF-3', { flat: 900 }, '').ok).toBe(false);
    expect(st().raiseRateChange(analyst, '820410309', { budgetHours: 0, poolVariable: 1, poolFixed: 1, allocatedInFixed: 0 }).ok).toBe(false);
  });
});

describe('work orders, stock and production entry', () => {
  it('creates, gates and runs a work order through operations', () => {
    const c = st().createWorkOrder(prod, { productId: '4156801', qty: 500, customer: 'C-A', heatId: 'H-0801' });
    expect(c.ok).toBe(true);
    const id = c.id!;
    expect(st().moveWorkOrder(prod, id, 'ReadyForReview').ok).toBe(true);
    const noMat = st().moveWorkOrder(prod, id, 'Released');
    expect(noMat.ok).toBe(false);
    expect(noMat.errors.join(' ')).toMatch(/WO-01/);
    expect(st().reserveMaterial(stores, id).ok).toBe(true);
    expect(st().moveWorkOrder(prod, id, 'Released').ok).toBe(true);

    expect(st().issueMaterial(prod, id, 100).ok).toBe(false); // wrong role
    expect(st().issueMaterial(stores, id, 99999).errors.join(' ')).toMatch(/Insufficient|stock/i);
    expect(st().issueMaterial(stores, id, 600).ok).toBe(true);

    const e1 = { woId: id, seq: 1, inputKg: 600, goodKg: 590, scrapKg: 6, rejectKg: 2, reworkKg: 0, hours: 0.5 };
    expect(st().postEntry(sup, { ...e1, inputKg: 700 }).errors.join(' ')).toMatch(/exceeds/);
    expect(st().postEntry(sup, { ...e1, goodKg: 650 }).errors.join(' ')).toMatch(/conservation|exceed/i);
    expect(st().postEntry(sup, { ...e1, seq: 2, inputKg: 590, goodKg: 580, scrapKg: 0, rejectKg: 0 }).errors.join(' ')).toMatch(/no entry yet/);
    expect(st().postEntry(sup, e1).ok).toBe(true);
    expect(st().workOrders.find((w) => w.id === id)!.status).toBe('InProgress');
    expect(st().postEntry(sup, e1).ok).toBe(false); // duplicate op
    expect(st().postEntry(sup, { ...e1, seq: 2, inputKg: 595, goodKg: 590, scrapKg: 0, rejectKg: 0 }).errors.join(' ')).toMatch(/exceeds/);
    expect(st().postEntry(sup, { ...e1, seq: 2, inputKg: 590, goodKg: 585, scrapKg: 0, rejectKg: 0, hours: 0 }).errors.join(' ')).toMatch(/hours/);
    expect(st().postEntry(sup, { ...e1, seq: 2, inputKg: 590, goodKg: 585, scrapKg: 0, rejectKg: 0, hours: 0.2 }).ok).toBe(true);
  });
  it('completion needs quality clearance (WO-03)', () => {
    const wo = st().workOrders.find((w) => w.status === 'InProgress')!;
    const blocked = st().moveWorkOrder(prod, wo.id, 'Completed');
    expect(blocked.ok).toBe(false);
    expect(blocked.errors.join(' ')).toMatch(/WO-03/);
    expect(st().clearQuality(quality, wo.id).ok).toBe(true);
    expect(st().moveWorkOrder(prod, wo.id, 'Completed').ok).toBe(true);
  });
  it('a work order needs an effective standard cost', () => {
    const rid = effectiveRun(st().runs, '4156803')!.id;
    st().runs.find((r) => r.id === rid);
    useScenario.setState({ runs: st().runs.map((r) => (r.id === rid ? { ...r, status: 'Superseded' as const } : r)) });
    expect(st().createWorkOrder(prod, { productId: '4156803', qty: 10, customer: 'C-A', heatId: 'H-0951' }).ok).toBe(false);
  });
});

describe('scenario 4: variances and investigation', () => {
  it('components add up to standard of actual output minus actual', () => {
    const wo = st().workOrders.find((w) => w.id === 'WO-2609-001')!;
    const a = woActual(st(), wo)!;
    near(a.stdTotalForActualOutput - a.actualTotal, a.variances.total, 0.1);
    near(a.variances.materialPrice + a.variances.materialUsage + a.variances.scrapRecovery + a.variances.efficiency, a.variances.total, 0.05);
    expect(a.goodOutputKg).toBe(985);
    expect(varianceRows(st()).filter((v) => v.woId === wo.id)).toHaveLength(4);
  });
  it('a material variance goes through owner and finance closure', () => {
    const mat = varianceRows(st()).find((v) => v.material);
    expect(mat, 'seed should contain a material variance').toBeDefined();
    const r = st().raiseInvestigation(analyst, mat!.woId, mat!.category, mat!.baseline, mat!.actual, mat!.amount);
    expect(r.ok).toBe(true);
    const inv = st().investigations.find((i) => i.id === r.id)!;
    expect(st().raiseInvestigation(analyst, mat!.woId, mat!.category, 1, 1, 0).ok).toBe(false); // duplicate
    expect(st().submit(analyst, inv.approvalId).ok).toBe(true);
    expect(st().updateInvestigation(prod, inv.id, { owner: 'Production', rootCause: 'bar short length', corrective: 'supplier claim', due: '2026-10-31' }).ok).toBe(true);
    approveAll(inv.approvalId, [prod, finance]);
    expect(st().approvals.find((a) => a.id === inv.approvalId)!.status).toBe('Approved');
  });
});

describe('scenario 5: WIP, allocation and reconciliation', () => {
  it('ages the stuck lot and values it at standard stage cost', () => {
    const rows = wipRows(st());
    const stuck = rows.find((r) => r.wo.id === 'WO-2609-004')!;
    expect(stuck.days).toBeGreaterThan(60);
    expect(['61-90', '>90']).toContain(stuck.bucket);
    expect(stuck.stage.value).toBeGreaterThan(0);
  });
  it('a WIP write-off changes the carrying value only after approval', () => {
    const before = wipRows(st()).find((r) => r.wo.id === 'WO-2609-004')!.carrying;
    const r = st().raiseWipAdjustment(prod, 'WO-2609-004', -5000, 'damaged tubes');
    expect(r.ok).toBe(true);
    expect(st().raiseWipAdjustment(prod, 'WO-2609-004', -5000, '').ok).toBe(false);
    expect(st().submit(prod, r.id!).ok).toBe(true);
    expect(wipRows(st()).find((x) => x.wo.id === 'WO-2609-004')!.carrying).toBe(before);
    approveAll(r.id!, [manager, finance]);
    near(wipRows(st()).find((x) => x.wo.id === 'WO-2609-004')!.carrying, before - 5000, 0.01);
  });
  it('allocation balances and posts; an unbalanced pool blocks posting', () => {
    expect(allocationView(st()).gate.balanced).toBe(true);
    const ov = st().raiseAllocationOverride(analyst, 'POOL-MAINT', '820410309', 1, 'test');
    expect(ov.ok).toBe(true);
    expect(st().submit(analyst, ov.id!).ok).toBe(true);
    approveAll(ov.id!, [finance]);
    expect(allocationView(st()).gate.balanced).toBe(false);
    const blocked = st().postAllocation(analyst, '202609');
    expect(blocked.ok).toBe(false);
    expect(blocked.errors[0]).toMatch(/V007/);
  });
  it('allocation posts once when balanced', () => {
    expect(st().postAllocation(analyst, '202609').ok).toBe(true);
    expect(st().postAllocation(analyst, '202609').ok).toBe(false);
  });
  it('sales reconciliation: exceptions open at first, closed after resolution', () => {
    let v = reconView(st());
    expect(v.closed).toBe(false);
    expect(v.invalid.length).toBe(2);
    expect(v.pcOpen.length).toBe(1);
    expect(st().resolveInvoice(analyst, '5', { action: 'valid', ref: '', note: 'x' }).ok).toBe(false); // needs reference
    expect(st().resolveInvoice(finance, '5', { action: 'valid', ref: 'INV-26-1006', note: 'billing doc found' }).ok).toBe(true);
    expect(st().resolveInvoice(finance, '8', { action: 'cancelled', ref: 'n/a', note: 'cancelled before posting' }).ok).toBe(true);
    expect(st().resolveInvoice(finance, '9', { action: 'pc', ref: '514', note: 'wrong PC keyed', newPc: '514' }).ok).toBe(true);
    v = reconView(st());
    expect(v.invalid.length + v.pcOpen.length).toBe(0);
    expect(v.closed).toBe(false); // timing differences still open
    expect(Math.abs(v.residualValue)).toBeGreaterThan(0.5);
    expect(st().explainTiming(finance, 'T1', 'posted 01-Oct, owner Finance').ok).toBe(true);
    expect(st().explainTiming(finance, 'T2', 'dispatched 01-Oct, owner SCM').ok).toBe(true);
    v = reconView(st());
    expect(v.closed).toBe(true);
    expect(Math.abs(v.residualValue)).toBeLessThan(0.5);
    expect(Math.abs(v.residualDispatch)).toBeLessThan(0.5);
    // margins now include the resolved invoices
    expect(profitRows(st()).length).toBe(v.matched.length);
  });
});

describe('scenario 6: month close, lock, unlock (PER-01)', () => {
  it('blocks sign-off, completes everything, locks, refuses postings, unlocks', () => {
    // blocked at the start
    const first = closeReadiness(st().close['202609']!.manual, closeFacts(st(), '202609'));
    expect(first.ready).toBe(false);
    expect(st().raiseCloseSignOff(analyst, '202609', first.blockers).ok).toBe(false);

    // resolve everything
    st().resolveInvoice(finance, '5', { action: 'valid', ref: 'INV-26-1006', note: 'ok' });
    st().resolveInvoice(finance, '8', { action: 'cancelled', ref: 'n/a', note: 'cancelled' });
    st().resolveInvoice(finance, '9', { action: 'pc', ref: '514', note: 'fixed', newPc: '514' });
    st().explainTiming(finance, 'T1', 'cut-off');
    st().explainTiming(finance, 'T2', 'timing');
    expect(st().postAllocation(analyst, '202609').ok).toBe(true);
    for (const v of varianceRows(st()).filter((x) => x.material)) {
      const r = st().raiseInvestigation(analyst, v.woId, v.category, v.baseline, v.actual, v.amount);
      expect(r.ok).toBe(true);
      st().updateInvestigation(prod, r.id!, { owner: 'Production' });
    }
    for (const id of [...CALENDAR, ...ENHANCED, ...ANNEX_B.filter((x) => !x.auto)].map((x) => x.id)) expect(st().tickClose(finance, '202609', id, true).ok).toBe(true);
    const ready = closeReadiness(st().close['202609']!.manual, closeFacts(st(), '202609'));
    expect(ready.blockers).toEqual([]);

    // sign-off chain: finance, then plant head; maker is the analyst
    const so = st().raiseCloseSignOff(analyst, '202609', ready.blockers);
    expect(so.ok).toBe(true);
    expect(st().submit(analyst, so.id!).ok).toBe(true);
    expect(st().decideRecord(plant, so.id!, 'approve', '', st().approvals.find((a) => a.id === so.id)!.version).ok).toBe(false); // wrong step role
    approveAll(so.id!, [finance, plant]);
    expect(st().lockedPeriods).toContain('202609');

    // PER-01
    const blocked = st().tryPost(analyst, '202609');
    expect(blocked.ok).toBe(false);
    expect(blocked.errors[0]).toMatch(/PER-01/);
    expect(st().createWorkOrder(prod, { productId: '4156801', qty: 10, customer: 'C-A', heatId: 'H-0801' }).errors.join(' ')).toMatch(/PER-01/);
    expect(st().tickClose(finance, '202609', 'D1', false).ok).toBe(false);

    // unlock needs a reason and two approvals
    expect(st().requestUnlock(analyst, '202609', '').ok).toBe(false);
    const un = st().requestUnlock(analyst, '202609', 'late vendor invoice');
    expect(un.ok).toBe(true);
    st().submit(analyst, un.id!);
    approveAll(un.id!, [finance, plant]);
    expect(st().lockedPeriods).not.toContain('202609');
    expect(st().tryPost(analyst, '202609').ok).toBe(true);
  });
  it('closed earlier periods are locked from the start', () => {
    expect(st().lockedPeriods).toEqual(expect.arrayContaining(['202607', '202608']));
    expect(st().requestUnlock(finance, '202609', 'x').ok).toBe(false); // not locked
  });
});

describe('KPIs and audit trail', () => {
  it('reports §23 KPIs with triggers', () => {
    const k = kpis(st());
    expect(k.map((x) => x.key)).toEqual(expect.arrayContaining(['rm', 'yield', 'conv', 'load', 'brk', 'rework', 'reject', 'wipage', 'margin', 'pool']));
    expect(k.find((x) => x.key === 'pool')!.status).toBe('ok');
    expect(k.find((x) => x.key === 'cons')!.status).toBe('na');
  });
  it('records who did what', () => {
    const before = st().audit.length;
    st().raiseRun(analyst, '4156801', 'audit test');
    expect(st().audit.length).toBeGreaterThan(before);
    expect(st().audit[st().audit.length - 1]!.actorName).toBe(analyst.name);
  });
  it('reset restores the sample', () => {
    st().raiseRun(analyst, '4156801', 'x');
    st().reset();
    expect(st().runs).toHaveLength(4);
  });
});

describe('guided scenarios reference real personas and screens', () => {
  it('every step names a persona and a route that exist', () => {
    for (const s of SCENARIOS) for (const step of s.steps) {
      expect(personaById(step.persona), `${s.id}: ${step.persona}`).toBeDefined();
      expect(step.route.length).toBeGreaterThan(2);
    }
    expect(SCENARIOS).toHaveLength(6);
  });
});

describe('demo scenarios can be re-prepared', () => {
  it('scenario 2: when the seeded Pilgering request was already decided, Prepare raises a fresh one for the manager', () => {
    const seeded = st().approvals.find((a) => a.kind === 'rateChange')!;
    expect(scenarioStatus(st(), 'rate-change').ready).toBe(true);
    approveAll(seeded.id, [manager, finance]);
    const used = scenarioStatus(st(), 'rate-change');
    expect(used.ready).toBe(false);
    expect(used.canPrepare).toBe(true);
    expect(pendingFor(st(), manager.uid, manager.roles).some((r) => r.kind === 'rateChange')).toBe(false);

    const p = st().prepareScenario('rate-change');
    expect(p.ok).toBe(true);
    expect(scenarioStatus(st(), 'rate-change').ready).toBe(true);
    const mine = pendingFor(st(), manager.uid, manager.roles).filter((r) => r.kind === 'rateChange');
    expect(mine).toHaveLength(1);
    expect(mine[0]!.title).toMatch(/Pilgering/);
    // it is a new +6% on the already-raised card, and preparing twice does not duplicate it
    expect(st().prepareScenario('rate-change').note).toMatch(/already open/);
    expect(pendingFor(st(), manager.uid, manager.roles).filter((r) => r.kind === 'rateChange')).toHaveLength(1);
    approveAll(mine[0]!.id, [manager, finance]);
    expect(st().masters.cards['820410309']!.version).toBe(3);
  });
  it('every scenario is ready on the sample data; reset restores it', () => {
    for (const sc of SCENARIOS) expect(scenarioStatus(st(), sc.id).ready, sc.id).toBe(true);
    st().postAllocation(analyst, '202609');
    expect(scenarioStatus(st(), 'wip-recon').ready).toBe(false);
    st().reset();
    expect(scenarioStatus(st(), 'wip-recon').ready).toBe(true);
  });
});
