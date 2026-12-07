/** Manual §22.1 RACI and §22.2 maker-checker table (read-only reference for the audit screen). */
export const RACI_COLUMNS = ['Operations', 'Costing', 'Finance', 'Quality', 'SCM', 'Management'] as const;

export const RACI: { activity: string; roles: string[] }[] = [
  { activity: 'BOM / Routing', roles: ['R', 'A', 'C', 'C', 'C', 'I'] },
  { activity: 'Standard rates', roles: ['C', 'R', 'A', 'I', 'C', 'I'] },
  { activity: 'RM valuation', roles: ['C', 'R', 'A', 'I', 'R', 'I'] },
  { activity: 'Production quantity', roles: ['R', 'A/C', 'I', 'C', 'I', 'I'] },
  { activity: 'Yield / rejection', roles: ['R', 'A', 'I', 'R', 'I', 'I'] },
  { activity: 'Cost-centre allocation', roles: ['C', 'R', 'A', 'I', 'C', 'I'] },
  { activity: 'WIP valuation', roles: ['C', 'R', 'A', 'C', 'C', 'I'] },
  { activity: 'Monthly cost close', roles: ['C', 'R', 'A', 'C', 'C', 'I'] },
  { activity: 'Annual cost policy', roles: ['C', 'R', 'A', 'C', 'C', 'A'] },
  { activity: 'Cost audit support', roles: ['C', 'R', 'A', 'C', 'C', 'A'] },
];

export const MAKER_CHECKER: [string, string][] = [
  ['New product master', 'Engineering + Costing approval'],
  ['BOM/routing change', 'Engineering + Operations + Costing approval'],
  ['Standard rate change', 'Costing preparation + Finance approval'],
  ['Manual allocation entry', 'Costing preparation + Finance review'],
  ['Abnormal loss classification', 'Operations + Costing + Finance review'],
  ['WIP write-off/adjustment', 'Operations + Costing + Finance approval'],
  ['Costing policy change', 'Costing + Finance + Management approval'],
];

/** Manual §21.1 CRA-1 readiness matrix. */
export const CRA1: [string, string, string][] = [
  ['Material receipts/issues/balances', 'RM heat/bar stock + ERP inventory', 'Monthly'],
  ['Employee cost', 'Payroll + cost centre allocation', 'Monthly'],
  ['Utilities', 'Meter/utility ledger + allocation', 'Monthly'],
  ['Packing', 'BOM + actual issue', 'Monthly'],
  ['Direct expenses', 'WO/vendor/project records', 'Monthly'],
  ['Overheads', 'Cost-centre ledger + allocation matrix', 'Monthly'],
  ['Depreciation', 'Asset register + CC mapping', 'Monthly/quarterly'],
  ['Quality cost', 'QC/test/rework reports', 'Monthly'],
  ['R&D', 'Project register / cost centre', 'Monthly'],
  ['Production quantity', 'Production/traveller reports', 'Daily/monthly'],
  ['WIP/FG', 'WIP and inventory reports', 'Month-end'],
  ['Sales realization', 'Sales/GST reports', 'Monthly'],
  ['Reconciliation', 'Cost vs financial accounts', 'Monthly/annual'],
];
