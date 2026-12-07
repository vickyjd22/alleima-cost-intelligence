/**
 * Per-screen explainer shown at the top of every screen ("How this screen works").
 * Written for a manager walkthrough: what you can change, what is calculated, who approves,
 * and what to check. `approvalKinds` also decides which pending approvals are offered inline.
 */
import type { ApprovalKind } from './workflow';

export interface Guide {
  purpose: string;
  inputs: string[];
  calc: string[];
  review: string[];
  approvalKinds: ApprovalKind[];
  /** Shown instead of the chain when the screen needs no approval. */
  noApproval?: string;
  manual: string;
}

export const GUIDES: Record<string, Guide> = {
  'step1-dashboard': {
    purpose: 'One-page view of where costing stands this month and what is waiting for the person you are acting as.',
    inputs: ['Role switcher (top bar): see the same data as each role', 'Reset to sample: restore the starting data'],
    calc: ['Standard cost per kg and yield of every effective run', 'WIP carrying value, close readiness, approval progress'],
    review: ['Is anything waiting for this role?', 'Does 4156768 show 64.81 (slide 115)?', 'Which close blockers remain?'],
    approvalKinds: [], noApproval: 'Approve inline from the "Waiting for you" cards.', manual: 'Manual §23',
  },
  approvals: {
    purpose: 'Every governed change in one inbox: who raised it, what it changes, what it does to cost, and who must act next.',
    inputs: ['Approve or reject with a comment', 'Switch role to act as the next person in the chain', 'Withdraw or resubmit your own requests'],
    calc: ['Impact on standard cost per kg before and after the change', 'Chain progress and who is waiting'],
    review: ['Can the maker approve their own request? (no)', 'Is a reject comment mandatory? (yes)', 'Does an edit after submission block old approvals? (yes)'],
    approvalKinds: [], noApproval: 'This screen is the approval inbox.', manual: 'Manual §22.2; rules APR-01, APR-02',
  },
  products: {
    purpose: 'Product master: alloy, finished size, flow, product account and profit centre, with the effective standard cost.',
    inputs: ['Select a product to see its cost summary'],
    calc: ['Standard cost per kg, material and conversion, total yield'],
    review: ['Is every product linked to a routing?', 'Which data is real (slide 115) and which is assumed?'],
    approvalKinds: [], noApproval: 'View only here. New products go through Engineering + Costing approval.', manual: 'Manual §24.1',
  },
  routing: {
    purpose: 'The operations of a product in order, with the incoming size and kg of material per 100 kg of finished output at each step.',
    inputs: ['kg per 100 kg output of any operation or material line', 'Cost per kg of a purchased ingoing item', 'Reason for change'],
    calc: ['Step yield, total yield', 'Live standard cost with your draft against today'],
    review: ['Does quantity step down along the route?', 'What does the change do to cost per kg?'],
    approvalKinds: ['bomRouting'], manual: 'Manual §7, §22.2',
  },
  'cost-centres': {
    purpose: 'Cost centre master of Annexure H joined to the Flow classification of the input template.',
    inputs: ['Search and filter by flow and class'],
    calc: ['Counts by class, flow and rate-card coverage'],
    review: ['Which centres have no Flow yet?', 'Which centres carry a rate card?'],
    approvalKinds: [], noApproval: 'Master changes follow the data-governance rules of §4.6.', manual: 'Manual §4, Annexure H',
  },
  productivity: {
    purpose: 'Kilograms per hour each direct cost centre can produce, by outside dimension and wall thickness of the incoming material.',
    inputs: ['Any grid cell or the flat kg/h value', 'A test size (OD and wall)', 'Reason for change'],
    calc: ['Lookup with interpolation inside the grid and the edge value outside', 'Effect of the change on standard cost of every product using the table'],
    review: ['Is the new pace supported by theory and history?', 'Which products move, and by how much?'],
    approvalKinds: ['productivityChange'], manual: 'Slide 111; manual §7.2',
  },
  'rate-cards': {
    purpose: 'Budgeted hourly rate of each direct cost centre, split variable and fixed.',
    inputs: ['Budget hours', 'Variable pool', 'Fixed pool', 'Cost allocated from service centres'],
    calc: ['Rate per hour = pool ÷ budget hours', 'Machine-hour rate', 'Effect on standard cost of every product using the centre'],
    review: ['Does the rate follow the budget?', 'Which products get dearer or cheaper?'],
    approvalKinds: ['rateChange'], manual: 'Manual §7.6, §9.1',
  },
  'standard-cost': {
    purpose: 'Standard cost per kg of finished product: material (ingoing product, yield, scrap return) plus conversion of every operation.',
    inputs: ['Any orange-capable cell: kg per 100 kg, OD, wall, productivity, hourly rates, ingoing cost', 'Nothing is saved until you create a run'],
    calc: ['Material = cost × kg ÷ 100 less scrap credit', 'Operation = rate ÷ productivity × kg ÷ 100', 'Total = material + conversion'],
    review: ['Does 4156768 equal slide 115 (64.81)?', 'Tap a figure: is the working clear?'],
    approvalKinds: ['stdCostRun'], manual: 'Slide 115; manual §7',
  },
  'cost-runs': {
    purpose: 'A run freezes routing, productivity and rates. It becomes the standard only after review and approval.',
    inputs: ['New run per product', 'Recalculate a draft or rejected run'],
    calc: ['Annexure A sheet: standard, actual, variance', 'Comparison to the previous version by operation'],
    review: ['Is the effective run frozen?', 'What changed against the previous version?'],
    approvalKinds: ['stdCostRun'], manual: 'Manual §7.3, Annexure A; rule COST-02',
  },
  'work-orders': {
    purpose: 'Production orders costed at the effective standard, with the traveller card and its gates.',
    inputs: ['Product, quantity, customer, heat', 'Reserve and issue material, quality clearance, status moves'],
    calc: ['Raw material needed from the routing', 'Operations done against the route'],
    review: ['Can an order be released without material? (no)', 'Can it complete without quality clearance? (no)'],
    approvalKinds: [], noApproval: 'Gated by rules WO-01 and WO-03 instead of an approval.', manual: 'Manual §13.2; rules WO-01, WO-03',
  },
  'production-entry': {
    purpose: 'What actually happened at each operation: input, good, scrap, reject, rework and machine hours.',
    inputs: ['Input kg, good kg, scrap kg, reject kg, rework kg, hours'],
    calc: ['Step yield against standard', 'Hours against standard hours', 'Efficiency variance by operation'],
    review: ['Does input reconcile to the previous stage?', 'Is a locked period refused?'],
    approvalKinds: [], noApproval: 'Posted directly; reconciliation rules apply.', manual: 'Manual §13.2, §14',
  },
  inventory: {
    purpose: 'Raw material by heat or bar lot: balance, landed rate against standard rate.',
    inputs: ['Receive into stores', 'Issue to a work order'],
    calc: ['Balance = receipts − issues', 'Price variance per kg = standard − landed'],
    review: ['Can stock go negative? (no)', 'Do issues tie to the work orders?'],
    approvalKinds: [], noApproval: 'Posted by Stores; negative stock blocked (INV-02).', manual: 'Manual §6.2; rule INV-02',
  },
  wip: {
    purpose: 'Value and age of work in progress by work order.',
    inputs: ['WIP write-off or adjustment with reason'],
    calc: ['Value at standard stage cost', 'Age from the last production movement', 'Cost incurred against value'],
    review: ['Which lots are stuck?', 'Is the adjustment applied only after approval?'],
    approvalKinds: ['wipAdjustment', 'abnormalLoss'], manual: 'Manual §13',
  },
  'variance-analysis': {
    purpose: 'Actual against standard for completed orders, split by cause, with an investigation record for material variances.',
    inputs: ['Raise an investigation', 'Owner, due date, root cause, corrective action'],
    calc: ['Price, usage, scrap recovery, efficiency', 'Identity: standard of actual output − actual = sum of causes', 'Cost-centre cost and utilization variance'],
    review: ['Do the four causes add up exactly?', 'Does each material variance have an owner?'],
    approvalKinds: ['variance'], manual: 'Manual §6.3, §14.3, §15.4, Annexure D',
  },
  allocation: {
    purpose: 'Service cost centres allocated to production centres on a causal driver.',
    inputs: ['Manual override of one allocation (with reason)', 'Post the allocation'],
    calc: ['Share = driver quantity ÷ total', 'Allocated total must equal the pool'],
    review: ['Does pool = allocated?', 'Is posting blocked when it does not?'],
    approvalKinds: ['manualAllocation'], manual: 'Manual §15, §16, Annexure J',
  },
  profitability: {
    purpose: 'Net sales realization down to contribution, by invoice, customer, product and profit centre.',
    inputs: ['Sensitivity: RM price, yield, conversion rate'],
    calc: ['NSR − RM − conversion − quality − packing − S&D', 'Margin % and sensitivity'],
    review: ['Which invoices lose money?', 'What if metal price moves 5%?'],
    approvalKinds: [], noApproval: 'Analysis screen. Only reconciled invoices are included.', manual: 'Manual §19',
  },
  finance: {
    purpose: 'Bridge from SOPIC sales to the ledger, profit centres and dispatch, with an exception register.',
    inputs: ['Resolve an invalid invoice or profit centre with evidence', 'Explain timing differences', 'Reconciling items for the financial result'],
    calc: ['Matched value, ledger difference, residual', 'Dispatch against invoiced kg'],
    review: ['Is Invoice No. 0 silently matched? (no)', 'Does the residual reach zero?'],
    approvalKinds: [], noApproval: 'Closed by Finance with evidence; it is a close checklist item.', manual: 'Manual §18.4, Annexure G',
  },
  'monthly-close': {
    purpose: 'Calendar D+1 to D+12, enhanced sales and profit-centre controls and the Annexure B checklist, ending in sign-off and period lock.',
    inputs: ['Confirm calendar and manual checklist items', 'Raise sign-off', 'Request unlock'],
    calc: ['Automatic checks from live data', 'Blockers list and progress'],
    review: ['Is sign-off blocked while anything is open?', 'Does a locked month refuse posting?'],
    approvalKinds: ['monthClose', 'periodUnlock'], manual: 'Manual §20, §20.2; rule PER-01',
  },
  kpis: {
    purpose: 'Controllable cost and operating drivers against the suggested triggers, and the standard to actual gross profit bridge.',
    inputs: ['None: everything is calculated'],
    calc: ['RM/kg, yield, conversion/kg, loading, breakdown, WIP age, margin', 'Gross profit bridge'],
    review: ['Which KPI is outside its trigger?', 'Does the bridge explain the gross profit?'],
    approvalKinds: [], noApproval: 'Reporting screen.', manual: 'Manual §23',
  },
  'audit-readiness': {
    purpose: 'Who did what and when, validation rules, RACI, maker-checker chains and CRA-1 readiness.',
    inputs: ['Filter and export the audit trail'],
    calc: ['Validation rules V001-V007 evaluated live'],
    review: ['Does every action show actor, time and reason?', 'Which validation rules fail now?'],
    approvalKinds: [], noApproval: 'Read-only for auditors.', manual: 'Manual §21, §22, §24',
  },
  'demo-guide': {
    purpose: 'Six scripted scenarios that walk every approval and calculation, with the result to expect at each step.',
    inputs: ['Go as this role', 'Mark steps done', 'Reset to sample'],
    calc: ['Nothing new: it opens the real screens'],
    review: ['Run scenarios 1, 2 and 6 for a short demo'],
    approvalKinds: [], noApproval: 'Guide only.', manual: 'Demo',
  },
  'data-lineage': {
    purpose: 'Which numbers come from the reference files and which are labelled assumptions.',
    inputs: ['None'],
    calc: ['None'],
    review: ['Which files were unreadable?', 'What replaces each assumption?'],
    approvalKinds: [], noApproval: 'Information only.', manual: 'References folder',
  },
};
