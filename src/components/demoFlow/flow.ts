import { useSyncExternalStore } from 'react';
import type { IconName } from '../Icon';

/* ------------------------------------------------------------- Flow steps -- */

export interface FlowStep {
  n: number;
  id: string;
  route: string;
  title: string;
  short: string;
  icon: IconName;
  blurb: string;
}

const s = (n: number, id: string, title: string, short: string, icon: IconName, blurb: string): FlowStep => ({
  n, id, route: `/(app)/${id}`, title, short, icon, blurb,
});

export const FLOW: FlowStep[] = [
  s(1, 'step1-dashboard', 'Dashboard', 'Dashboard', 'layoutDashboard', 'Live snapshot of the current batch and shortcuts into the costing flow.'),
  s(2, 'step2-batch-setup', 'Product & Work Order', 'Work Order', 'clipboard', 'Pick the product, set the batch and create the work order.'),
  s(3, 'step3-process-flow', 'BOM & Route', 'BOM & Route', 'workflow', 'Raw material to packing: quantity, machine and cost centre at each stage.'),
  s(4, 'step4-production-entry', 'Production Entry', 'Production', 'scan', 'Enter material, machine, labour and utility usage. Each line calculates instantly.'),
  s(5, 'step5-yield-loss', 'Yield & Scrap', 'Yield', 'gauge', 'Good output against input gives yield % and scrap.'),
  s(6, 'step6-cost-calculation', 'Cost Calculation', 'Costing', 'calculator', 'Cost build-up, cost per KG and work-in-progress value.'),
  s(7, 'step7-cost-sheet', 'Product Cost Sheet', 'Cost Sheet', 'fileText', 'The batch cost sheet, ready to print.'),
  s(8, 'step8-profit-margin', 'Profitability', 'Profit', 'trendingUp', 'Sales value less cost gives profit and margin.'),
  s(9, 'step9-insights-view', 'Management Dashboard', 'Reports', 'pie', 'Trends and cost drivers for management.'),
  s(10, 'step10-pdf-export', 'PDF Export', 'PDF Export', 'download', 'Export the batch cost and profit report as a PDF.'),
];

export const flowById = (id: string): FlowStep | undefined => FLOW.find((f) => f.id === id);

/* ------------------------------------------------------------------ Store -- */

export interface Inputs {
  product: string;
  grade: string;
  route: string;
  woNo: string;
  customer: string;
  woCreated: boolean;
  batchQty: number; // input quantity, KG
  goodOutput: number; // KG
  rmQty: number;
  rmRate: number;
  machineHrs: number;
  machineRate: number;
  labourHrs: number;
  labourRate: number;
  kwh: number;
  kwhRate: number;
  overhead: number;
  wipMaterial: number;
  wipMachine: number;
  wipLabour: number;
  salesRate: number;
  shipQty: number;
}

export const DEFAULTS: Inputs = {
  product: '316L Seamless Tube', grade: '316L', route: 'HF', woNo: 'WO001', customer: 'ABC Industries', woCreated: false,
  batchQty: 1000, goodOutput: 940,
  rmQty: 1050, rmRate: 240,
  machineHrs: 12, machineRate: 1500,
  labourHrs: 40, labourRate: 500,
  kwh: 4000, kwhRate: 8,
  overhead: 25000,
  wipMaterial: 100000, wipMachine: 15000, wipLabour: 12000,
  salesRate: 450, shipQty: 940,
};

let state: Inputs = { ...DEFAULTS };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function setInputs(patch: Partial<Inputs>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const resetInputs = (): void => setInputs({ ...DEFAULTS });
export const useInputs = (): Inputs => useSyncExternalStore(subscribe, () => state, () => state);

/* ---------------------------------------------------- Manual formulas ------ */

const div = (a: number, b: number): number => (b > 0 ? a / b : 0);

export function calc(i: Inputs) {
  const material = i.rmQty * i.rmRate; // actual qty consumed x actual rate
  const machine = i.machineHrs * i.machineRate; // machine hours x machine hour rate
  const labour = i.labourHrs * i.labourRate; // labour hours x labour rate
  const utility = i.kwh * i.kwhRate; // consumption x utility rate
  const overhead = i.overhead;
  const total = material + machine + labour + utility + overhead;
  const yieldPct = div(i.goodOutput, i.batchQty) * 100; // good output / input x 100
  const scrap = Math.max(0, i.batchQty - i.goodOutput);
  const costPerKg = div(total, i.goodOutput); // total cost / good output
  const wip = i.wipMaterial + i.wipMachine + i.wipLabour; // material + conversion to date
  const revenue = i.salesRate * i.shipQty;
  const profit = revenue - total;
  const marginPct = div(profit, revenue) * 100;
  return { material, machine, labour, utility, overhead, total, yieldPct, scrap, costPerKg, wip, revenue, profit, marginPct };
}
export type Calc = ReturnType<typeof calc>;

/* ----------------------------------------------------------- Formatting ---- */

export const inr = (n: number): string => `${n < 0 ? '−' : ''}₹${Math.round(Math.abs(n)).toLocaleString('en-IN')}`;
export const num = (n: number): string => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

/* ---------------------------------------------------------- Sample lists --- */

export const PRODUCTS = [
  { code: 'T001', name: '316L Seamless Tube', grade: '316L', flow: 'HF' },
  { code: 'T002', name: '304 Seamless Tube', grade: '304', flow: 'HF' },
  { code: 'T003', name: '316L Welded Tube', grade: '316L', flow: 'CF' },
  { code: 'P001', name: '321 Precision Pipe', grade: '321', flow: 'HF' },
  { code: 'B001', name: '904L Round Bar', grade: '904L', flow: 'CF' },
];

export const STAGE_DEFS = [
  { name: 'Raw Material', machine: 'Store / Yard', cc: 'CC-100 Stores', icon: 'boxes' as IconName },
  { name: 'Cutting', machine: 'Band Saw 02', cc: 'CC-210 Cutting', icon: 'wrench' as IconName },
  { name: 'Forming', machine: 'Pilger Mill 01', cc: 'CC-220 Forming', icon: 'factory' as IconName },
  { name: 'Heat Treatment', machine: 'Annealing Furnace 03', cc: 'CC-230 Heat Treat', icon: 'zap' as IconName },
  { name: 'Testing', machine: 'Eddy Current Unit', cc: 'CC-240 Quality', icon: 'badgeCheck' as IconName },
  { name: 'Packing', machine: 'Packing Line 01', cc: 'CC-250 Dispatch', icon: 'package' as IconName },
];

/** Quantity at each stage: from RM issued down to good output (linear loss, demo only). */
export function stageQty(i: Inputs): number[] {
  const n = STAGE_DEFS.length - 1;
  return STAGE_DEFS.map((_, k) => i.rmQty - (i.rmQty - i.goodOutput) * (k / n));
}

export const MONTHS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const YIELD_HIST = [91.8, 92.6, 93.1, 93.5, 93.9];
export const COST_HIST = [388, 382, 377, 373, 371];
export const MONTHLY_PROD = [380, 410, 395, 430, 445, 460];

/* ------------------------------------------------------------ PDF (web) ---- */

export function reportHtml(i: Inputs, c: Calc): string {
  const row = (l: string, v: string, b = false) =>
    `<tr${b ? ' class="b"' : ''}><td>${l}</td><td class="r">${v}</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Cost Sheet ${i.woNo}</title><style>
body{font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#202936;margin:40px}
h1{margin:4px 0 2px;font-size:24px}small{color:#10A99F;letter-spacing:.08em;font-weight:700}
table{width:100%;border-collapse:collapse;margin:16px 0}td{padding:10px 8px;border-bottom:1px solid #ECEFEF;font-size:14px}
.r{text-align:right}.b td{font-weight:700;background:#F7F9F9}.m{display:flex;gap:28px;margin:14px 0;font-size:13px}
.m div span{display:block;color:#9299A1;font-size:11px}.t{color:#078F88}.f{color:#9299A1;font-size:11px;margin-top:24px}
</style></head><body>
<small>ALLEIMA INDIA PRIVATE LIMITED</small><h1>Product Cost Sheet</h1>
<div class="m"><div><span>Work Order</span>${i.woNo}</div><div><span>Product</span>${i.product}</div>
<div><span>Customer</span>${i.customer}</div><div><span>Route</span>${i.route}</div>
<div><span>Input</span>${num(i.batchQty)} KG</div><div><span>Good output</span>${num(i.goodOutput)} KG</div>
<div><span>Yield</span>${c.yieldPct.toFixed(1)}%</div></div>
<table>${row('Material Cost', inr(c.material))}${row('Machine Cost', inr(c.machine))}${row('Labour Cost', inr(c.labour))}
${row('Utility Cost', inr(c.utility))}${row('Overhead', inr(c.overhead))}${row('Total Cost', inr(c.total), true)}
${row('Cost per KG', `₹${Math.round(c.costPerKg)} / KG`, true)}</table>
<table>${row('Sales Value', `${inr(c.revenue)} (${num(i.shipQty)} KG × ₹${num(i.salesRate)})`)}${row('Profit', inr(c.profit), true)}
${row('Margin', `${c.marginPct.toFixed(2)}%`, true)}</table>
<div class="f">Generated by Alleima Cost Intelligence demo.</div>
<script>window.onload=function(){setTimeout(function(){window.print()},200)}</script></body></html>`;
}

export function exportPdf(i: Inputs, c: Calc): void {
  if (typeof window === 'undefined' || typeof window.open !== 'function') return;
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(reportHtml(i, c));
  w.document.close();
}
