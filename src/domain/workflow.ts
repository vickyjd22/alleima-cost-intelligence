/**
 * Generic maker-checker approval engine (manual §22.2, rules APR-01 / APR-02, §21.2 audit trail).
 *
 * Every governed change (rate, productivity table, standard cost run, BOM/routing, variance
 * investigation, allocation, WIP adjustment, abnormal loss, policy, month close, period unlock)
 * is an ApprovalRecord moving through the chain defined for its kind:
 *
 *   Draft -> InReview (step 0 .. n-1) -> Approved
 *                 \-> Rejected (comment required) -> maker edits and resubmits -> InReview
 *
 * The maker can never approve (APR-01). A decision on a record whose payload changed after
 * submission is blocked (APR-02).
 */
import type { Role } from '../lib/permissions';
import type { AuditEvent } from './types';

export type ApprovalKind =
  | 'stdCostRun' | 'rateChange' | 'productivityChange' | 'bomRouting' | 'newProduct' | 'variance'
  | 'manualAllocation' | 'wipAdjustment' | 'abnormalLoss' | 'policyChange' | 'monthClose' | 'periodUnlock';

export interface ChainStep { label: string; roles: Role[] }
export interface ChainDef {
  kind: ApprovalKind;
  label: string;
  manualRef: string;
  makerRoles: Role[];
  steps: ChainStep[];
}

const ADMINS: Role[] = [];

export const CHAINS: Record<ApprovalKind, ChainDef> = {
  stdCostRun: { kind: 'stdCostRun', label: 'Standard cost run', manualRef: '§7.3 step 5, §22.2', makerRoles: ['costing'], steps: [{ label: 'Costing review', roles: ['costing'] }, { label: 'Finance approval', roles: ['finance'] }] },
  rateChange: { kind: 'rateChange', label: 'Standard rate change', manualRef: '§22.2 Standard rate change', makerRoles: ['costing'], steps: [{ label: 'Costing review', roles: ['costing'] }, { label: 'Finance approval', roles: ['finance'] }] },
  productivityChange: { kind: 'productivityChange', label: 'Productivity table change', manualRef: 'Slide 111, §7.2', makerRoles: ['costing', 'engineering'], steps: [{ label: 'Operations review', roles: ['productionMgr'] }, { label: 'Costing review', roles: ['costing'] }, { label: 'Finance approval', roles: ['finance'] }] },
  bomRouting: { kind: 'bomRouting', label: 'BOM / routing change', manualRef: '§6.4, §22.2 BOM/routing change', makerRoles: ['engineering'], steps: [{ label: 'Operations approval', roles: ['productionMgr'] }, { label: 'Costing approval', roles: ['costing'] }] },
  newProduct: { kind: 'newProduct', label: 'New product master', manualRef: '§22.2 New product master', makerRoles: ['engineering'], steps: [{ label: 'Costing approval', roles: ['costing'] }] },
  variance: { kind: 'variance', label: 'Variance investigation', manualRef: '§20.3, Annexure D', makerRoles: ['costing'], steps: [{ label: 'Owner root cause and action', roles: ['productionMgr', 'quality'] }, { label: 'Finance closure', roles: ['finance'] }] },
  manualAllocation: { kind: 'manualAllocation', label: 'Manual allocation entry', manualRef: '§22.2 Manual allocation entry', makerRoles: ['costing'], steps: [{ label: 'Finance review', roles: ['finance'] }] },
  wipAdjustment: { kind: 'wipAdjustment', label: 'WIP write-off / adjustment', manualRef: '§22.2 WIP write-off', makerRoles: ['productionMgr'], steps: [{ label: 'Costing review', roles: ['costing'] }, { label: 'Finance approval', roles: ['finance'] }] },
  abnormalLoss: { kind: 'abnormalLoss', label: 'Abnormal loss classification', manualRef: '§14.2, §22.2', makerRoles: ['productionMgr'], steps: [{ label: 'Costing review', roles: ['costing'] }, { label: 'Finance review', roles: ['finance'] }] },
  policyChange: { kind: 'policyChange', label: 'Costing policy change', manualRef: '§22.2 Costing policy change, Annexure E', makerRoles: ['costing'], steps: [{ label: 'Finance review', roles: ['finance'] }, { label: 'Management approval', roles: ['management'] }] },
  monthClose: { kind: 'monthClose', label: 'Monthly cost close sign-off', manualRef: '§20, §20.2', makerRoles: ['costing'], steps: [{ label: 'Finance sign-off', roles: ['finance'] }, { label: 'Plant head sign-off', roles: ['management'] }] },
  periodUnlock: { kind: 'periodUnlock', label: 'Period unlock request', manualRef: 'Rule PER-01', makerRoles: ['costing', 'finance'], steps: [{ label: 'Finance approval', roles: ['finance'] }, { label: 'Management approval', roles: ['management'] }] },
};
void ADMINS;

export type ApprovalStatus = 'Draft' | 'InReview' | 'Approved' | 'Rejected' | 'Withdrawn';

export interface HistoryEntry {
  at: string;
  uid: string;
  name: string;
  action: 'Created' | 'Submitted' | 'Resubmitted' | 'StepApproved' | 'Approved' | 'Rejected' | 'Withdrawn' | 'Edited';
  step?: number;
  comment?: string;
}

export interface ApprovalRecord {
  id: string;
  kind: ApprovalKind;
  title: string;
  summary: string;
  status: ApprovalStatus;
  /** Index of the step currently waiting (valid while InReview). */
  step: number;
  makerUid: string;
  makerName: string;
  /** Kind-specific change payload (rate, table cells, run id, period, ...). */
  payload: Record<string, unknown>;
  /** Bumped on every edit; decisions carry the version they reviewed (APR-02). */
  version: number;
  history: HistoryEntry[];
  createdAt: string;
  period?: string;
}

export interface Actor { uid: string; name: string; roles: Role[] }

export interface WfResult {
  ok: boolean;
  record?: ApprovalRecord;
  errors: string[];
  events: AuditEvent[];
}

const now = (): string => new Date().toISOString();
const hasRole = (actor: Actor, roles: Role[]): boolean => actor.roles.some((r) => roles.includes(r));

function ev(actor: Actor, action: string, rec: ApprovalRecord, detail: string): AuditEvent {
  return { id: `${rec.id}-${rec.history.length}-${Date.now()}`, at: now(), actorUid: actor.uid, action, entity: rec.kind, entityId: rec.id, detail };
}

export function newRecord(
  id: string, kind: ApprovalKind, title: string, summary: string, payload: Record<string, unknown>, actor: Actor, period?: string,
): WfResult {
  const def = CHAINS[kind];
  if (!hasRole(actor, def.makerRoles)) {
    return { ok: false, errors: [`${def.label}: only ${def.makerRoles.join(' / ')} can raise this (maker role).`], events: [] };
  }
  const rec: ApprovalRecord = {
    id, kind, title, summary, status: 'Draft', step: 0, makerUid: actor.uid, makerName: actor.name, payload, version: 1,
    history: [{ at: now(), uid: actor.uid, name: actor.name, action: 'Created' }], createdAt: now(), period,
  };
  return { ok: true, record: rec, errors: [], events: [ev(actor, 'created', rec, summary)] };
}

/** Maker edits a Draft or Rejected record. Bumps the version so stale reviews are blocked. */
export function editRecord(rec: ApprovalRecord, patch: Partial<Pick<ApprovalRecord, 'title' | 'summary' | 'payload'>>, actor: Actor): WfResult {
  if (actor.uid !== rec.makerUid) return { ok: false, errors: ['Only the maker can edit this record.'], events: [] };
  if (rec.status !== 'Draft' && rec.status !== 'Rejected' && rec.status !== 'InReview') {
    return { ok: false, errors: [`A ${rec.status} record can no longer be edited.`], events: [] };
  }
  const next: ApprovalRecord = {
    ...rec, ...patch, payload: patch.payload ?? rec.payload, version: rec.version + 1,
    history: [...rec.history, { at: now(), uid: actor.uid, name: actor.name, action: 'Edited' }],
  };
  return { ok: true, record: next, errors: [], events: [ev(actor, 'edited', next, `v${next.version}`)] };
}

export function submitRecord(rec: ApprovalRecord, actor: Actor): WfResult {
  if (rec.status !== 'Draft' && rec.status !== 'Rejected') return { ok: false, errors: [`Cannot submit a ${rec.status} record.`], events: [] };
  if (actor.uid !== rec.makerUid) return { ok: false, errors: ['Only the maker can submit this record.'], events: [] };
  const resubmit = rec.status === 'Rejected';
  const next: ApprovalRecord = {
    ...rec, status: 'InReview', step: 0,
    history: [...rec.history, { at: now(), uid: actor.uid, name: actor.name, action: resubmit ? 'Resubmitted' : 'Submitted' }],
  };
  return { ok: true, record: next, errors: [], events: [ev(actor, resubmit ? 'resubmitted' : 'submitted', next, `v${next.version}`)] };
}

export function withdrawRecord(rec: ApprovalRecord, actor: Actor): WfResult {
  if (rec.status !== 'InReview') return { ok: false, errors: ['Only a record under review can be withdrawn.'], events: [] };
  if (actor.uid !== rec.makerUid) return { ok: false, errors: ['Only the maker can withdraw.'], events: [] };
  const next: ApprovalRecord = { ...rec, status: 'Withdrawn', history: [...rec.history, { at: now(), uid: actor.uid, name: actor.name, action: 'Withdrawn' }] };
  return { ok: true, record: next, errors: [], events: [ev(actor, 'withdrawn', next, '')] };
}

/** Why this actor cannot decide right now, or null when they can. */
export function whyCannotDecide(rec: ApprovalRecord, actor: Actor): string | null {
  if (rec.status !== 'InReview') return `Record is ${rec.status}.`;
  const step = CHAINS[rec.kind].steps[rec.step];
  if (!step) return 'No pending step.';
  if (actor.uid === rec.makerUid) return 'Rule APR-01: maker-checker. The submitter cannot approve their own request.';
  const prior = rec.history.filter((h) => h.action === 'StepApproved' && h.uid === actor.uid);
  if (prior.length) return 'You already approved an earlier step of this record. A different person must approve this step.';
  if (!hasRole(actor, step.roles)) return `This step needs ${step.roles.join(' / ')} (${step.label}).`;
  return null;
}

export function decide(
  rec: ApprovalRecord, decision: 'approve' | 'reject', actor: Actor, reviewedVersion: number, comment?: string,
): WfResult {
  const why = whyCannotDecide(rec, actor);
  if (why) return { ok: false, errors: [why], events: [] };
  if (reviewedVersion !== rec.version) {
    return { ok: false, errors: ['Rule APR-02: the record changed since you opened it. Reload and review the latest version.'], events: [] };
  }
  const def = CHAINS[rec.kind];
  if (decision === 'reject') {
    if (!comment?.trim()) return { ok: false, errors: ['A reason is required to reject.'], events: [] };
    const next: ApprovalRecord = { ...rec, status: 'Rejected', history: [...rec.history, { at: now(), uid: actor.uid, name: actor.name, action: 'Rejected', step: rec.step, comment: comment.trim() }] };
    return { ok: true, record: next, errors: [], events: [ev(actor, 'rejected', next, comment.trim())] };
  }
  const last = rec.step >= def.steps.length - 1;
  const entry: HistoryEntry = { at: now(), uid: actor.uid, name: actor.name, action: last ? 'Approved' : 'StepApproved', step: rec.step, comment: comment?.trim() || undefined };
  const next: ApprovalRecord = last
    ? { ...rec, status: 'Approved', history: [...rec.history, entry] }
    : { ...rec, step: rec.step + 1, history: [...rec.history, entry] };
  return { ok: true, record: next, errors: [], events: [ev(actor, last ? 'approved' : 'step approved', next, def.steps[rec.step]?.label ?? '')] };
}

/** Roles that must act next, and a short label. */
export function waitingOn(rec: ApprovalRecord): { roles: Role[]; label: string; excludeUid?: string } | null {
  const def = CHAINS[rec.kind];
  if (rec.status === 'Draft') return { roles: def.makerRoles, label: 'Maker to submit', excludeUid: undefined };
  if (rec.status === 'Rejected') return { roles: def.makerRoles, label: 'Maker to fix and resubmit' };
  if (rec.status === 'InReview') {
    const step = def.steps[rec.step];
    return step ? { roles: step.roles, label: step.label, excludeUid: rec.makerUid } : null;
  }
  return null;
}

export const isOpen = (rec: ApprovalRecord): boolean => rec.status === 'Draft' || rec.status === 'InReview' || rec.status === 'Rejected';
