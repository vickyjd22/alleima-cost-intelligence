import { describe, expect, it } from 'vitest';
import { CHAINS, decide, editRecord, newRecord, submitRecord, waitingOn, whyCannotDecide, withdrawRecord, type Actor } from './workflow';
import { PERSONAS, personaById } from './personas';
import { ANNEX_B, CALENDAR, ENHANCED, closeReadiness, evaluateChecklist, periodLockError, type AutoFacts } from './close';

const actor = (id: string): Actor => { const p = personaById(id)!; return { uid: p.uid, name: p.name, roles: p.roles }; };
const analyst = actor('costing-analyst');
const manager = actor('costing-manager');
const finance = actor('finance-controller');

const submitted = () => {
  const c = newRecord('AP-1', 'rateChange', 't', 's', { x: 1 }, analyst);
  return submitRecord(c.record!, analyst).record!;
};

describe('maker-checker (APR-01)', () => {
  it('only a maker role can raise a record', () => {
    expect(newRecord('A', 'rateChange', 't', 's', {}, finance).ok).toBe(false);
    expect(newRecord('A', 'rateChange', 't', 's', {}, analyst).ok).toBe(true);
  });
  it('the maker cannot approve their own request', () => {
    const r = submitted();
    expect(whyCannotDecide(r, analyst)).toMatch(/APR-01/);
    expect(decide(r, 'approve', analyst, r.version).ok).toBe(false);
  });
  it('a different person with the right role can', () => {
    const r = submitted();
    expect(whyCannotDecide(r, manager)).toBeNull();
    expect(decide(r, 'approve', manager, r.version).ok).toBe(true);
  });
  it('the wrong role cannot approve a step', () => {
    const r = submitted();
    expect(decide(r, 'approve', finance, r.version).ok).toBe(false);
  });
  it('chain runs step by step to Approved', () => {
    let r = submitted();
    expect(waitingOn(r)?.label).toBe('Costing review');
    r = decide(r, 'approve', manager, r.version).record!;
    expect(r.status).toBe('InReview');
    expect(waitingOn(r)?.label).toBe('Finance approval');
    r = decide(r, 'approve', finance, r.version).record!;
    expect(r.status).toBe('Approved');
    expect(waitingOn(r)).toBeNull();
  });
  it('the same person cannot approve two steps of one chain', () => {
    const c = newRecord('A', 'policyChange', 't', 's', {}, analyst).record!;
    let r = submitRecord(c, analyst).record!;
    const fin2: Actor = { uid: finance.uid, name: finance.name, roles: ['finance', 'management'] };
    r = decide(r, 'approve', fin2, r.version).record!;
    expect(decide(r, 'approve', fin2, r.version).ok).toBe(false);
  });
});

describe('rejection, revision and stale reviews (APR-02)', () => {
  it('reject needs a comment', () => {
    const r = submitted();
    expect(decide(r, 'reject', manager, r.version, '').ok).toBe(false);
    const rej = decide(r, 'reject', manager, r.version, 'evidence missing');
    expect(rej.ok).toBe(true);
    expect(rej.record!.status).toBe('Rejected');
    expect(waitingOn(rej.record!)?.label).toMatch(/resubmit/);
  });
  it('the maker revises (version bump) and resubmits', () => {
    const rej = decide(submitted(), 'reject', manager, 1, 'fix the pool').record!;
    const rev = editRecord(rej, { summary: 'fixed' }, analyst).record!;
    expect(rev.version).toBe(2);
    const again = submitRecord(rev, analyst);
    expect(again.ok).toBe(true);
    expect(again.record!.status).toBe('InReview');
    expect(again.record!.history.map((h) => h.action)).toContain('Resubmitted');
  });
  it('a decision made on an old version is blocked', () => {
    const rej = decide(submitted(), 'reject', manager, 1, 'fix').record!;
    const again = submitRecord(editRecord(rej, { summary: 'v2' }, analyst).record!, analyst).record!;
    const stale = decide(again, 'approve', manager, 1);
    expect(stale.ok).toBe(false);
    expect(stale.errors[0]).toMatch(/APR-02/);
    expect(decide(again, 'approve', manager, again.version).ok).toBe(true);
  });
  it('only the maker edits or withdraws', () => {
    const r = submitted();
    expect(editRecord(r, { summary: 'x' }, manager).ok).toBe(false);
    expect(withdrawRecord(r, manager).ok).toBe(false);
    expect(withdrawRecord(r, analyst).record!.status).toBe('Withdrawn');
  });
  it('an approved record cannot be edited', () => {
    let r = submitted();
    r = decide(r, 'approve', manager, r.version).record!;
    r = decide(r, 'approve', finance, r.version).record!;
    expect(editRecord(r, { summary: 'x' }, analyst).ok).toBe(false);
  });
  it('every action leaves an audit event and history entry', () => {
    const c = newRecord('A', 'rateChange', 't', 's', {}, analyst);
    expect(c.events).toHaveLength(1);
    const s = submitRecord(c.record!, analyst);
    expect(s.events[0]!.action).toBe('submitted');
    expect(s.record!.history.length).toBe(2);
  });
});

describe('chains match manual §22.2', () => {
  it('standard rate change: costing prepares, finance approves', () => {
    expect(CHAINS.rateChange.makerRoles).toEqual(['costing']);
    expect(CHAINS.rateChange.steps.map((s) => s.roles[0])).toEqual(['costing', 'finance']);
  });
  it('BOM/routing: engineering, operations, costing', () => {
    expect(CHAINS.bomRouting.makerRoles).toEqual(['engineering']);
    expect(CHAINS.bomRouting.steps.map((s) => s.roles[0])).toEqual(['productionMgr', 'costing']);
  });
  it('policy change ends with management; WIP adjustment ends with finance', () => {
    expect(CHAINS.policyChange.steps[CHAINS.policyChange.steps.length - 1]!.roles).toEqual(['management']);
    expect(CHAINS.wipAdjustment.steps[CHAINS.wipAdjustment.steps.length - 1]!.roles).toEqual(['finance']);
  });
  it('every chain can be completed by the demo personas with different people', () => {
    for (const def of Object.values(CHAINS)) {
      const maker = PERSONAS.find((p) => p.roles.some((r) => def.makerRoles.includes(r)))!;
      const used = new Set<string>([maker.uid]);
      for (const step of def.steps) {
        const who = PERSONAS.find((p) => !used.has(p.uid) && p.roles.some((r) => step.roles.includes(r)));
        expect(who, `${def.kind} step ${step.label}`).toBeDefined();
        used.add(who!.uid);
      }
    }
  });
});

describe('month close definitions (manual §20)', () => {
  const ok = (v: boolean) => ({ ok: v, detail: '' });
  const facts = (v: boolean): AutoFacts => ({ rmBalances: ok(v), productionChain: ok(v), wipTie: ok(v), allocation: ok(v), salesRecon: ok(v), profitability: ok(v), costFinancial: ok(v), variances: ok(v), wipValuation: ok(v) });
  it('has the 11 calendar rows (D+1 to D+12), 18 Annex B items and 5 enhanced controls', () => {
    expect(CALENDAR).toHaveLength(11);
    expect(ANNEX_B).toHaveLength(18);
    expect(ENHANCED).toHaveLength(5);
  });
  it('close is blocked while anything is open', () => {
    expect(closeReadiness({}, facts(true)).ready).toBe(false);
    expect(closeReadiness({}, facts(false)).blockers.length).toBeGreaterThan(closeReadiness({}, facts(true)).blockers.length);
  });
  it('ready only when automatic checks pass and every manual item is ticked', () => {
    const manual: Record<string, boolean> = {};
    [...CALENDAR, ...ENHANCED, ...ANNEX_B].forEach((x) => { manual[x.id] = true; });
    expect(closeReadiness(manual, facts(true)).ready).toBe(true);
    expect(closeReadiness(manual, facts(false)).ready).toBe(false);
    expect(evaluateChecklist(manual, facts(true)).every((i) => i.done)).toBe(true);
  });
  it('PER-01 refuses a posting into a locked period', () => {
    expect(periodLockError(['202608'], '202608')).toMatch(/PER-01/);
    expect(periodLockError(['202608'], '202609')).toBeNull();
  });
});
