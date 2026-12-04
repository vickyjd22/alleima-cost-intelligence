import type { Role } from '../lib/permissions';

/**
 * Sidebar groups follow the costing process, step by step.
 * Client-review scope: only the screens needed to show the costing story are
 * visible. Everything else is `hidden` (route still exists, just not in nav).
 */
export type ModuleGroup =
  | 'Home'
  | 'Step 1 · Order & Masters'
  | 'Step 2 · Production'
  | 'Step 3 · Costing'
  | 'Step 4 · Profit & Close'
  | 'Step 5 · Reports'
  | 'Hidden';

/** Single module registry — sidebar + command search + bottom nav render from this. */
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

/* --------------------------------------------------- Role groups (review) -- */
const ADMIN: Role[] = ['platformAdmin', 'clientAdmin'];
/** Sees the whole costing story (read for management, write for costing). */
const COST_OWNERS: Role[] = [...ADMIN, 'management', 'costing'];
const FINANCE: Role[] = [...COST_OWNERS, 'finance', 'auditor'];
const SHOP_FLOOR: Role[] = ['productionMgr', 'supervisor', 'operator', 'quality', 'stores'];
const PRODUCTION: Role[] = [...COST_OWNERS, ...SHOP_FLOOR, 'engineering'];
const MASTERS: Role[] = [...COST_OWNERS, 'productionMgr', 'engineering'];
const COMMERCIAL: Role[] = [...FINANCE, 'sales'];

export const MODULE_GROUPS: ModuleGroup[] = [
  'Home', 'Step 1 · Order & Masters', 'Step 2 · Production', 'Step 3 · Costing', 'Step 4 · Profit & Close', 'Step 5 · Reports',
];

const m = (
  id: string, title: string, short: string, group: ModuleGroup, roles: Role[], extra: Partial<AppModule> = {},
): AppModule => ({ id, title, short, group, roles, route: `/(app)/${id}`, icon: 'Circle', ...extra });

const h = (id: string, title: string, short: string): AppModule => m(id, title, short, 'Hidden', ALL, { hidden: true });

export const modules: AppModule[] = [
  /* Home */
  m('step1-dashboard', 'Dashboard', 'Home', 'Home', ALL, { mobileTab: true }),

  /* Step 1: who, what, how */
  m('step2-batch-setup', 'Product & Work Order', 'Work Order', 'Step 1 · Order & Masters', [...PRODUCTION, 'sales'], { mobileTab: true }),
  m('step3-process-flow', 'BOM & Route', 'BOM & Route', 'Step 1 · Order & Masters', [...MASTERS, 'supervisor', 'operator']),
  m('cost-centres', 'Cost Centres', 'Centres', 'Step 1 · Order & Masters', [...COST_OWNERS, 'finance', 'auditor']),

  /* Step 2: what actually happened on the floor */
  m('traveller-tracking', 'Traveller Card', 'Traveller', 'Step 2 · Production', PRODUCTION),
  m('step4-production-entry', 'Production Entry', 'Entry', 'Step 2 · Production', PRODUCTION, { mobileTab: true }),
  m('step5-yield-loss', 'Yield & Scrap', 'Yield', 'Step 2 · Production', [...PRODUCTION, 'finance']),

  /* Step 3: what it cost */
  m('step6-cost-calculation', 'Cost Calculation', 'Costing', 'Step 3 · Costing', FINANCE, { mobileTab: true }),
  m('wip', 'WIP Valuation', 'WIP', 'Step 3 · Costing', [...FINANCE, 'productionMgr']),
  m('variance-analysis', 'Variance Analysis', 'Variance', 'Step 3 · Costing', [...FINANCE, 'productionMgr']),
  m('step7-cost-sheet', 'Product Cost Sheet', 'Cost Sheet', 'Step 3 · Costing', COMMERCIAL),

  /* Step 4: did we make money, and is the month closed */
  m('step8-profit-margin', 'Profitability', 'Profit', 'Step 4 · Profit & Close', COMMERCIAL),
  m('customer-profitability', 'Customer Profitability', 'Customers', 'Step 4 · Profit & Close', COMMERCIAL),
  m('finance', 'Cost-to-Ledger Reconciliation', 'Reconcile', 'Step 4 · Profit & Close', FINANCE),
  m('monthly-close', 'Monthly Cost Close', 'Close', 'Step 4 · Profit & Close', FINANCE),

  /* Step 5: what management sees */
  m('step9-insights-view', 'Management Dashboard', 'Reports', 'Step 5 · Reports', COMMERCIAL, { mobileTab: true }),
  m('step10-pdf-export', 'PDF Export', 'PDF', 'Step 5 · Reports', COMMERCIAL),

  /* Hidden for client review: duplicates of the screens above, or out of scope
     (approvals, audit, integrations, allocation engine, complex masters). */
  h('overview', 'Overview (legacy)', 'Overview'),
  h('demo-journey', 'Guided Journey', 'Journey'),
  h('costing', 'Costing Workbench', 'Costing'),
  h('standard-cost', 'Standard Cost Simulator', 'Std cost'),
  h('products', 'Product Master (full)', 'Products'),
  h('bom', 'BOM Management', 'BOM'),
  h('routing', 'Routing Designer', 'Routing'),
  h('allocation', 'Cost Allocation Engine', 'Allocation'),
  h('planning', 'Production Planning', 'Planning'),
  h('work-orders', 'Work Orders & Travellers', 'Work orders'),
  h('inventory', 'Inventory & Traceability', 'Inventory'),
  h('engineering', 'Engineering & Masters', 'Engineering'),
  h('quality', 'Quality', 'Quality'),
  h('work-order-mgmt', 'Work Order Management', 'WO mgmt'),
  h('production-capture', 'Production Data Capture', 'Capture'),
  h('approvals', 'Approvals & Exceptions', 'Approvals'),
  h('exceptions', 'Exception Centre', 'Exceptions'),
  h('reports', 'Reports & Analytics', 'Reports'),
  h('product-profitability', 'Product Profitability', 'Product P&L'),
  h('yield-scrap', 'Yield & Scrap Analytics', 'Yield'),
  h('audit-readiness', 'Cost Audit Readiness', 'Audit'),
  h('management-analytics', 'Management Analytics', 'Analytics'),
  h('review', 'Client Review', 'Review'),
  h('notifications', 'Notifications', 'Inbox'),
  h('imports', 'Imports & Integrations', 'Imports'),
  h('integrations', 'Integrations', 'Integrations'),
  h('admin', 'Administration & Audit', 'Admin'),
];

/** Visible (non-hidden) modules the given roles may open. */
export function modulesForRoles(roles: Role[]): AppModule[] {
  return modules.filter((mod) => !mod.hidden && mod.roles.some((r) => roles.includes(r)));
}

/** The landing route after sign-in. */
export const HOME_ROUTE = '/(app)/step1-dashboard';
