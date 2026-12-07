import type { Role } from '../lib/permissions';
import type { IconName } from '../components/Icon';

/**
 * Demo personas. Each has a fixed uid so maker != checker (rule APR-01) works inside one
 * browser session: the same reviewer can play every role and the audit trail still shows
 * distinct people. Roles map to the RACI of manual §22.
 */
export interface Persona {
  id: string;
  uid: string;
  name: string;
  title: string;
  roles: Role[];
  blurb: string;
  icon: IconName;
}

export const PERSONAS: Persona[] = [
  { id: 'costing-analyst', uid: 'demo-costing-analyst', name: 'Costing Analyst', title: 'Prepares costing', roles: ['costing'], blurb: 'Maker: prepares rates, standard cost runs, allocations', icon: 'calculator' },
  { id: 'costing-manager', uid: 'demo-costing-manager', name: 'Costing Manager', title: 'Reviews costing', roles: ['costing'], blurb: 'Checker: reviews what the analyst prepared', icon: 'userCheck' },
  { id: 'finance-controller', uid: 'demo-finance-controller', name: 'Finance Controller', title: 'Approves and closes', roles: ['finance'], blurb: 'Approves standard rates, reconciles, closes the month', icon: 'landmark' },
  { id: 'plant-head', uid: 'demo-plant-head', name: 'Plant Head', title: 'Management sign-off', roles: ['management'], blurb: 'Policy changes, close sign-off, unlock approval', icon: 'briefcase' },
  { id: 'production-manager', uid: 'demo-production-manager', name: 'Production Manager', title: 'Operations', roles: ['productionMgr'], blurb: 'Work orders, production, abnormal loss, BOM review', icon: 'factory' },
  { id: 'engineering', uid: 'demo-engineering', name: 'Process Engineer', title: 'Engineering', roles: ['engineering'], blurb: 'Products, BOM, routing and productivity tables', icon: 'drafting' },
  { id: 'operator', uid: 'demo-operator', name: 'Shop-floor Supervisor', title: 'Production entry', roles: ['supervisor'], blurb: 'Enters hours and quantities per operation', icon: 'hardHat' },
  { id: 'stores', uid: 'demo-stores', name: 'Stores Executive', title: 'RM and heat/bar stock', roles: ['stores'], blurb: 'Receipts, issues, heat/bar balances', icon: 'boxes' },
  { id: 'quality', uid: 'demo-quality', name: 'Quality Engineer', title: 'Quality', roles: ['quality'], blurb: 'Rejections, rework, testing records', icon: 'badgeCheck' },
  { id: 'sales', uid: 'demo-sales', name: 'Sales Manager', title: 'Commercial', roles: ['sales'], blurb: 'Order and customer profitability view', icon: 'users' },
  { id: 'auditor', uid: 'demo-auditor', name: 'Cost Auditor', title: 'Read-only', roles: ['auditor'], blurb: 'Audit trail, reconciliations, CRA-1 readiness', icon: 'shieldCheck' },
  { id: 'admin', uid: 'demo-admin', name: 'System Admin', title: 'Administration', roles: ['clientAdmin'], blurb: 'Whole app, masters and user setup (no approvals)', icon: 'settings' },
];

export const personaById = (id: string | null | undefined): Persona | undefined => PERSONAS.find((p) => p.id === id);
export const personaByUid = (uid: string | null | undefined): Persona | undefined => PERSONAS.find((p) => p.uid === uid);

/** Human label for a role list, used in "Waiting on" chips. */
export const ROLE_LABEL: Partial<Record<Role, string>> = {
  costing: 'Costing', finance: 'Finance', management: 'Plant Head / Management', productionMgr: 'Production / Operations',
  engineering: 'Engineering', stores: 'Stores', quality: 'Quality', sales: 'Sales', supervisor: 'Supervisor',
  operator: 'Operator', auditor: 'Auditor', clientAdmin: 'Admin', platformAdmin: 'Admin',
};

export const rolesLabel = (roles: Role[]): string => roles.map((r) => ROLE_LABEL[r] ?? r).join(' / ');

/** The persona that should act on a record: first persona holding one of the roles and not the excluded uid. */
export function personaForRoles(roles: Role[], excludeUid?: string): Persona | undefined {
  return PERSONAS.find((p) => p.uid !== excludeUid && p.roles.some((r) => roles.includes(r)));
}
