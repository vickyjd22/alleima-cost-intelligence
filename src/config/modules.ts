import type { Role } from '../lib/permissions';

/**
 * Sidebar groups follow the costing process of the Alleima manual, step by step:
 * masters -> standard cost -> production -> actual cost and variance -> profit and close -> governance.
 */
export type ModuleGroup =
  | 'Home'
  | 'Step 1 · Masters'
  | 'Step 2 · Standard Cost'
  | 'Step 3 · Production'
  | 'Step 4 · Actual Cost & Variance'
  | 'Step 5 · Profit & Close'
  | 'Governance & Reports'
  | 'Hidden';

/** Single module registry: sidebar + command search + bottom nav render from this. */
export interface AppModule {
  id: string;
  title: string;
  route: string;
  icon: string; // lucide icon name
  roles: Role[];
  mobileTab?: boolean;
  group: ModuleGroup;
  short: string; // compact labels for tabs/cards
  hidden?: boolean;
}

const ALL: Role[] = [
  'platformAdmin', 'clientAdmin', 'management', 'costing', 'finance', 'productionMgr', 'supervisor',
  'operator', 'stores', 'engineering', 'quality', 'hr', 'sales', 'procurement', 'auditor',
];

/* ----------------------------------------------------------- Role groups -- */
const ADMIN: Role[] = ['platformAdmin', 'clientAdmin'];
/** Sees cost values: management, costing, finance, audit. */
const COSTV: Role[] = [...ADMIN, 'management', 'costing', 'finance', 'auditor'];
const MASTERS: Role[] = [...COSTV, 'engineering', 'productionMgr'];
const SHOP: Role[] = ['productionMgr', 'supervisor', 'operator', 'quality', 'stores'];

export const MODULE_GROUPS: ModuleGroup[] = [
  'Home', 'Step 1 · Masters', 'Step 2 · Standard Cost', 'Step 3 · Production', 'Step 4 · Actual Cost & Variance', 'Step 5 · Profit & Close', 'Governance & Reports',
];

const m = (
  id: string, title: string, short: string, group: ModuleGroup, roles: Role[], extra: Partial<AppModule> = {},
): AppModule => ({ id, title, short, group, roles, route: `/(app)/${id}`, icon: 'Circle', ...extra });

export const modules: AppModule[] = [
  m('step1-dashboard', 'Dashboard', 'Home', 'Home', ALL, { mobileTab: true }),
  m('approvals', 'Approvals Inbox', 'Approvals', 'Home', ALL, { mobileTab: true }),

  /* Step 1 */
  m('products', 'Products & Alloys', 'Products', 'Step 1 · Masters', MASTERS),
  m('routing', 'Routing & BOM', 'Routing', 'Step 1 · Masters', MASTERS),
  m('cost-centres', 'Cost Centres (Annexure H)', 'Centres', 'Step 1 · Masters', MASTERS),
  m('productivity', 'Productivity Tables', 'Productivity', 'Step 1 · Masters', MASTERS),
  m('rate-cards', 'Rate Cards', 'Rates', 'Step 1 · Masters', MASTERS),

  /* Step 2 */
  m('standard-cost', 'Standard Cost Calculator', 'Std cost', 'Step 2 · Standard Cost', [...COSTV, 'engineering', 'productionMgr'], { mobileTab: true }),
  m('cost-runs', 'Cost Runs & Cost Sheet', 'Runs', 'Step 2 · Standard Cost', [...COSTV, 'sales']),

  /* Step 3 */
  m('work-orders', 'Work Orders', 'Work orders', 'Step 3 · Production', [...COSTV, ...SHOP, 'engineering', 'sales'], { mobileTab: true }),
  m('production-entry', 'Production Entry', 'Entry', 'Step 3 · Production', [...COSTV, 'productionMgr', 'supervisor', 'operator', 'quality']),
  m('inventory', 'RM Heat / Bar Stock', 'Stock', 'Step 3 · Production', [...COSTV, 'stores', 'productionMgr']),

  /* Step 4 */
  m('wip', 'WIP Valuation & Ageing', 'WIP', 'Step 4 · Actual Cost & Variance', [...COSTV, 'productionMgr']),
  m('variance-analysis', 'Actual vs Standard Variance', 'Variance', 'Step 4 · Actual Cost & Variance', [...COSTV, 'productionMgr', 'quality']),
  m('allocation', 'Service Cost Allocation', 'Allocation', 'Step 4 · Actual Cost & Variance', COSTV),

  /* Step 5 */
  m('profitability', 'Profitability', 'Profit', 'Step 5 · Profit & Close', [...COSTV, 'sales'], { mobileTab: true }),
  m('finance', 'Sales & Ledger Reconciliation', 'Reconcile', 'Step 5 · Profit & Close', COSTV),
  m('monthly-close', 'Monthly Cost Close', 'Close', 'Step 5 · Profit & Close', [...COSTV, 'productionMgr', 'stores', 'engineering', 'quality', 'sales', 'hr']),

  /* Governance */
  m('kpis', 'Management KPI Dashboard', 'KPIs', 'Governance & Reports', [...COSTV, 'productionMgr', 'sales']),
  m('audit-readiness', 'Audit Trail, RACI & CRA-1', 'Audit', 'Governance & Reports', COSTV),
  m('demo-guide', 'Demo Guide', 'Guide', 'Governance & Reports', ALL),
  m('data-lineage', 'Data Lineage & Assumptions', 'Lineage', 'Governance & Reports', ALL),
];

/** Visible (non-hidden) modules the given roles may open. */
export function modulesForRoles(roles: Role[]): AppModule[] {
  return modules.filter((mod) => !mod.hidden && mod.roles.some((r) => roles.includes(r)));
}

/** The landing route after sign-in. */
export const HOME_ROUTE = '/(app)/step1-dashboard';
