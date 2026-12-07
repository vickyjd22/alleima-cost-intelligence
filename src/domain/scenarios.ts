/**
 * Guided demo scenarios. Each step names the persona who acts, the screen to open and the
 * result to expect, so a reviewer can walk the whole business logic without knowing the system.
 * Expected values that depend on the engine are verified in tests (scenarios.test.ts).
 */
export interface ScenarioStep { persona: string; route: string; action: string; expect: string }
export interface Scenario { id: string; title: string; goal: string; manual: string; steps: ScenarioStep[] }

export const SCENARIOS: Scenario[] = [
  {
    id: 'new-std-cost', title: '1. Standard cost of a product (slide 115)', manual: '§7, slide 115',
    goal: 'See the cost of 1 kg of product 4156768 built from material, yield, scrap return and 10 charged operations, then make it the effective standard.',
    steps: [
      { persona: 'costing-analyst', route: 'standard-cost', action: 'Open Standard Cost Calculator for product 4156768. Do not change anything.', expect: 'Material 33.29, conversion 31.53, total 64.81 per kg, yield 78%. The green box confirms the slide check.' },
      { persona: 'costing-analyst', route: 'standard-cost', action: 'Under "Standard cost per kg" press the "Show working" button. Then, in the Conversion cost table, press the blue chip with an (i) in the Drilling row.', expect: 'Drilling: 959 / 338 x 115 / 100 = 3.26 variable and 524 / 338 x 1.15 = 1.78 fixed.' },
      { persona: 'costing-analyst', route: 'standard-cost', action: 'What-if: change Drilling productivity from 338 to 300 kg/h.', expect: 'Total rises above 64.81 immediately; nothing is saved.' },
      { persona: 'costing-analyst', route: 'cost-runs', action: 'Create a new run for 4156768 and submit it.', expect: 'Run RUN-4156768-v2 is In review: waiting on Costing review.' },
      { persona: 'costing-manager', route: 'approvals', action: 'Approve the costing review.', expect: 'Now waiting on Finance approval.' },
      { persona: 'finance-controller', route: 'approvals', action: 'Approve the run.', expect: 'v2 becomes Effective; v1 becomes Superseded and stays frozen (COST-02).' },
    ],
  },
  {
    id: 'rate-change', title: '2. Rate change approval', manual: '§7.6, §22.2',
    goal: 'A budget refresh raises the Pilgering rate. See it move standard cost only after approval.',
    steps: [
      { persona: 'costing-manager', route: 'approvals', action: 'Open Approvals and approve the costing review of "Pilgering budget refresh +6% variable". If nothing is waiting, go back to the scenario and press "Prepare this scenario".', expect: 'Waiting on Finance approval. The analyst who raised it cannot approve it (APR-01).' },
      { persona: 'finance-controller', route: 'approvals', action: 'Approve as Finance.', expect: 'Rate card 820410309 becomes v2. Effective standard of 4156801 is unchanged.' },
      { persona: 'costing-analyst', route: 'cost-runs', action: 'Open run RUN-4156801-v1: a yellow note says the masters changed. Create a new run for 4156801 and submit.', expect: 'New run total is higher than v1 by the Pilgering variable share.' },
      { persona: 'finance-controller', route: 'approvals', action: 'After the Costing Manager approves, approve the run.', expect: 'v2 Effective. Cost sheet compares v1 to v2 by operation.' },
    ],
  },
  {
    id: 'reject-resubmit', title: '3. Reject, revise and resubmit', manual: '§22.2, rule APR-02',
    goal: 'See a reviewer reject a productivity change, the maker correct it, and the record approved on the new version.',
    steps: [
      { persona: 'engineering', route: 'productivity', action: 'Select table PT-CF-3 (CF Annealing). Change the flat value from 900 to 1500 kg/h with reason "new furnace pace". Raise and submit it.', expect: 'Waiting on Operations review.' },
      { persona: 'production-manager', route: 'approvals', action: 'Reject with the comment "1500 is above theoretical pace; evidence needed".', expect: 'Status Rejected. The comment is mandatory.' },
      { persona: 'engineering', route: 'approvals', action: 'In the request, revise the productivity to 1100 and the reason, save, then resubmit.', expect: 'Version 2, back in review.' },
      { persona: 'production-manager', route: 'approvals', action: 'Approve; then Costing Manager approves; then Finance approves.', expect: 'Table PT-CF-3 becomes v2 with 1100 kg/h.' },
    ],
  },
  {
    id: 'variance', title: '4. Variance investigation', manual: '§6.3, §14.3, §20.3, Annexure D',
    goal: 'Compare actual to standard on a completed work order and close a material variance with an owner and root cause.',
    steps: [
      { persona: 'costing-analyst', route: 'variance-analysis', action: 'Open WO-2609-001. Read the four variances and the identity check.', expect: 'Material price + usage + scrap recovery + efficiency = standard cost of actual output minus actual cost.' },
      { persona: 'costing-analyst', route: 'variance-analysis', action: 'Raise an investigation for a variance flagged as material.', expect: 'Investigation INV-xxxx and an approval record in Draft; submit it.' },
      { persona: 'production-manager', route: 'variance-analysis', action: 'Enter owner, due date, root cause and corrective action, save, then approve the owner step.', expect: 'Waiting on Finance closure.' },
      { persona: 'finance-controller', route: 'approvals', action: 'Close the investigation.', expect: 'Status Approved. Close checklist item "Variance exceptions assigned" turns done.' },
    ],
  },
  {
    id: 'wip-recon', title: '5. WIP, allocation and sales reconciliation', manual: '§13, §15, §18.4',
    goal: 'Value WIP, write off a stuck lot, balance the service pools and reconcile SOPIC to the ledger.',
    steps: [
      { persona: 'costing-analyst', route: 'wip', action: 'Open WIP. Lot WO-2609-004 is stuck since July.', expect: 'Age bucket 61-90 or >90 days; value at standard stage cost.' },
      { persona: 'production-manager', route: 'wip', action: 'Raise a WIP adjustment of -5000 for WO-2609-004 with a reason and submit.', expect: 'Chain: Costing review, Finance approval. Carrying value changes only after approval.' },
      { persona: 'costing-analyst', route: 'allocation', action: 'Open Service Cost Allocation and post the allocation.', expect: 'Pool = allocated, difference 0.00; status Posted.' },
      { persona: 'finance-controller', route: 'finance', action: 'Resolve invoice "0" (matched to INV-26-1006), cancel the blank invoice, correct PC 999 to 514, and explain both timing differences.', expect: 'Residual 0.00 in value and kg; status Reconciled.' },
    ],
  },
  {
    id: 'month-close', title: '6. Month close, lock and unlock', manual: '§20, §20.2, rule PER-01',
    goal: 'Close September 2026, see posting blocked in the locked month, then unlock with approval.',
    steps: [
      { persona: 'costing-analyst', route: 'monthly-close', action: 'Open Monthly Cost Close for Sep 2026. Read the blockers.', expect: 'Automatic items show why they are open; manual items wait for their owners.' },
      { persona: 'finance-controller', route: 'monthly-close', action: 'Confirm the calendar and checklist items you own (switch roles for the others).', expect: 'Progress bar fills; blockers reach 0.' },
      { persona: 'costing-analyst', route: 'monthly-close', action: 'Raise close sign-off.', expect: 'Approval record Draft; submit.' },
      { persona: 'finance-controller', route: 'approvals', action: 'Approve the Finance sign-off; then the Plant Head approves.', expect: 'Period locked.' },
      { persona: 'costing-analyst', route: 'monthly-close', action: 'Press "Try to post an entry in this period".', expect: 'Blocked: Rule PER-01. Then request unlock with a reason; Finance and Plant Head approve.' },
    ],
  },
];
