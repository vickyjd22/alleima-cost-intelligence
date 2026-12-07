/**
 * Scenario store: the single source of truth of the demo (zustand, persisted to localStorage).
 * All state changes go through actions that enforce the manual's controls:
 *   APR-01/02 maker-checker, COST-02 immutable approved runs, WO-01/03, INV-02, PER-01.
 * Every action returns { ok, errors } so screens can show why something was refused.
 */
import { create } from 'zustand';
import type { Role } from '../lib/permissions';
import type { AuditEvent } from '../domain/types';
import { transitionWorkOrder } from '../domain/services';
import { applyMovement, balanceKey } from '../domain/services';
import type { Movement, WorkOrderStatus } from '../domain/types';
import {
  decide, editRecord, newRecord, submitRecord, withdrawRecord, CHAINS,
  type Actor, type ApprovalKind, type ApprovalRecord,
} from '../domain/workflow';
import type { CostRun, Investigation, ProdEntry, WorkOrderRec } from '../domain/model';
import { periodLockError } from '../domain/close';
import { hasErrors } from '../domain/standardCost/standardCost';
import type { RoutingOp, MaterialLine } from '../domain/standardCost/types';
import { computeStd, effectiveRun, snapshotFor } from './helpers';
import { buildSeed } from './seed';
import { STATE_VERSION, type InvoiceResolution, type ScenarioData } from './types';
import { ANNEX_B, CALENDAR, ENHANCED } from '../domain/close';
import { personaById } from '../domain/personas';
import { PARAMS } from '../data/alleima/masters';
import { allocationView } from './selectors';

export interface StoreActor extends Actor { title: string }
export interface Res { ok: boolean; errors: string[]; id?: string }

const ok = (id?: string): Res => ({ ok: true, errors: [], id });
const fail = (...errors: string[]): Res => ({ ok: false, errors });
const hasRole = (a: Actor, roles: Role[]): boolean => a.roles.some((r) => roles.includes(r));
const needRole = (a: Actor, roles: Role[], what: string): Res | null =>
  hasRole(a, roles) ? null : fail(`${what}: needs ${roles.join(' / ')}. Switch role to continue.`);

interface Actions {
  reset: () => void;
  // governed changes
  raiseRateChange: (a: StoreActor, costCentre: string, next: { budgetHours: number; poolVariable: number; poolFixed: number; allocatedInFixed: number }, title?: string, summary?: string) => Res;
  raiseProductivityChange: (a: StoreActor, tableId: string, change: { flat?: number; cells?: { r: number; c: number; v: number }[] }, reason: string) => Res;
  raiseRoutingChange: (a: StoreActor, routingId: string, next: { materials: MaterialLine[]; ops: RoutingOp[] }, reason: string) => Res;
  raiseRun: (a: StoreActor, productId: string, note: string) => Res;
  recalculateRun: (a: StoreActor, runId: string) => Res;
  raisePolicyChange: (a: StoreActor, title: string, summary: string) => Res;
  /** Maker edits a Draft or Rejected record (version bump, APR-02) before resubmitting. */
  reviseApproval: (a: StoreActor, id: string, patch: { summary?: string; payload?: Record<string, unknown> }) => Res;
  submit: (a: StoreActor, id: string) => Res;
  decideRecord: (a: StoreActor, id: string, decision: 'approve' | 'reject', comment: string, reviewedVersion: number) => Res;
  withdraw: (a: StoreActor, id: string) => Res;
  // production
  createWorkOrder: (a: StoreActor, input: { productId: string; qty: number; customer: string; heatId: string }) => Res;
  moveWorkOrder: (a: StoreActor, id: string, to: WorkOrderStatus, comment?: string) => Res;
  reserveMaterial: (a: StoreActor, id: string) => Res;
  clearQuality: (a: StoreActor, id: string) => Res;
  issueMaterial: (a: StoreActor, woId: string, kg: number) => Res;
  receiveMaterial: (a: StoreActor, heatId: string, kg: number) => Res;
  postEntry: (a: StoreActor, e: Omit<ProdEntry, 'id' | 'at' | 'by'>) => Res;
  // variances, adjustments
  raiseInvestigation: (a: StoreActor, woId: string, category: Investigation['category'], baseline: number, actual: number, amount: number) => Res;
  updateInvestigation: (a: StoreActor, id: string, patch: Partial<Pick<Investigation, 'rootCause' | 'corrective' | 'owner' | 'due'>>) => Res;
  raiseWipAdjustment: (a: StoreActor, woId: string, amount: number, reason: string) => Res;
  raiseAbnormalLoss: (a: StoreActor, woId: string, kg: number, reason: string) => Res;
  // allocation, reconciliation
  raiseAllocationOverride: (a: StoreActor, poolId: string, costCentre: string, amount: number, reason: string) => Res;
  postAllocation: (a: StoreActor, period: string) => Res;
  resolveInvoice: (a: StoreActor, key: string, r: Omit<InvoiceResolution, 'by'>) => Res;
  explainTiming: (a: StoreActor, id: string, note: string) => Res;
  // close
  tickClose: (a: StoreActor, period: string, id: string, value: boolean) => Res;
  raiseCloseSignOff: (a: StoreActor, period: string, readyBlockers: string[]) => Res;
  requestUnlock: (a: StoreActor, period: string, reason: string) => Res;
  /** Recreate the starting condition of a demo scenario without wiping other data. */
  prepareScenario: (id: string) => Res & { note?: string };
  /** Attempt a posting in a period; used by the demo to prove PER-01. */
  tryPost: (a: StoreActor, period: string) => Res;
}

export type ScenarioStore = ScenarioData & Actions;

/* ------------------------------------------------------------ Persistence -- */

const KEY = 'alleima-cost-v2';
const DATA_KEYS: (keyof ScenarioData)[] = [
  'masters', 'approvals', 'runs', 'workOrders', 'entries', 'heats', 'ledger', 'movements', 'investigations', 'pools', 'ccMonth',
  'allocationOverrides', 'allocationPosted', 'invoices', 'ledgerSales', 'timing', 'resolutions', 'close', 'lockedPeriods',
  'wipAdjustments', 'abnormalLosses', 'audit', 'counter',
];
const hasStorage = (): boolean => typeof globalThis !== 'undefined' && typeof (globalThis as { localStorage?: Storage }).localStorage !== 'undefined';

function load(): ScenarioData {
  if (hasStorage()) {
    try {
      const raw = (globalThis as { localStorage: Storage }).localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { v?: number; data?: ScenarioData };
        if (parsed.v === STATE_VERSION && parsed.data) return parsed.data;
      }
    } catch { /* fall through to seed */ }
  }
  return buildSeed();
}

function pick(s: ScenarioStore): ScenarioData {
  const out: Record<string, unknown> = {};
  for (const k of DATA_KEYS) out[k] = s[k];
  return out as unknown as ScenarioData;
}

/* ------------------------------------------------------------------ Store -- */

export const useScenario = create<ScenarioStore>()((set, get) => {
  const nextId = (prefix: string): string => {
    const n = get().counter + 1;
    set({ counter: n });
    return `${prefix}-${String(n).padStart(4, '0')}`;
  };

  const toLog = (a: StoreActor, events: AuditEvent[]): ScenarioData['audit'] =>
    events.map((e) => ({ ...e, actorName: a.name, role: a.title }));

  const record = (a: StoreActor, events: AuditEvent[]): void => {
    if (events.length) set((s) => ({ audit: [...s.audit, ...toLog(a, events)] }));
  };
  const note = (a: StoreActor, action: string, entity: string, entityId: string, detail: string): void =>
    record(a, [{ id: `${entity}-${entityId}-${Date.now()}`, at: new Date().toISOString(), actorUid: a.uid, action, entity, entityId, detail }]);

  const putApproval = (rec: ApprovalRecord): void =>
    set((s) => ({ approvals: s.approvals.some((x) => x.id === rec.id) ? s.approvals.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...s.approvals] }));

  const getApproval = (id: string): ApprovalRecord | undefined => get().approvals.find((x) => x.id === id);

  const create = (a: StoreActor, kind: ApprovalKind, title: string, summary: string, payload: Record<string, unknown>, period?: string): Res & { record?: ApprovalRecord } => {
    const id = nextId('AP');
    const r = newRecord(id, kind, title, summary, payload, a, period);
    if (!r.ok || !r.record) return fail(...r.errors);
    putApproval(r.record);
    record(a, r.events);
    return { ...ok(id), record: r.record };
  };

  /** Mirror an approval's progress into the run it governs. */
  const syncRun = (rec: ApprovalRecord): void => {
    if (rec.kind !== 'stdCostRun') return;
    const runId = String(rec.payload.runId ?? '');
    set((s) => ({
      runs: s.runs.map((r) => {
        if (r.id !== runId) return r;
        if (rec.status === 'InReview') return { ...r, status: 'InReview' };
        if (rec.status === 'Rejected') return { ...r, status: 'Rejected' };
        if (rec.status === 'Draft') return { ...r, status: 'Draft' };
        return r;
      }),
    }));
  };

  /** Side effects when the last approval step is given. */
  const applyApproved = (a: StoreActor, rec: ApprovalRecord): void => {
    const p = rec.payload;
    switch (rec.kind) {
      case 'rateChange': {
        const cc = String(p.costCentre);
        const next = p.next as { budgetHours: number; poolVariable: number; poolFixed: number; allocatedInFixed: number };
        set((s) => {
          const cur = s.masters.cards[cc];
          if (!cur) return {};
          return { masters: { ...s.masters, cards: { ...s.masters.cards, [cc]: { ...cur, ...next, version: cur.version + 1 } } } };
        });
        note(a, 'rate card applied', 'rateCard', cc, `v${(get().masters.cards[cc]?.version ?? 0)}`);
        break;
      }
      case 'productivityChange': {
        const id = String(p.tableId);
        const change = p.change as { flat?: number; cells?: { r: number; c: number; v: number }[] };
        set((s) => {
          const cur = s.masters.tables[id];
          if (!cur) return {};
          const values = cur.values.map((row) => [...row]);
          for (const cell of change.cells ?? []) if (values[cell.r]) values[cell.r]![cell.c] = cell.v;
          const nextT = { ...cur, values, flat: change.flat ?? cur.flat, version: cur.version + 1, source: cur.source };
          return { masters: { ...s.masters, tables: { ...s.masters.tables, [id]: nextT } } };
        });
        note(a, 'productivity table applied', 'productivityTable', id, `v${get().masters.tables[id]?.version ?? 0}`);
        break;
      }
      case 'bomRouting': {
        const id = String(p.routingId);
        const next = p.next as { materials: MaterialLine[]; ops: RoutingOp[] };
        set((s) => ({
          masters: {
            ...s.masters,
            routings: s.masters.routings.map((r) => (r.id === id ? { ...r, materials: next.materials, ops: next.ops, version: r.version + 1 } : r)),
          },
        }));
        break;
      }
      case 'stdCostRun': {
        const runId = String(p.runId);
        set((s) => {
          const run = s.runs.find((r) => r.id === runId);
          if (!run) return {};
          return {
            runs: s.runs.map((r) => {
              if (r.id === runId) return { ...r, status: 'Effective' as const, effectiveFrom: new Date().toISOString().slice(0, 10) };
              if (r.productId === run.productId && r.status === 'Effective') return { ...r, status: 'Superseded' as const };
              return r;
            }),
          };
        });
        note(a, 'standard cost effective', 'costRun', runId, 'Previous effective run superseded');
        break;
      }
      case 'manualAllocation': {
        const key = `${String(p.poolId)}:${String(p.costCentre)}`;
        set((s) => ({ allocationOverrides: { ...s.allocationOverrides, [key]: Number(p.amount) } }));
        break;
      }
      case 'wipAdjustment':
        set((s) => ({ wipAdjustments: s.wipAdjustments.map((w) => (w.approvalId === rec.id ? { ...w, applied: true } : w)) }));
        break;
      case 'abnormalLoss':
        set((s) => ({ abnormalLosses: s.abnormalLosses.map((w) => (w.approvalId === rec.id ? { ...w, classified: true } : w)) }));
        break;
      case 'monthClose': {
        const period = String(p.period);
        set((s) => ({
          lockedPeriods: s.lockedPeriods.includes(period) ? s.lockedPeriods : [...s.lockedPeriods, period],
          close: { ...s.close, [period]: { ...(s.close[period] ?? { period, manual: {}, signOffApprovalId: null, unlockApprovalId: null }), period, locked: true, lockedAt: new Date().toISOString() } as ScenarioData['close'][string] },
        }));
        note(a, 'period locked', 'period', period, 'Monthly close signed off');
        break;
      }
      case 'periodUnlock': {
        const period = String(p.period);
        set((s) => ({
          lockedPeriods: s.lockedPeriods.filter((x) => x !== period),
          close: { ...s.close, [period]: { ...(s.close[period] as ScenarioData['close'][string]), locked: false, lockedAt: null } },
        }));
        note(a, 'period unlocked', 'period', period, String(p.reason ?? ''));
        break;
      }
      default:
        break;
    }
  };

  const heatBalance = (heatId: string): number => get().ledger.balances[balanceKey(PARAMS.plantId, 'RM-YARD-A', heatId)] ?? 0;
  const cloneLedger = (): ScenarioData['ledger'] => ({ balances: { ...get().ledger.balances }, posted: { ...get().ledger.posted } });

  return {
    ...load(),

    reset: () => {
      const seed = buildSeed();
      set({ ...seed });
      if (hasStorage()) (globalThis as { localStorage: Storage }).localStorage.removeItem(KEY);
    },

    /* ----------------------------------------------- Governed changes -- */

    raiseRateChange: (a, costCentre, next, title, summary) => {
      const card = get().masters.cards[costCentre];
      if (!card) return fail(`No rate card for cost centre ${costCentre}.`);
      if (next.budgetHours <= 0) return fail('Budgeted hours must be greater than zero (rate = pool / hours).');
      if (next.poolVariable < 0 || next.poolFixed < 0) return fail('Cost pools cannot be negative.');
      const r = create(a, 'rateChange', title ?? `Rate change ${costCentre}`, summary ?? `Budget revision for ${card.name}`, { costCentre, baseVersion: card.version, next });
      return r;
    },

    raiseProductivityChange: (a, tableId, change, reason) => {
      const t = get().masters.tables[tableId];
      if (!t) return fail(`Productivity table ${tableId} not found.`);
      if (change.flat !== undefined && change.flat <= 0) return fail('Productivity must be greater than zero kg/h.');
      if ((change.cells ?? []).some((c) => c.v <= 0)) return fail('Every table cell must be greater than zero kg/h.');
      if (!reason.trim()) return fail('Give a reason for the productivity change (slide 111: update from theoretical pace and history).');
      return create(a, 'productivityChange', `Productivity change ${t.name}`, reason, { tableId, baseVersion: t.version, change });
    },

    raiseRoutingChange: (a, routingId, next, reason) => {
      const rt = get().masters.routings.find((r) => r.id === routingId);
      if (!rt) return fail(`Routing ${routingId} not found.`);
      if (!reason.trim()) return fail('Give a reason for the BOM / routing change.');
      return create(a, 'bomRouting', `BOM/routing change ${routingId}`, reason, { routingId, baseVersion: rt.version, next });
    },

    raiseRun: (a, productId, noteText) => {
      const denied = needRole(a, CHAINS.stdCostRun.makerRoles, 'Create standard cost run');
      if (denied) return denied;
      const open = get().runs.find((r) => r.productId === productId && (r.status === 'Draft' || r.status === 'InReview' || r.status === 'Rejected'));
      if (open) return fail(`Run ${open.id} for this product is still open (${open.status}). Finish or withdraw it first.`);
      const m = get().masters;
      const { routing, result } = computeStd(m, productId);
      const prev = get().runs.filter((r) => r.productId === productId).sort((x, y) => y.version - x.version)[0];
      const version = (prev?.version ?? 0) + 1;
      const runId = `RUN-${productId}-v${version}`;
      const eff = effectiveRun(get().runs, productId);
      const run: CostRun = {
        id: runId, productId, version, status: 'Draft', approvalId: null, snapshot: snapshotFor(m, routing), result,
        supersedes: eff?.id ?? null, createdBy: a.uid, createdAt: new Date().toISOString(), effectiveFrom: null, note: noteText,
      };
      const r = create(a, 'stdCostRun', `Standard cost ${productId} v${version}`, noteText || 'Recalculated standard cost', { runId, productId });
      if (!r.ok) return r;
      run.approvalId = r.id ?? null;
      set((s) => ({ runs: [run, ...s.runs] }));
      return ok(runId);
    },

    recalculateRun: (a, runId) => {
      const run = get().runs.find((r) => r.id === runId);
      if (!run) return fail('Run not found.');
      if (run.status === 'Effective' || run.status === 'Approved' || run.status === 'Superseded') {
        return fail('Rule COST-02: an approved run is immutable. Create a new run to recalculate with lineage.');
      }
      if (run.createdBy !== a.uid) return fail('Only the maker can recalculate this run.');
      const m = get().masters;
      const { routing, result } = computeStd(m, run.productId);
      set((s) => ({ runs: s.runs.map((r) => (r.id === runId ? { ...r, snapshot: snapshotFor(m, routing), result } : r)) }));
      const rec = run.approvalId ? getApproval(run.approvalId) : undefined;
      if (rec) {
        const e = editRecord(rec, { summary: `${rec.summary} (recalculated)` }, a);
        if (e.record) { putApproval(e.record); record(a, e.events); }
      }
      note(a, 'run recalculated', 'costRun', runId, `total ${result.total}`);
      return ok(runId);
    },

    raisePolicyChange: (a, title, summary) => {
      if (!title.trim() || !summary.trim()) return fail('Title and description are required (Annexure E).');
      return create(a, 'policyChange', title, summary, { annexE: true });
    },

    reviseApproval: (a, id, patch) => {
      const rec = getApproval(id);
      if (!rec) return fail('Record not found.');
      if (rec.status !== 'Draft' && rec.status !== 'Rejected') return fail('Only a Draft or Rejected record can be revised. Withdraw an in-review record first.');
      const r = editRecord(rec, { summary: patch.summary ?? rec.summary, payload: patch.payload ? { ...rec.payload, ...patch.payload } : rec.payload }, a);
      if (!r.ok || !r.record) return fail(...r.errors);
      putApproval(r.record);
      record(a, r.events);
      return ok(id);
    },

    submit: (a, id) => {
      const rec = getApproval(id);
      if (!rec) return fail('Record not found.');
      if (rec.kind === 'stdCostRun') {
        const run = get().runs.find((r) => r.id === String(rec.payload.runId));
        if (run && hasErrors(run.result)) return fail('Validation V001: critical errors remain in this run. Fix productivity, rate or routing data first.');
      }
      if ((rec.kind === 'monthClose' || rec.kind === 'periodUnlock') && rec.period) {
        // allowed
      }
      const r = submitRecord(rec, a);
      if (!r.ok || !r.record) return fail(...r.errors);
      putApproval(r.record);
      record(a, r.events);
      syncRun(r.record);
      return ok(id);
    },

    decideRecord: (a, id, decision, comment, reviewedVersion) => {
      const rec = getApproval(id);
      if (!rec) return fail('Record not found.');
      const r = decide(rec, decision, a, reviewedVersion, comment);
      if (!r.ok || !r.record) return fail(...r.errors);
      putApproval(r.record);
      record(a, r.events);
      if (r.record.kind === 'stdCostRun') {
        if (r.record.status === 'Rejected') set((s) => ({ runs: s.runs.map((x) => (x.id === String(r.record!.payload.runId) ? { ...x, status: 'Rejected' as const } : x)) }));
      }
      if (r.record.status === 'Approved') applyApproved(a, r.record);
      return ok(id);
    },

    withdraw: (a, id) => {
      const rec = getApproval(id);
      if (!rec) return fail('Record not found.');
      const r = withdrawRecord(rec, a);
      if (!r.ok || !r.record) return fail(...r.errors);
      putApproval(r.record);
      record(a, r.events);
      if (rec.kind === 'stdCostRun') set((s) => ({ runs: s.runs.filter((x) => x.id !== String(rec.payload.runId)) }));
      return ok(id);
    },

    /* ------------------------------------------------------ Production -- */

    createWorkOrder: (a, { productId, qty, customer, heatId }) => {
      const denied = needRole(a, ['productionMgr', 'supervisor', 'sales'], 'Create work order');
      if (denied) return denied;
      const lock = periodLockError(get().lockedPeriods, PARAMS.workingPeriod);
      if (lock) return fail(lock);
      if (qty <= 0) return fail('Order quantity must be greater than zero.');
      const run = effectiveRun(get().runs, productId);
      if (!run) return fail('No effective standard cost for this product. Approve a standard cost run first (no unapproved standard in production).');
      const prod = get().masters.products.find((p) => p.id === productId);
      const id = `WO-2609-${String(get().workOrders.length + 1).padStart(3, '0')}`;
      const t = new Date().toISOString();
      const wo: WorkOrderRec = {
        id, plantId: PARAMS.plantId, productId, grade: prod?.alloy ?? '', plannedQty: qty, uom: 'kg', status: 'Draft', materialReady: false, qualityClear: false, holdReason: null,
        customer, period: PARAMS.workingPeriod, stdRunId: run.id, heatId, rmIssuedKg: 0, orderNo: `SO-${id.slice(-3)}`,
        createdBy: a.uid, createdAt: t, updatedBy: a.uid, updatedAt: t, version: 1,
      };
      set((s) => ({ workOrders: [wo, ...s.workOrders] }));
      note(a, 'work order created', 'workOrder', id, `${qty} kg of ${productId} on ${run.id}`);
      return ok(id);
    },

    moveWorkOrder: (a, id, to, comment) => {
      const wo = get().workOrders.find((w) => w.id === id);
      if (!wo) return fail('Work order not found.');
      const lock = periodLockError(get().lockedPeriods, wo.period);
      if (lock) return fail(lock);
      const r = transitionWorkOrder(wo, to, a.roles, a.uid, comment);
      if (!r.ok || !r.record) return fail(...r.errors);
      set((s) => ({ workOrders: s.workOrders.map((w) => (w.id === id ? { ...w, ...r.record! } : w)) }));
      record(a, r.events);
      return ok(id);
    },

    reserveMaterial: (a, id) => {
      const denied = needRole(a, ['stores', 'productionMgr'], 'Reserve material');
      if (denied) return denied;
      const wo = get().workOrders.find((w) => w.id === id);
      if (!wo) return fail('Work order not found.');
      const run = get().runs.find((r) => r.id === wo.stdRunId);
      const ing = run?.result.material.lines.find((l) => l.line.kind === 'ingoing')?.line;
      const need = Math.ceil(wo.plannedQty * ((ing?.kgPer100 ?? 100) / 100));
      const bal = heatBalance(wo.heatId);
      if (bal < need) return fail(`Rule INV-02: heat ${wo.heatId} has ${Math.round(bal)} kg, but ${need} kg are needed for ${wo.plannedQty} kg of output.`);
      set((s) => ({ workOrders: s.workOrders.map((w) => (w.id === id ? { ...w, materialReady: true } : w)) }));
      note(a, 'material reserved', 'workOrder', id, `${need} kg from ${wo.heatId}`);
      return ok(id);
    },

    clearQuality: (a, id) => {
      const denied = needRole(a, ['quality'], 'Quality clearance');
      if (denied) return denied;
      set((s) => ({ workOrders: s.workOrders.map((w) => (w.id === id ? { ...w, qualityClear: true } : w)) }));
      note(a, 'quality cleared', 'workOrder', id, 'Quality checkpoints complete');
      return ok(id);
    },

    issueMaterial: (a, woId, kg) => {
      const denied = needRole(a, ['stores'], 'Issue raw material');
      if (denied) return denied;
      const wo = get().workOrders.find((w) => w.id === woId);
      if (!wo) return fail('Work order not found.');
      if (wo.status !== 'Released' && wo.status !== 'InProgress') return fail(`Work order is ${wo.status}. Material can be issued once it is Released.`);
      const m: Movement = {
        id: `ISS|${woId}|${wo.heatId}|${get().movements.length + 1}`, plantId: PARAMS.plantId, type: 'issue', qty: kg, uom: 'kg', ref: wo.heatId,
        locationFrom: 'RM-YARD-A', status: 'Posted', createdBy: a.uid, createdAt: new Date().toISOString(), updatedBy: a.uid, updatedAt: new Date().toISOString(), version: 1,
      };
      const ledger = cloneLedger();
      const r = applyMovement(ledger, m, get().lockedPeriods, wo.period);
      if (!r.ok) return fail(...r.errors);
      set((s) => ({
        ledger, movements: [...s.movements, { ...m, status: 'Posted' }],
        workOrders: s.workOrders.map((w) => (w.id === woId ? { ...w, rmIssuedKg: w.rmIssuedKg + kg } : w)),
      }));
      record(a, r.events);
      return ok(m.id);
    },

    receiveMaterial: (a, heatId, kg) => {
      const denied = needRole(a, ['stores'], 'Receive raw material');
      if (denied) return denied;
      const m: Movement = {
        id: `RCV|${heatId}|${get().movements.length + 1}`, plantId: PARAMS.plantId, type: 'receipt', qty: kg, uom: 'kg', ref: heatId,
        locationTo: 'RM-YARD-A', status: 'Posted', createdBy: a.uid, createdAt: new Date().toISOString(), updatedBy: a.uid, updatedAt: new Date().toISOString(), version: 1,
      };
      const ledger = cloneLedger();
      const r = applyMovement(ledger, m, get().lockedPeriods, PARAMS.workingPeriod);
      if (!r.ok) return fail(...r.errors);
      set((s) => ({
        ledger, movements: [...s.movements, { ...m, status: 'Posted' }],
        heats: s.heats.map((h) => (h.id === heatId ? { ...h, receivedKg: h.receivedKg + kg } : h)),
      }));
      record(a, r.events);
      return ok(m.id);
    },

    postEntry: (a, e) => {
      const denied = needRole(a, ['supervisor', 'operator', 'productionMgr'], 'Production entry');
      if (denied) return denied;
      const wo = get().workOrders.find((w) => w.id === e.woId);
      if (!wo) return fail('Work order not found.');
      const lock = periodLockError(get().lockedPeriods, wo.period);
      if (lock) return fail(lock);
      if (wo.status !== 'InProgress' && wo.status !== 'Released') return fail(`Work order is ${wo.status}; entries are accepted while it is Released or In progress.`);
      const run = get().runs.find((r) => r.id === wo.stdRunId);
      const op = run?.snapshot.routing.ops.find((o) => o.seq === e.seq);
      if (!run || !op) return fail(`Operation ${e.seq} is not in the routing of ${wo.stdRunId}.`);
      if (get().entries.some((x) => x.woId === e.woId && x.seq === e.seq)) return fail(`Operation ${e.seq} already has an entry. Corrections need a new posting with a reason.`);
      if (e.inputKg <= 0) return fail('Input kg must be greater than zero.');
      if (e.goodKg < 0 || e.scrapKg < 0 || e.rejectKg < 0 || e.reworkKg < 0 || e.hours < 0) return fail('Quantities and hours cannot be negative.');
      if (e.goodKg + e.scrapKg + e.rejectKg > e.inputKg + 0.0001) return fail('Good + scrap + reject cannot exceed input kg (conservation of material).');
      if (op.charged && e.hours <= 0) return fail('A charged operation needs machine hours.');
      if (e.seq > 1) {
        const prev = get().entries.find((x) => x.woId === e.woId && x.seq === e.seq - 1);
        if (!prev) return fail(`Operation ${e.seq - 1} has no entry yet. Input must reconcile to the prior stage (§13.2).`);
        if (e.inputKg > prev.goodKg + 0.0001) return fail(`Input ${e.inputKg} kg exceeds the ${prev.goodKg} kg good output of operation ${e.seq - 1} (§13.2).`);
      } else if (e.inputKg > wo.rmIssuedKg + 0.0001) {
        return fail(`Input ${e.inputKg} kg exceeds the ${wo.rmIssuedKg} kg issued from stores. Issue material first.`);
      }
      const entry: ProdEntry = { ...e, id: `E-${e.woId}-${e.seq}`, at: new Date().toISOString(), by: a.uid };
      set((s) => ({
        entries: [...s.entries, entry],
        workOrders: s.workOrders.map((w) => (w.id === e.woId && w.status === 'Released' ? { ...w, status: 'InProgress' as const } : w)),
      }));
      note(a, 'production entry', 'workOrder', e.woId, `op ${e.seq}: ${e.goodKg}/${e.inputKg} kg, ${e.hours} h`);
      return ok(entry.id);
    },

    /* ---------------------------------------------- Variance, adjustment -- */

    raiseInvestigation: (a, woId, category, baseline, actual, amount) => {
      const denied = needRole(a, CHAINS.variance.makerRoles, 'Raise investigation');
      if (denied) return denied;
      if (get().investigations.some((i) => i.woId === woId && i.category === category)) return fail('An investigation for this order and category already exists.');
      const invId = nextId('INV');
      const r = create(a, 'variance', `Variance ${category} ${woId}`, `Standard ${baseline} vs actual ${actual}; variance ${amount}`, { investigationId: invId, woId, category });
      if (!r.ok) return r;
      const inv: Investigation = {
        id: invId, woId, category, baseline, actual, amount, rootCause: '', corrective: '', owner: '', due: '', approvalId: r.id ?? '',
      };
      set((s) => ({ investigations: [inv, ...s.investigations] }));
      return ok(invId);
    },

    updateInvestigation: (a, id, patch) => {
      const inv = get().investigations.find((i) => i.id === id);
      if (!inv) return fail('Investigation not found.');
      const denied = needRole(a, ['productionMgr', 'quality', 'costing'], 'Update investigation');
      if (denied) return denied;
      set((s) => ({ investigations: s.investigations.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
      note(a, 'investigation updated', 'investigation', id, Object.keys(patch).join(', '));
      return ok(id);
    },

    raiseWipAdjustment: (a, woId, amount, reason) => {
      const denied = needRole(a, CHAINS.wipAdjustment.makerRoles, 'WIP adjustment');
      if (denied) return denied;
      if (!reason.trim()) return fail('Reason is required for a WIP write-off or adjustment.');
      if (amount === 0) return fail('Adjustment amount cannot be zero.');
      const r = create(a, 'wipAdjustment', `WIP adjustment ${woId}`, reason, { woId, amount });
      if (!r.ok) return r;
      set((s) => ({ wipAdjustments: [...s.wipAdjustments, { id: nextId('WA'), woId, amount, reason, approvalId: r.id ?? '', applied: false }] }));
      return r;
    },

    raiseAbnormalLoss: (a, woId, kg, reason) => {
      const denied = needRole(a, CHAINS.abnormalLoss.makerRoles, 'Abnormal loss');
      if (denied) return denied;
      if (kg <= 0 || !reason.trim()) return fail('Enter kg lost and a reason.');
      const wo = get().workOrders.find((w) => w.id === woId);
      const run = wo ? get().runs.find((r) => r.id === wo.stdRunId) : undefined;
      const rate = run ? run.result.material.gross / ((run.result.material.lines.find((l) => l.line.kind === 'ingoing')?.line.kgPer100 ?? 100) / 100) : 0;
      const r = create(a, 'abnormalLoss', `Abnormal loss ${woId}`, reason, { woId, kg });
      if (!r.ok) return r;
      set((s) => ({ abnormalLosses: [...s.abnormalLosses, { id: nextId('AL'), woId, kg, value: Math.round(kg * rate * 100) / 100, reason, approvalId: r.id ?? '', classified: false }] }));
      return r;
    },

    /* -------------------------------------- Allocation, reconciliation -- */

    raiseAllocationOverride: (a, poolId, costCentre, amount, reason) => {
      const denied = needRole(a, CHAINS.manualAllocation.makerRoles, 'Manual allocation');
      if (denied) return denied;
      if (!reason.trim()) return fail('A manual allocation needs a reason (preparer, reviewer, date, reason, source: §21.2).');
      if (get().allocationPosted[PARAMS.workingPeriod]) return fail('Allocation is already posted for the period.');
      return create(a, 'manualAllocation', `Manual allocation ${poolId} / ${costCentre}`, reason, { poolId, costCentre, amount }, PARAMS.workingPeriod);
    },

    postAllocation: (a, period) => {
      const denied = needRole(a, ['costing', 'finance'], 'Post allocation');
      if (denied) return denied;
      const lock = periodLockError(get().lockedPeriods, period);
      if (lock) return fail(lock);
      const gate = allocationView(get()).gate;
      if (!gate.balanced) return fail(`Validation V007: allocation pool does not reconcile (difference ${gate.difference}). Investigate before posting.`);
      if (get().allocationPosted[period]) return fail('Allocation is already posted for this period.');
      set((s) => ({ allocationPosted: { ...s.allocationPosted, [period]: true } }));
      note(a, 'allocation posted', 'allocation', period, 'Total pool = allocated');
      return ok(period);
    },

    resolveInvoice: (a, key, r) => {
      const denied = needRole(a, ['finance', 'costing'], 'Resolve invoice exception');
      if (denied) return denied;
      if (!r.ref.trim() && r.action !== 'cancelled') return fail('A billing document or posting reference is required.');
      if (!r.note.trim()) return fail('Add an explanation for the exception register.');
      if (r.action === 'pc' && !r.newPc) return fail('Choose the correct profit centre.');
      set((s) => ({ resolutions: { ...s.resolutions, [key]: { ...r, by: a.uid } } }));
      note(a, 'invoice exception resolved', 'sopic', key, `${r.action}: ${r.ref}`);
      return ok(key);
    },

    explainTiming: (a, id, text) => {
      const denied = needRole(a, ['finance', 'costing'], 'Explain timing difference');
      if (denied) return denied;
      if (!text.trim()) return fail('Add the explanation and owner.');
      set((s) => ({ timing: s.timing.map((t) => (t.id === id ? { ...t, explained: true, note: text } : t)) }));
      note(a, 'timing difference explained', 'reconciliation', id, text);
      return ok(id);
    },

    /* ------------------------------------------------------------ Close -- */

    tickClose: (a, period, id, value) => {
      const def = CALENDAR.find((c) => c.id === id) ?? ANNEX_B.find((c) => c.id === id);
      const enh = ENHANCED.find((c) => c.id === id);
      const roles: Role[] = def ? def.roles : enh ? ['finance', 'costing'] : [];
      if (!roles.length) return fail('Unknown checklist item.');
      const denied = needRole(a, [...roles, 'finance'], 'Close checklist');
      if (denied) return denied;
      if (get().lockedPeriods.includes(period)) return fail(periodLockError(get().lockedPeriods, period) ?? 'Locked');
      set((s) => {
        const cur = s.close[period] ?? { period, manual: {}, locked: false, signOffApprovalId: null, unlockApprovalId: null, lockedAt: null };
        return { close: { ...s.close, [period]: { ...cur, manual: { ...cur.manual, [id]: value } } } };
      });
      return ok(id);
    },

    raiseCloseSignOff: (a, period, blockers) => {
      const denied = needRole(a, CHAINS.monthClose.makerRoles, 'Close sign-off');
      if (denied) return denied;
      if (blockers.length) return fail(`Close is blocked by ${blockers.length} open item(s). First: ${blockers[0]}`);
      const r = create(a, 'monthClose', `Monthly cost close ${period}`, 'All checklist items complete', { period }, period);
      if (!r.ok) return r;
      set((s) => ({ close: { ...s.close, [period]: { ...(s.close[period] as ScenarioData['close'][string]), signOffApprovalId: r.id ?? null } } }));
      return r;
    },

    requestUnlock: (a, period, reason) => {
      const denied = needRole(a, CHAINS.periodUnlock.makerRoles, 'Unlock request');
      if (denied) return denied;
      if (!get().lockedPeriods.includes(period)) return fail('Period is not locked.');
      if (!reason.trim()) return fail('A reason is required to unlock a closed period.');
      const r = create(a, 'periodUnlock', `Unlock ${period}`, reason, { period, reason }, period);
      if (!r.ok) return r;
      set((s) => ({ close: { ...s.close, [period]: { ...(s.close[period] as ScenarioData['close'][string]), unlockApprovalId: r.id ?? null } } }));
      return r;
    },

    prepareScenario: (id) => {
      const analyst = personaById('costing-analyst')!;
      const as: StoreActor = { uid: analyst.uid, name: analyst.name, title: analyst.title, roles: analyst.roles };
      if (id !== 'rate-change') return { ...ok(), note: 'Nothing to prepare for this scenario.' };
      const open = get().approvals.find((a) => a.kind === 'rateChange' && String(a.payload.costCentre) === '820410309' && (a.status === 'Draft' || a.status === 'InReview' || a.status === 'Rejected'));
      if (open) return { ...ok(open.id), note: `"${open.title}" (${open.id}) is already open.` };
      const card = get().masters.cards['820410309'];
      if (!card) return fail('Rate card 820410309 not found.');
      const r = get().raiseRateChange(as, '820410309', {
        budgetHours: card.budgetHours, poolVariable: Math.round(card.poolVariable * 1.06), poolFixed: card.poolFixed, allocatedInFixed: card.allocatedInFixed,
      }, 'Pilgering budget refresh +6% variable', 'Power tariff revision: variable pool of 820410309 up 6%');
      if (!r.ok || !r.id) return r;
      const sub = get().submit(as, r.id);
      if (!sub.ok) return sub;
      return { ...ok(r.id), note: `Raised and submitted ${r.id} as the Costing Analyst. It now waits for the Costing Manager.` };
    },

    tryPost: (a, period) => {
      const lock = periodLockError(get().lockedPeriods, period);
      if (lock) {
        note(a, 'posting blocked (PER-01)', 'period', period, lock);
        return fail(lock);
      }
      note(a, 'test posting accepted', 'period', period, 'Period is open');
      return ok(period);
    },
  };
});

/* Persist data (not actions) on every change. */
if (hasStorage()) {
  let t: ReturnType<typeof setTimeout> | undefined;
  useScenario.subscribe((s) => {
    if (t) clearTimeout(t);
    t = setTimeout(() => {
      try {
        (globalThis as { localStorage: Storage }).localStorage.setItem(KEY, JSON.stringify({ v: STATE_VERSION, data: pick(s) }));
      } catch { /* quota or private mode: ignore */ }
    }, 150);
  });
}
