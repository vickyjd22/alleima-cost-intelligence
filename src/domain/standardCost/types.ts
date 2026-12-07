/**
 * Standard-cost domain model (pure types).
 *
 * Source of the model: slide 115 "Calculating the standard cost - summary" and the
 * AIPL-CAM-001 manual §7 (BOM, routing, standard cost), §9 (machine-hour rate),
 * §14 (yield) and §15 (conversion cost allocation).
 */

/** Where a number came from, shown on every "Show the working" panel. */
export type DataSource =
  | 'slide-115'      // Calculating the standard cost - summary (reference PNG)
  | 'slide-111'      // Productivity tables (reference PNG)
  | 'manual'         // AIPL-CAM-001 PDF
  | 'template'       // Draft costing software input template (.xlsb)
  | 'assumption';    // Encrypted/unavailable reference: labelled sample value

export type FlowType = 'HF' | 'CF' | 'U-Bend' | 'HF+CF';

/** Cost class used by the profitability waterfall (manual §19.1). */
export type CostClass = 'conversion' | 'quality' | 'packing';

export interface Product {
  id: string;               // e.g. 4156768
  description: string;
  alloyCode: string;        // e.g. 18291
  alloy: string;            // e.g. 2RE10
  gradeGroup: string;
  flow: FlowType;
  od: number;               // finished outside diameter, mm
  wall: number;             // finished ID/T (wall or ID), mm
  alt: string;
  productAccount: string;
  profitCentre: string;
  routingId: string;
  source: DataSource;
}

/** Ingoing product (bar or hollow) or scrap-return line of the material cost block. */
export interface MaterialLine {
  id: string;
  kind: 'ingoing' | 'scrapReturn';
  itemCode: string;
  description: string;
  od: number;
  idt: number;
  /** kg of this item per 100 kg of finished output (slide column "Yield"). */
  kgPer100: number;
  varPerKg: number;
  fixedPerKg: number;
  /** Ingoing product is another product's standard cost (e.g. U-bend takes the straight CF tube). */
  fromProductId?: string;
}

export interface RoutingOp {
  seq: number;
  costCentre: string;       // direct cost centre code
  name: string;
  od: number;
  idt: number;
  /** kg of material at this operation per 100 kg of finished output (cumulative yield step). */
  kgPer100: number;
  /** false for weighing steps: they carry quantity but no hourly charge. */
  charged: boolean;
  /** productivity table id */
  tableId: string;
  costClass: CostClass;
}

export interface Routing {
  id: string;
  productId: string;
  version: number;
  materials: MaterialLine[];
  ops: RoutingOp[];
  source: DataSource;
}

export interface ProductivityTable {
  id: string;
  costCentre: string;
  name: string;
  kind: 'matrix' | 'flat';
  flat?: number;            // kg/h when kind === 'flat'
  ods: number[];            // outside dimension columns (ascending)
  wts: number[];            // wall thickness rows (ascending)
  values: number[][];       // values[wtIndex][odIndex] in kg/h
  version: number;
  source: DataSource;
}

/**
 * Budgeted rate card of a direct cost centre (manual §7.6, §9.1).
 * Hourly rate = budgeted pool / budgeted charging hours, split variable and fixed.
 */
export interface RateCard {
  costCentre: string;
  name: string;
  flow: string;
  budgetHours: number;
  poolVariable: number;     // budgeted variable cost, currency units per year
  poolFixed: number;        // budgeted fixed cost incl. own direct cost
  allocatedInFixed: number; // fixed cost received from service cost centres (§7.6)
  version: number;
  source: DataSource;
}

/* ---------------------------------------------------------------- Working -- */

export interface WorkingInput { name: string; value: string | number }

/** A traceable calculation step: what, formula, substituted numbers, result, source. */
export interface Working {
  id: string;
  label: string;
  formula: string;
  substituted: string;
  value: number;
  unit: string;
  inputs: WorkingInput[];
  source: string;
}

export interface Warning { level: 'error' | 'warn' | 'info'; code: string; message: string }

/* ----------------------------------------------------------- Calc results -- */

export interface MaterialLineResult {
  line: MaterialLine;
  varCost: number;          // per kg output: varPerKg x kgPer100 / 100 (negative for scrap return)
  fixedCost: number;
  totalCost: number;
  working: Working;
}

export interface MaterialResult {
  lines: MaterialLineResult[];
  variable: number;
  fixed: number;
  total: number;
  /** 100 / ingoing kg per 100 kg output. */
  totalYieldPct: number;
  gross: number;            // before scrap credit (used by WIP)
  working: Working;
}

export interface OpResult {
  op: RoutingOp;
  productivity: number;     // kg/h used
  method: 'exact' | 'interpolated' | 'clamped' | 'flat' | 'none';
  hourlyVariable: number;
  hourlyFixed: number;
  variable: number;         // per kg output
  fixed: number;
  total: number;
  hoursPerKgOutput: number; // (kgPer100/100) / productivity
  working: Working;
}

export interface ConversionResult {
  ops: OpResult[];
  variable: number;
  fixed: number;
  total: number;
}

export interface StandardCostResult {
  productId: string;
  routingVersion: number;
  material: MaterialResult;
  conversion: ConversionResult;
  variable: number;
  fixed: number;
  total: number;            // standard cost per kg of finished output
  totalYieldPct: number;
  warnings: Warning[];
  workings: Working[];
}
