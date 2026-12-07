# Formula register

Every calculation in the app, where it comes from, and where it lives in the code. Please confirm or correct each line. "Source" is the reference file that defines it: **S115** = slide "Calculating the standard cost - summary", **S111** = slide "Productivity tables", **Manual** = AIPL-CAM-001 V2.0, **Template** = Draft_Alleima_Costing_Software_Input_Template (.xlsb).

All arithmetic uses decimal.js; stored results are rounded to 4 decimals, screens show 2.

## Standard cost (per kg of finished output)

| # | Formula | Source | Code |
|---|---|---|---|
| 1 | Ingoing line cost = cost per kg × (kg of the item per 100 kg output ÷ 100). Variable and fixed are separate. | S115 | `materialCost.ts` |
| 2 | Scrap return credit = scrap cost per kg × (scrap kg per 100 kg output ÷ 100), subtracted. | S115, Manual §14.2 | `materialCost.ts` |
| 3 | Standard material cost = Σ ingoing lines − scrap return credit. | S115 | `materialCost.ts` |
| 4 | Total yield % = 100 ÷ ingoing kg per 100 kg output × 100. (28.20 × 1.28 = 36.10; 11.70 × 0.24 = 2.81; net 33.29; yield 78%) | S115 | `materialCost.ts` |
| 5 | Operation cost per kg output = (hourly rate ÷ productivity kg/h) × (kg of material at the operation per 100 kg output ÷ 100). Variable and fixed separately. (Cutting 740 ÷ 764 × 1.28 = 1.24; Drilling 959 ÷ 338 × 1.15 = 3.26) | S115 | `conversionCost.ts` |
| 6 | Weighing steps carry quantity and no charge. | S115 | `conversionCost.ts` |
| 7 | Standard conversion cost = Σ operation costs. | S115, Manual §15.1 | `conversionCost.ts` |
| 8 | Standard cost per kg = standard material + standard conversion (variable, fixed and total). 33.29 + 31.53 = 64.81 | S115, Manual §7.1 | `standardCost.ts` |
| 9 | Yield steps down along the route (128 → 115 → 109 → 100); a value below 100 (yield above 100%) is an error; a rise is a warning. | S115 | `conversionCost.ts` |
| 10 | An ingoing product can be another product's standard cost (U-bend takes the straight CF tube). | Manual §5, S115 | `store/helpers.ts` |

## Rates and productivity

| # | Formula | Source | Code |
|---|---|---|---|
| 11 | Hourly rate of a direct cost centre = budgeted pool ÷ budgeted charging hours; fixed includes cost allocated in from service centres. | Manual §7.6 | `rates.ts` |
| 12 | Machine-hour rate = annual allocable machine cost ÷ practical machine hours. | Manual §9.1 | `lib/costing.ts` |
| 13 | Productivity (kg/h) by outside dimension and wall thickness of the incoming material: grid cell; bilinear interpolation between grid points; nearest edge (flagged) outside the grid; flat value for flat tables. | S111 | `productivity.ts` |
| 14 | Slide 111 grid values: round(100 × 1.05^(column index + row index)): 100 at OD 18 / wall 1.0, 198 at OD 28 / wall 3.0, 279 at OD 36 / wall 3.6. | S111 | `data/alleima/masters.ts` |
| 15 | Tables are updated at least yearly, from theoretical pace and history, and approved before they change standard cost. | S111 | workflow `productivityChange` |

## Actual cost and variances

| # | Formula | Source | Code |
|---|---|---|---|
| 16 | Conversion is charged at the standard hourly rate on actual hours. | Manual §7.6 | `actualCost.ts` |
| 17 | Material price variance = actual qty × (standard rate − actual landed rate). | Manual §6.3 | `actualCost.ts` |
| 18 | Material usage variance = (standard qty for actual output − actual qty) × standard rate. | Manual §6.3 | `actualCost.ts` |
| 19 | Scrap recovery variance = actual scrap credit − standard scrap credit. | Manual §14.2 | `actualCost.ts` |
| 20 | Efficiency variance per operation = (standard hours − actual hours) × standard rate per hour. | Manual §7.6, §9.4 | `actualCost.ts` |
| 21 | Identity: standard cost of actual output − actual cost = (17) + (18) + (19) + (20). Tested. | derived | `actualCost.ts` |
| 22 | Yield variance = (actual output − expected output at standard yield) × standard cost per kg. Shown as analysis; it overlaps (18) and is not added. | Manual §14.3 | `actualCost.ts` |
| 23 | Cost-centre variance = cost variance (budget − actual) + utilization variance (standard rate × (credited − budgeted hours)). | Manual §15.4 | `actualCost.ts` |
| 24 | A variance is material when |variance| ≥ 1.5% of the standard cost of the order (**assumption**, to be set by management) and then needs an Annexure D investigation. | Manual §20.3 | `PARAMS` |

## WIP, allocation, profit

| # | Formula | Source | Code |
|---|---|---|---|
| 25 | WIP at standard = kg at stage × 100 ÷ (kg per 100 of the next operation) × (gross material + conversion of operations 1..n). | Manual §13.1 | `wip.ts` |
| 26 | WIP age = days from the last confirmed production movement to period end; bands 0-30, 31-60, 61-90, >90. | Manual §13.3, §23 | `wip.ts` |
| 27 | Service pool allocated on its driver (machine hours, test hours, tonnes handled, headcount); largest-remainder rounding so allocated = pool; a non-zero difference blocks posting. | Manual §15.2, §15.3, §16.4 | `allocation.ts` |
| 28 | Margin waterfall: net sales realization − RM − conversion − quality/testing − packing − S&D = order contribution. S&D per kg is an **assumption**. | Manual §19.1 | `profitability.ts` |
| 29 | Sensitivity: cost = material × (1 + RM %) × (current yield ÷ new yield) + conversion × (1 + conversion %) + S&D. | Manual §19.3 | `profitability.tsx` |
| 30 | Financial profit = cost profit + income excluded − expenses excluded ± stock valuation difference ± other. | Manual §18.2 | `finance.tsx` |
| 31 | Standard to actual gross profit bridge: cost, utilization, price, production, stock, scrap, other indirect variances. | Manual §19.4, §20.4, §23.2 | `kpis.tsx` |

## Controls

| Rule | Meaning | Code |
|---|---|---|
| APR-01 | Maker cannot approve; the same person cannot approve two steps. | `workflow.ts` |
| APR-02 | A decision on a record that changed since review is blocked. | `workflow.ts` |
| COST-02 | An approved run is immutable; recalculation creates a new version that supersedes it. | `scenario.ts` |
| WO-01 / WO-03 | Release needs material readiness; completion needs quality clearance. | `domain/services.ts` |
| INV-02 | No negative heat/bar balance. | `domain/services.ts` |
| PER-01 | No posting into a locked period; unlock needs two approvals. | `domain/close.ts` |
| V001-V007 | Template validation rules, evaluated live in Audit Trail, RACI & CRA-1. | `audit-readiness.tsx` |

## KPI triggers (manual §23, recommended not statutory)

RM cost/kg ±3% vs standard · yield ±2 points · conversion cost/kg ±5% · machine loading below plan by more than 10% · breakdown above 5% · WIP bands 30/60/90 days · consumable and energy ±5% (no data in demo) · order margin below approved floor · cost pool reconciliation must equal zero.

## Open points for the client

1. Currency of slide 115 (no unit is printed). Amounts show as plain currency units.
2. Budget hours per year for the slide cost centres (2,000 assumed).
3. Materiality threshold for variance investigations (1.5% assumed).
4. Selling and distribution per kg (2.4 assumed); §16.3 asks for a causal driver.
5. Whether productivity tables differ by grade (slide 111 mentions extra tables per grade).
6. Which tables the real Product Master, routing and CC Report files will populate (nine of the ten Excel files in References are Office-encrypted).
