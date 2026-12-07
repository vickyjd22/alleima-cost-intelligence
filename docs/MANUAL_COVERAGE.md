# MANUAL_COVERAGE.md: AIPL-CAM-001 section to app screen (v2)

| Manual | Where | What is implemented |
|---|---|---|
| §1 Philosophy, causal hierarchy | Service Cost Allocation | Direct traceability, causal driver, benefit, proxy; pool = allocated gate |
| §2 Regulatory (CAS) | Audit Trail, RACI & CRA-1 | CRA-1 matrix; CAS-25 inventory treatment through WIP and standard cost |
| §3 Architecture, chain | Work Orders, Production Entry | Order, work order, heat, traveller, cost centre, WIP, FG, sales |
| §4 Cost / profit centres, Annexure H | Cost Centres, Reconciliation | 127 lines, 119 template centres with Flow, 513/514/517 bridge, exceptions |
| §5 HF / CF / U-Bend routes | Routing & BOM, Products | The three routes with their cost centres; Open Annealing and SR Furnace flagged |
| §6 Material, heat/bar | RM Heat / Bar Stock, Variance | Heat balances, INV-02, price and usage variance |
| §7 BOM, routing, standard cost | Standard Cost Calculator, Cost Runs, Rate Cards | Slide 115 method, run lifecycle, rate cycle, version comparison |
| §8 Labour | Rate Cards | Included in the variable and fixed hourly rate of each cost centre |
| §9 Machine cost, capacity | Rate Cards, KPIs | Machine-hour rate, loading and breakdown % |
| §10 Utilities, §11 Consumables | not separately captured | Inside hourly rates; energy and consumable KPIs flagged as no data |
| §12 Quality | Production Entry, Profitability | Reject and rework kg, quality/testing cost class in the margin waterfall |
| §13 WIP, traveller | WIP Valuation, Work Orders | Standard stage value, ageing from last movement, kg tie-out, write-off approval |
| §14 Yield, loss | Production Entry, Variance | Step yield, total yield, scrap treatment, yield variance, abnormal loss request |
| §15 Conversion allocation | Service Cost Allocation, Variance | Driver matrix, gate, cost and utilization variance |
| §16 Overheads | Service Cost Allocation | Allocation matrix, G/L allocation keys |
| §17 Other costs | Reconciliation | Excluded items in the cost-to-financial worksheet |
| §18 Reconciliation | Sales & Ledger Reconciliation | SOPIC, ledger, profit centre, dispatch, Invoice No. 0, Annex G export |
| §19 Profitability | Profitability | Waterfall, dimensions, sensitivity |
| §20 Close D+1..D+12, §20.2 | Monthly Cost Close | Calendar, enhanced controls, sign-off, lock |
| §21 Cost audit, CRA-1 | Audit Trail, RACI & CRA-1 | Audit trail with actor, time, reason; CRA-1 matrix |
| §22 RACI, maker-checker | Approvals Inbox, Audit | 12 approval chains with APR-01 / APR-02 |
| §23 KPIs, group variance | Management KPI Dashboard | KPIs with triggers, gross profit bridge |
| §24 Governance, ERP checks | Audit (validation rules) | V001-V007 live |
| Annex A cost sheet | Cost Runs | Standard, actual, variance, comment; print |
| Annex B checklist | Monthly Cost Close | 18 items, automatic and manual |
| Annex C rate card | Rate Cards | Cost centre, driver, rate, version, source |
| Annex D variance form | Variance | Owner, root cause, action, due date, closure through approval |
| Annex E policy change | Approvals (policyChange chain) | Finance then Management |
| Annex G reconciliation | Sales & Ledger Reconciliation | CSV export |
| Slide 115 | Standard Cost Calculator | Golden example, tested |
| Slide 111 | Productivity Tables | Grid, lookup, change approval |

Open confirmations: final cost centre master, capacity, rates, inventory method, abnormal policy, UOM/CTA, PRManager / PRMangr definitions.
