# Alleima Cost Intelligence: Client Review Plan

The application has been cut down to 17 screens. They are arranged in the order the costing process runs, and each role sees only its own screens. The other 27 screens are hidden from navigation. Their code is still there, and they can be brought back by removing `hidden` in `src/config/modules.ts`.

## 1. The costing process (sidebar order)

| Step | Screen | What it shows | Formula used |
|---|---|---|---|
| Home | Dashboard | Products, active work orders, WIP, batch cost, yield | Live from inputs |
| 1 · Order & Masters | Product & Work Order | Choose product, enter customer and batch qty, create the WO | — |
| | BOM & Route | Raw Material → Cutting → Forming → Heat Treatment → Testing → Packing, with qty, machine and cost centre | — |
| | Cost Centres | Cost centre master | — |
| 2 · Production | Traveller Card | Stage-by-stage status of the work order | — |
| | Production Entry | RM, machine, labour, utility and overhead inputs | Qty × Rate, Hours × Rate, KWH × Rate |
| | Yield & Scrap | Input against good output | Yield % = Good Output ÷ Input × 100 |
| 3 · Costing | Cost Calculation | Cost build-up, cost per KG, WIP | Total = M + Mc + L + U + OH; Cost/KG = Total ÷ Good Output; WIP = Material + Conversion to date |
| | WIP Valuation | Open WIP by stage | — |
| | Variance Analysis | Actual against standard | — |
| | Product Cost Sheet | Printable cost sheet | — |
| 4 · Profit & Close | Profitability | Revenue, profit, margin, waterfall chart | Revenue = Rate × Shipment; Profit = Revenue − Cost |
| | Customer Profitability | Margin by customer | — |
| | Cost-to-Ledger Reconciliation | Costing tied back to finance (SOPIC) | — |
| | Monthly Cost Close | Close checklist | — |
| 5 · Reports | Management Dashboard | Yield trend, cost trend, monthly production, top cost drivers | Current batch plus sample history |
| | PDF Export | Cost sheet and profit summary as a PDF | — |

## 2. What each role sees

| Screen | Management | Costing | Finance | Production Mgr | Operator |
|---|:-:|:-:|:-:|:-:|:-:|
| Dashboard | ✔ | ✔ | ✔ | ✔ (no cost tiles) | ✔ (no cost tiles) |
| Product & Work Order | ✔ | ✔ | | ✔ | ✔ |
| BOM & Route | ✔ | ✔ | | ✔ | ✔ |
| Cost Centres | ✔ | ✔ | ✔ | | |
| Traveller Card | ✔ | ✔ | | ✔ | ✔ |
| Production Entry | ✔ | ✔ | | ✔ | ✔ |
| Yield & Scrap | ✔ | ✔ | ✔ | ✔ | ✔ |
| Cost Calculation | ✔ | ✔ | ✔ | | |
| WIP Valuation | ✔ | ✔ | ✔ | ✔ | |
| Variance Analysis | ✔ | ✔ | ✔ | ✔ | |
| Product Cost Sheet | ✔ | ✔ | ✔ | | |
| Profitability | ✔ | ✔ | ✔ | | |
| Customer Profitability | ✔ | ✔ | ✔ | | |
| Cost-to-Ledger Reconciliation | ✔ | ✔ | ✔ | | |
| Monthly Cost Close | ✔ | ✔ | ✔ | | |
| Management Dashboard | ✔ | ✔ | ✔ | | |
| PDF Export | ✔ | ✔ | ✔ | | |
| **Total** | **17** | **17** | **13** | **8** | **6** |

Operators and the production manager never see rupee values. The step tracker at the top of each guided screen, and the Back/Next buttons, skip any step the role cannot open.

## 3. Demo script (about 30 minutes)

Sign in with one of the demo buttons. The password for every account is `Demo1234!`.

1. **Production Manager** (`production@alleima.example`, 5 min): Dashboard → Product & Work Order (create WO001, 1000 KG) → BOM & Route → Traveller Card → Production Entry → Yield & Scrap (940 KG gives 94%, 60 KG scrap).
2. **Costing Manager** (`costing@alleima.example`, 10 min): Production Entry (change RM rate live) → Cost Calculation (₹3,47,000, ₹369/KG, WIP ₹1,27,000) → Variance Analysis → Product Cost Sheet.
3. **Finance** (`finance@alleima.example`, 8 min): Profitability (₹450 × 940 = ₹4,23,000, profit ₹76,000, margin 17.97%) → Cost-to-Ledger Reconciliation → Monthly Cost Close.
4. **Management** (`demo@alleima.example`, 5 min): Management Dashboard → PDF Export.
5. **Operator** (`operator@alleima.example`, 2 min): shows the reduced menu, with no cost data.

Use **Reset sample data** on the Dashboard to restore the manual's example values between runs.

## 4. Hidden for this review

These screens are out of agreed scope, or they duplicate a screen above:

- Approvals, Exception Centre, Audit Readiness, Admin & Audit
- Imports, Integrations
- Cost Allocation Engine, Standard Cost Simulator, Costing Workbench
- Production Planning, Inventory, Engineering, Quality, Production Data Capture
- Legacy duplicates: Overview, Guided Journey, Work Orders & Travellers, Work Order Mgmt, Product Master (full), BOM Management, Routing Designer, Reports & Analytics, Product Profitability, Yield & Scrap Analytics, Management Analytics, Client Review, Notifications

## 5. Questions to confirm with the client

1. Does the step order match how Alleima runs costing each month?
2. Is the role-to-screen matrix in section 2 correct? Should Finance see BOM & Route or Production Entry?
3. Are the formulas in section 1 the ones the costing manual uses, and are they enough for phase 1?
4. Which hidden module is needed next (for example approvals, or allocation of overheads to cost centres)?
5. Which items need real data next (RM rates, machine hour rates, labour rates, utility rates, overhead basis)?
