/**
 * Monthly close definitions (manual §20 calendar, §20.2 enhanced sales/profit-centre close,
 * Annexure B checklist, template sheet T10) and the evaluation that blocks sign-off while any
 * item is open. Rule PER-01: once the period is locked, postings are blocked.
 */
import type { Role } from '../lib/permissions';

export interface CalendarStep { id: string; day: string; activity: string; owner: string; roles: Role[]; output: string }

/** Manual §20 table. */
export const CALENDAR: CalendarStep[] = [
  { id: 'D1', day: 'D+1 to D+2', activity: 'Production, RM, WIP and sales data freeze', owner: 'Operations / SCM / Finance', roles: ['productionMgr', 'stores', 'finance'], output: 'Data freeze' },
  { id: 'D3', day: 'D+3', activity: 'RM consumption and heat/bar reconciliation', owner: 'Costing / Stores', roles: ['costing', 'stores'], output: 'RM reconciliation' },
  { id: 'D4', day: 'D+4', activity: 'Production and yield reconciliation', owner: 'Production / Costing', roles: ['productionMgr', 'costing'], output: 'Yield report' },
  { id: 'D5', day: 'D+5', activity: 'Machine utilization and stoppage analysis', owner: 'Production / Engineering', roles: ['productionMgr', 'engineering'], output: 'Capacity report' },
  { id: 'D6', day: 'D+6', activity: 'Payroll and employee cost allocation', owner: 'HR / Finance / Costing', roles: ['hr', 'finance', 'costing'], output: 'Labour cost' },
  { id: 'D7', day: 'D+7', activity: 'Utilities, maintenance and consumable allocation', owner: 'Engineering / Finance', roles: ['engineering', 'finance'], output: 'Conversion cost pools' },
  { id: 'D8', day: 'D+8', activity: 'Service cost centre allocation', owner: 'Finance / Costing', roles: ['finance', 'costing'], output: 'Allocated service cost' },
  { id: 'D9', day: 'D+9', activity: 'WIP valuation and ageing', owner: 'Costing', roles: ['costing'], output: 'WIP statement' },
  { id: 'D10', day: 'D+10', activity: 'Product/order profitability', owner: 'Costing / Sales', roles: ['costing', 'sales'], output: 'Margin report' },
  { id: 'D11', day: 'D+11', activity: 'Cost-financial reconciliation', owner: 'Costing / Financial Accounts', roles: ['costing', 'finance'], output: 'Reconciliation' },
  { id: 'D12', day: 'D+12', activity: 'Management review and exception closure', owner: 'Plant / Finance', roles: ['management', 'finance'], output: 'Monthly cost pack' },
];

/** Manual §20.2 enhanced close controls. */
export const ENHANCED: { id: string; step: string; control: string; owner: string; output: string }[] = [
  { id: 'E1', step: 'SOPIC sales reconciliation', control: 'Reconcile the SOPIC population to the sales ledger / GST; investigate unmatched or invalid invoice numbers including Invoice No. 0.', owner: 'Finance / Costing', output: 'Sales reconciliation' },
  { id: 'E2', step: 'Profit-centre reconciliation', control: 'Reconcile 513/514/517 postings and all manual reallocations to source transactions.', owner: 'Finance / Costing', output: 'Profit-centre bridge' },
  { id: 'E3', step: 'Product-account / FS mapping', control: 'Validate product-account mapping, including PRManager / PRMangr, against FS reporting.', owner: 'Finance / Costing', output: 'Product-account exception report' },
  { id: 'E4', step: 'Dispatch-sales reconciliation', control: 'Reconcile dispatch quantity/weight to invoiced sales, allowing documented timing differences.', owner: 'SCM / Sales / Finance', output: 'Dispatch-sales bridge' },
  { id: 'E5', step: 'Final closure', control: 'All exceptions assigned to an owner with explanation and closure status before management sign-off.', owner: 'Finance Head / Plant', output: 'Signed-off monthly close' },
];

/** Annexure B: 18 checklist items. `auto` ones are evaluated from live data, the rest are ticked by their owner. */
export interface ChecklistDef { id: string; label: string; auto?: AutoKey; roles: Role[] }
export type AutoKey =
  | 'rmBalances' | 'productionChain' | 'wipTie' | 'allocation' | 'salesRecon' | 'profitability' | 'costFinancial' | 'variances' | 'wipValuation';

export const ANNEX_B: ChecklistDef[] = [
  { id: 'B01', label: 'RM receipt/issue/balance reconciled', auto: 'rmBalances', roles: ['stores', 'costing'] },
  { id: 'B02', label: 'Heat/bar stock reconciled', auto: 'rmBalances', roles: ['stores', 'costing'] },
  { id: 'B03', label: 'Production quantity reconciled', auto: 'productionChain', roles: ['productionMgr', 'costing'] },
  { id: 'B04', label: 'Traveller/WIP movement reconciled', auto: 'wipTie', roles: ['productionMgr', 'costing'] },
  { id: 'B05', label: 'Yield and rejection report reviewed', roles: ['productionMgr', 'quality'] },
  { id: 'B06', label: 'Machine utilization reviewed', roles: ['productionMgr', 'engineering'] },
  { id: 'B07', label: 'Utility consumption reconciled', roles: ['engineering', 'finance'] },
  { id: 'B08', label: 'Payroll allocation posted', roles: ['hr', 'finance'] },
  { id: 'B09', label: 'Maintenance and consumables posted', roles: ['engineering', 'finance'] },
  { id: 'B10', label: 'Quality cost posted', roles: ['quality', 'finance'] },
  { id: 'B11', label: 'Service cost centre allocations completed', auto: 'allocation', roles: ['finance', 'costing'] },
  { id: 'B12', label: 'Overhead allocation completed', auto: 'allocation', roles: ['finance', 'costing'] },
  { id: 'B13', label: 'WIP valuation completed', auto: 'wipValuation', roles: ['costing'] },
  { id: 'B14', label: 'FG valuation completed', roles: ['costing', 'finance'] },
  { id: 'B15', label: 'Sales realization reconciled', auto: 'salesRecon', roles: ['finance'] },
  { id: 'B16', label: 'Product/customer profitability generated', auto: 'profitability', roles: ['costing', 'sales'] },
  { id: 'B17', label: 'Cost-financial reconciliation completed', auto: 'costFinancial', roles: ['costing', 'finance'] },
  { id: 'B18', label: 'Variance exceptions assigned', auto: 'variances', roles: ['costing'] },
];

export type AutoFacts = Record<AutoKey, { ok: boolean; detail: string }>;

export interface CloseItem { id: string; label: string; kind: 'auto' | 'manual'; done: boolean; detail: string; roles: Role[] }

export function evaluateChecklist(manual: Record<string, boolean>, facts: AutoFacts): CloseItem[] {
  return ANNEX_B.map((d) => {
    if (d.auto) {
      const fct = facts[d.auto];
      return { id: d.id, label: d.label, kind: 'auto', done: fct.ok, detail: fct.detail, roles: d.roles };
    }
    return { id: d.id, label: d.label, kind: 'manual', done: !!manual[d.id], detail: manual[d.id] ? 'Ticked by owner' : 'Waiting for owner to confirm', roles: d.roles };
  });
}

export interface CloseReadiness { ready: boolean; blockers: string[]; checklistDone: number; checklistTotal: number; calendarDone: number; calendarTotal: number }

export function closeReadiness(manual: Record<string, boolean>, facts: AutoFacts): CloseReadiness {
  const items = evaluateChecklist(manual, facts);
  const blockers: string[] = [];
  for (const i of items) if (!i.done) blockers.push(`Checklist: ${i.label}`);
  for (const c of CALENDAR) if (!manual[c.id]) blockers.push(`Calendar ${c.day}: ${c.activity}`);
  for (const e of ENHANCED) if (!manual[e.id]) blockers.push(`§20.2 ${e.step}`);
  return {
    ready: blockers.length === 0, blockers,
    checklistDone: items.filter((i) => i.done).length, checklistTotal: items.length,
    calendarDone: CALENDAR.filter((c) => manual[c.id]).length, calendarTotal: CALENDAR.length,
  };
}

/** PER-01 guard used by every posting action. */
export function periodLockError(lockedPeriods: string[], period: string): string | null {
  return lockedPeriods.includes(period) ? `Rule PER-01: period ${period} is locked. Posting is blocked; raise a period unlock request.` : null;
}
