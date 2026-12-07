# Alleima Cost Intelligence: Client Review Plan (v2)

The app now follows the cost accounting manual end to end: masters, standard cost, production, actual cost and variance, profit, reconciliation and month close, with every change approved by a second person. All calculations run live from the inputs, and every figure opens a "Show the working" panel (formula, your numbers, inputs, source).

## 1. How to open it

`npm run web`, then on the login screen choose **Enter as...** and one of 12 roles. No password. A role switcher at the top of every screen changes role without signing out, and each role has its own identity so maker and checker are always different people. Real Firebase login is on the second tab. **Reset to sample** (Dashboard or Demo Guide) restores the starting data.

## 2. Screens, in process order

| Step | Screen | What it does |
|---|---|---|
| Home | Dashboard | Waiting-for-you count, open approvals, effective standard costs, WIP, reconciliation and allocation status |
| Home | Approvals Inbox | Every governed change with its chain, "Waiting on", switch-and-act, approve / reject with comment, history |
| 1 Masters | Products & Alloys | Product master, standard cost summary |
| | Routing & BOM | Operations, incoming size, kg per 100 kg output, material lines. Draft edits show the cost impact, then go for approval |
| | Cost Centres (Annexure H) | 127 manual lines joined to the 119 template centres with Flow |
| | Productivity Tables | Slide 111 grid, lookup tester, change request with impact on standard cost |
| | Rate Cards | Budget pool ÷ hours, variable and fixed, machine-hour rate, change request with impact |
| 2 Standard Cost | Standard Cost Calculator | Material + conversion per operation, what-if on every driver, slide 115 check |
| | Cost Runs & Cost Sheet | Run lifecycle, immutable approved runs, version comparison, Annexure A sheet (standard, actual, variance), print |
| 3 Production | Work Orders | Create from the effective standard, WO-01 / WO-03 gates, traveller card, reserve, issue, quality clearance |
| | Production Entry | Input, good, scrap, reject, rework and hours per operation with reconciliation to the prior stage |
| | RM Heat / Bar Stock | Heat balances, landed rate against standard, receipts, issues, INV-02 |
| 4 Actual & Variance | WIP Valuation & Ageing | Standard stage value, cost incurred, 30/60/90 ageing, write-off approval |
| | Actual vs Standard Variance | Price, usage, scrap recovery, efficiency, yield analysis, Annexure D investigation, cost-centre variance |
| | Service Cost Allocation | Pools to receiving centres on drivers, pool = allocated gate, manual override approval |
| 5 Profit & Close | Profitability | Margin waterfall, by customer / product / profit centre, sensitivity |
| | Sales & Ledger Reconciliation | SOPIC to ledger and dispatch, Invoice No. 0 register, profit-centre bridge, timing differences, Annex G export |
| | Monthly Cost Close | D+1 to D+12, enhanced controls, Annexure B, sign-off, lock, unlock |
| Governance | Management KPI Dashboard | Manual §23 KPIs with triggers, gross profit bridge |
| | Audit Trail, RACI & CRA-1 | Audit trail, live validation rules V001-V007, RACI, maker-checker chains, CRA-1 |
| | Demo Guide | Six scripted scenarios with persona, screen and expected numbers |
| | Data Lineage & Assumptions | What is real and what is assumed |

## 3. Roles

| Role | Can do |
|---|---|
| Costing Analyst | Maker: rates, productivity, runs, allocation, close sign-off, unlock request |
| Costing Manager | Checker of the analyst's work |
| Finance Controller | Approves rates and runs, reconciles, closes |
| Plant Head | Policy, close sign-off and unlock approval |
| Production Manager | Work orders, production, WIP and abnormal loss requests, owner step of variances |
| Process Engineer | Products, routing, productivity changes |
| Shop-floor Supervisor | Production entries |
| Stores Executive | Stock receipts, issues, material reservation |
| Quality Engineer | Quality clearance |
| Sales Manager | Order and customer profitability |
| Cost Auditor | Read-only access to the audit views |
| System Admin | All screens, no approvals |

Roles outside the cost team do not see rupee values (menu is built from the module registry).

## 4. Data used

Real: slide 115 routing, yields, rates and productivities for product 4156768; slide 111 productivity grid; cost centre master (manual Annexure H, template M01); G/L allocation keys, validation rules, close steps and report catalogue (template); manual formulas and controls.

Assumed and labelled in the app: products 4156801-4156803, their rates and budget hours, heats, work orders, production quantities, SOPIC invoices, ledger total, service pools and month data. **Nine of the ten Excel files in References are Office-encrypted** and could not be read. To replace the assumptions, remove the protection (or share the password), then run `scripts/dumpReferences.py` and `scripts/extractReferences.py`.

## 5. Questions to confirm

1. The formulas in `docs/FORMULA_REGISTER.md`.
2. Currency of slide 115 and budget hours of its cost centres.
3. Variance materiality threshold, S&D rate, ageing norms.
4. The approval chains in the Approvals screen against your internal policy.
5. Whether productivity tables also differ by grade.

## 6. Review aids on every screen (UX revamp)

- **Dashboard** follows the TaskFlow layout: four KPI tiles, standard-cost chart (bars: cost per kg, line: yield), "Who needs to act" (tap a person to act as them), recent activity, the guided-demo card, progress rings and the month-close card. Approval cards for the acting role sit under the charts.
- **How this screen works** (top of every screen, collapsible): what you can change, what is calculated, who approves, and what to check with the manager. Content lives in `src/domain/guides.ts`.
- **Approval cards** appear on the screen where the change was made and in the Approvals Inbox. Each shows what changes, the effect on standard cost per product (before, after, difference), the chain with the current step, and Approve / Reject. A person who cannot act sees why and a button to switch to the person who can. After a step is approved, the card says who is next.
- **Show the working**: any figure marked with (i) opens the formula, the numbers, the inputs and the source.
- Implementation: `src/components/v2/` (`kit.tsx`, `ScreenFrame.tsx`, `QuickApproval.tsx`), `src/store/describe.ts`.
