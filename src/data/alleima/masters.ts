/**
 * Master data for the v2 costing flow.
 *
 * REAL (from ./References):
 *   - Product 4156768 / alloy 2RE10: complete routing, yields, hourly rates and productivity of
 *     slide 115 "Calculating the standard cost - summary".
 *   - Productivity matrix of slide 111 (kg/h by outside dimension and wall thickness).
 *   - Cost centre master (119 rows), G/L allocation keys, validation rules, close steps,
 *     report catalogue, data-source matrix: input template (.xlsb).
 *   - Routes HF / CF / U-Bend and cost centre codes: manual §5 (Annexure H).
 *
 * ASSUMPTION (source files are Office-encrypted and unreadable): the other three products,
 * their rates, budget hours, flat productivities, scrap rates and every transaction value.
 * Each record carries `source: 'assumption'` and the UI labels it.
 */
import type { Product, ProductivityTable, RateCard, Routing, RoutingOp, MaterialLine, CostClass, DataSource } from '../../domain/standardCost/types';
import { cardFromRates } from '../../domain/standardCost/rates';
import type { Heat } from '../../domain/model';

/* ---------------------------------------------------- Slide 111 matrix ---- */

const S111_ODS = [18, 20, 22, 26, 28, 30, 32, 34, 36];
const S111_WTS = [1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 2.2, 2.4, 2.6, 2.8, 3.0, 3.2, 3.4, 3.6];
/**
 * Slide 111 values follow round(100 x 1.05^(col + row)): 100, 105, 110, 116, ... 279.
 * Spot checks against the slide: (wall 1.0, OD 18)=100, (3.0, 28)=198, (3.6, 36)=279.
 */
const s111Values = (): number[][] =>
  S111_WTS.map((_, r) => S111_ODS.map((_, c) => Math.round(100 * Math.pow(1.05, r + c))));

const matrixTable = (id: string, costCentre: string, name: string, source: DataSource): ProductivityTable => ({
  id, costCentre, name, kind: 'matrix', ods: S111_ODS, wts: S111_WTS, values: s111Values(), version: 1, source,
});
const flatTable = (id: string, costCentre: string, name: string, kgPerHr: number, source: DataSource): ProductivityTable => ({
  id, costCentre, name, kind: 'flat', flat: kgPerHr, ods: [], wts: [], values: [], version: 1, source,
});

/* ------------------------------------------------- Product 1: slide 115 --- */

interface SlideOp { cc: string; name: string; od: number; idt: number; kg: number; prod: number; v: number; f: number; charged: boolean; cls: CostClass }
const SLIDE_OPS: SlideOp[] = [
  { cc: '501', name: 'Weighing in', od: 138, idt: 0, kg: 128, prod: 100, v: 0, f: 0, charged: false, cls: 'conversion' },
  { cc: '911', name: 'Cutting', od: 138, idt: 0, kg: 128, prod: 764, v: 740, f: 485, charged: true, cls: 'conversion' },
  { cc: '912', name: 'Drilling', od: 138, idt: 0, kg: 115, prod: 338, v: 959, f: 524, charged: true, cls: 'conversion' },
  { cc: '914', name: 'Grinding', od: 138, idt: 5.7, kg: 115, prod: 1610, v: 509, f: 512, charged: true, cls: 'conversion' },
  { cc: '918', name: 'Degreasing', od: 138, idt: 5.7, kg: 115, prod: 6443, v: 2294, f: 2124, charged: true, cls: 'conversion' },
  { cc: '926', name: 'Extrusion', od: 138, idt: 5.7, kg: 109, prod: 2343, v: 16463, f: 11976, charged: true, cls: 'conversion' },
  { cc: '962', name: 'Prep', od: 60.3, idt: 5, kg: 109, prod: 8388, v: 270, f: 0, charged: true, cls: 'conversion' },
  { cc: '963', name: 'Straightening', od: 60.3, idt: 5, kg: 109, prod: 1952, v: 1780, f: 1791, charged: true, cls: 'conversion' },
  { cc: '952', name: 'Pickling', od: 60.3, idt: 5, kg: 109, prod: 100, v: 101, f: 44, charged: true, cls: 'conversion' },
  { cc: '977', name: 'Inspection', od: 60.3, idt: 5, kg: 100, prod: 1322, v: 2689, f: 3416, charged: true, cls: 'quality' },
  { cc: '952', name: 'Pickling', od: 60.3, idt: 5, kg: 100, prod: 100, v: 101, f: 44, charged: true, cls: 'conversion' },
  { cc: '9508', name: 'Weighing out', od: 60.3, idt: 5, kg: 100, prod: 100, v: 0, f: 0, charged: false, cls: 'packing' },
];
/** Budget hours per year for slide cost centres (ASSUMPTION: the slide gives rates, not budgets). */
const SLIDE_BUDGET_HOURS = 2000;

/* ------------------------------------------------------------ Builders ---- */

interface OpDef { cc: string; name: string; od: number; idt: number; kg: number; charged?: boolean; cls?: CostClass; table?: string }
const ops = (rows: OpDef[], prefix: string): RoutingOp[] =>
  rows.map((r, i) => ({
    seq: i + 1, costCentre: r.cc, name: r.name, od: r.od, idt: r.idt, kgPer100: r.kg,
    charged: r.charged ?? true, tableId: r.table ?? `PT-${prefix}-${i + 1}`, costClass: r.cls ?? 'conversion',
  }));

/* ------------------------------------------------------------- Products ---- */

export const PRODUCTS: Product[] = [
  { id: '4156768', description: 'Seamless tube OD 60.3 x 5.0, extruded (slide 115 example)', alloyCode: '18291', alloy: '2RE10', gradeGroup: 'Austenitic', flow: 'HF', od: 60.3, wall: 5, alt: '70', productAccount: '365', profitCentre: '514', routingId: 'RT-4156768', source: 'slide-115' },
  { id: '4156801', description: 'Cold-flow tube OD 22.0 x 1.6, pilgered', alloyCode: 'A-316L', alloy: 'TP316L', gradeGroup: 'Austenitic', flow: 'CF', od: 22, wall: 1.6, alt: '10', productAccount: '366', profitCentre: '514', routingId: 'RT-4156801', source: 'assumption' },
  { id: '4156802', description: 'Hot-flow hollow OD 114.3 x 8.0', alloyCode: 'A-2205', alloy: '2205', gradeGroup: 'Duplex', flow: 'HF', od: 114.3, wall: 8, alt: '10', productAccount: '367', profitCentre: '513', routingId: 'RT-4156802', source: 'assumption' },
  { id: '4156803', description: 'U-bend heat-exchanger tube OD 22.0 x 1.6', alloyCode: 'A-316L', alloy: 'TP316L', gradeGroup: 'Austenitic', flow: 'U-Bend', od: 22, wall: 1.6, alt: '20', productAccount: '368', profitCentre: '517', routingId: 'RT-4156803', source: 'assumption' },
];

const slideMaterials: MaterialLine[] = [
  { id: 'M1', kind: 'ingoing', itemCode: '3050125', description: 'Bar / hollow, ingoing product', od: 138, idt: 0, kgPer100: 128, varPerKg: 28.2, fixedPerKg: 0 },
  { id: 'M2', kind: 'scrapReturn', itemCode: 'SCRAP', description: 'Scrap return', od: 0, idt: 0, kgPer100: 24, varPerKg: 11.7, fixedPerKg: 0 },
];

const CF_OPS: OpDef[] = [
  { cc: '820410309', name: 'Pilgering', od: 28, idt: 3.0, kg: 120, table: 'PT-820410309' },
  { cc: '820410275', name: 'Degreasing', od: 22, idt: 1.6, kg: 118 },
  { cc: '820410310', name: 'Annealing', od: 22, idt: 1.6, kg: 114 },
  { cc: '820410349', name: 'CF Straightening', od: 22, idt: 1.6, kg: 110 },
  { cc: '820410331', name: 'CF Cutting / Deburring', od: 22, idt: 1.6, kg: 108 },
  { cc: '820410334', name: 'Pickling', od: 22, idt: 1.6, kg: 106 },
  { cc: '820410336', name: 'Straight Tube Hydro Testing', od: 22, idt: 1.6, kg: 104, cls: 'quality' },
  { cc: '820410335', name: 'Eddy Current Testing & Marking', od: 22, idt: 1.6, kg: 102, cls: 'quality' },
  { cc: '820410273', name: 'Final Inspection & Packing', od: 22, idt: 1.6, kg: 100, cls: 'packing' },
];
const HF_OPS: OpDef[] = [
  { cc: '820410300', name: 'Circular Saw cutting', od: 180, idt: 0, kg: 135 },
  { cc: '820410301', name: 'Bandsaw cutting', od: 180, idt: 0, kg: 135 },
  { cc: '820410302', name: 'Deep Hole Drilling', od: 180, idt: 0, kg: 128 },
  { cc: '820410304', name: 'End radiusing / billet cleaning', od: 180, idt: 40, kg: 126 },
  { cc: '820410151', name: 'Hot Extrusion Press', od: 180, idt: 40, kg: 118 },
  { cc: '820410306', name: 'HF Straightening', od: 114.3, idt: 8, kg: 112 },
  { cc: '820410306', name: 'HF Cutting & Deburring', od: 114.3, idt: 8, kg: 108 },
  { cc: 'NEW-OPEN-ANNEAL', name: 'Open Annealing (new CC pending, §5.1)', od: 114.3, idt: 8, kg: 108 },
  { cc: '820410307', name: 'Pickling / Deglassing', od: 114.3, idt: 8, kg: 106 },
  { cc: '820410326', name: 'Hydro Test', od: 114.3, idt: 8, kg: 104, cls: 'quality' },
  { cc: '820410306', name: 'HF Final Inspection', od: 114.3, idt: 8, kg: 102, cls: 'quality' },
  { cc: '820410308', name: 'Marking, Final Release & Packing', od: 114.3, idt: 8, kg: 100, cls: 'packing' },
];
const UB_OPS: OpDef[] = [
  { cc: '820410352', name: 'U-Bending', od: 22, idt: 1.6, kg: 104 },
  { cc: 'SR-FURNACE', name: 'SR Furnace (validate dedicated CC, §5.3)', od: 22, idt: 1.6, kg: 103 },
  { cc: '820410354', name: 'U-Tube Hydro Testing', od: 22, idt: 1.6, kg: 102, cls: 'quality' },
  { cc: '820410351', name: 'Cutting & Deburring', od: 22, idt: 1.6, kg: 102 },
  { cc: '820410357', name: 'Pickling', od: 22, idt: 1.6, kg: 101 },
  { cc: '820410353', name: 'Dye Penetrant Testing', od: 22, idt: 1.6, kg: 101, cls: 'quality' },
  { cc: '820410355', name: 'Final Inspection', od: 22, idt: 1.6, kg: 100, cls: 'quality' },
  { cc: '820410356', name: 'Marking & Packing', od: 22, idt: 1.6, kg: 100, cls: 'packing' },
];

export const ROUTINGS: Routing[] = [
  {
    id: 'RT-4156768', productId: '4156768', version: 1, source: 'slide-115', materials: slideMaterials,
    ops: SLIDE_OPS.map((o, i) => ({
      seq: i + 1, costCentre: o.cc, name: o.name, od: o.od, idt: o.idt, kgPer100: o.kg, charged: o.charged,
      tableId: `PT-${o.cc}`, costClass: o.cls,
    })),
  },
  {
    id: 'RT-4156801', productId: '4156801', version: 1, source: 'assumption', ops: ops(CF_OPS, 'CF'),
    materials: [
      { id: 'M1', kind: 'ingoing', itemCode: 'HOLLOW-316L-28x3', description: 'Hollow 316L OD 28 x 3.0', od: 28, idt: 3, kgPer100: 120, varPerKg: 55, fixedPerKg: 0 },
      { id: 'M2', kind: 'scrapReturn', itemCode: 'SCRAP-CF', description: 'CF scrap return', od: 0, idt: 0, kgPer100: 16, varPerKg: 18, fixedPerKg: 0 },
    ],
  },
  {
    id: 'RT-4156802', productId: '4156802', version: 1, source: 'assumption', ops: ops(HF_OPS, 'HF'),
    materials: [
      { id: 'M1', kind: 'ingoing', itemCode: 'BILLET-2205-180', description: 'Billet 2205 OD 180', od: 180, idt: 0, kgPer100: 135, varPerKg: 31.4, fixedPerKg: 0 },
      { id: 'M2', kind: 'scrapReturn', itemCode: 'SCRAP-HF', description: 'HF scrap return', od: 0, idt: 0, kgPer100: 26, varPerKg: 14, fixedPerKg: 0 },
    ],
  },
  {
    id: 'RT-4156803', productId: '4156803', version: 1, source: 'assumption', ops: ops(UB_OPS, 'UB'),
    materials: [
      { id: 'M1', kind: 'ingoing', itemCode: 'FG-4156801', description: 'Straight CF tube 4156801 (internal transfer at its standard cost)', od: 22, idt: 1.6, kgPer100: 104, varPerKg: 0, fixedPerKg: 0, fromProductId: '4156801' },
      { id: 'M2', kind: 'scrapReturn', itemCode: 'SCRAP-UB', description: 'U-bend scrap return', od: 0, idt: 0, kgPer100: 3, varPerKg: 12, fixedPerKg: 0 },
    ],
  },
];

/* ----------------------------------------- Productivity tables, rate cards -- */

/** [costCentre, name, flow, variable rate/h, fixed rate/h, budget hours/yr, flat kg/h] (ASSUMPTION rows) */
type RateRow = [string, string, string, number, number, number, number];
const ASSUMED: RateRow[] = [
  ['820410309', 'Pilgering', 'Cold Flow', 1800, 2600, 3000, 0],
  ['820410275', 'Degreasing', 'Cold Flow', 300, 260, 3000, 4200],
  ['820410310', 'CF Annealing', 'Cold Flow', 900, 1400, 3000, 900],
  ['820410349', 'Straightening - Cold', 'Cold Flow', 350, 420, 3000, 650],
  ['820410331', 'Cutting - Fix Length', 'Cold Flow', 220, 300, 3000, 700],
  ['820410334', 'Aneal Pickle - CF', 'Cold Flow', 380, 450, 3000, 800],
  ['820410336', 'Hydro Testing - CF', 'Cold Flow', 260, 340, 3000, 500],
  ['820410335', 'EC Test & Marking', 'Cold Flow', 240, 310, 3000, 600],
  ['820410273', 'Final inspection & Packing', 'TM21-HX', 200, 280, 3000, 450],
  ['820410300', 'Circular Saw', 'Hot Flow', 400, 500, 2800, 600],
  ['820410301', 'Band saws', 'Hot Flow', 300, 380, 2800, 450],
  ['820410302', 'Deep Hole Drilling', 'Hot Flow', 700, 900, 2800, 120],
  ['820410304', 'End phasing in house', 'Hot Flow', 250, 300, 2800, 900],
  ['820410151', 'PRESS (hot extrusion)', 'Hot Flow', 9000, 7500, 3200, 1800],
  ['820410306', 'HF Finishing and inspection', 'Hot Flow', 400, 520, 2800, 700],
  ['NEW-OPEN-ANNEAL', 'Open Annealing (new CC pending)', 'Hot Flow', 1100, 1500, 2800, 1000],
  ['820410307', 'Pickling', 'Hot Flow', 420, 480, 2800, 900],
  ['820410326', 'Hydro Testing', 'Hot Flow', 280, 360, 2800, 600],
  ['820410308', 'HF Testing, marking', 'Hot Flow', 220, 300, 2800, 800],
  ['820410352', 'U-BENDING', 'U-Bend', 500, 700, 2400, 300],
  ['SR-FURNACE', 'SR Furnace (validate dedicated CC)', 'U-Bend', 600, 900, 2400, 400],
  ['820410354', 'U-HYDRO TEST', 'U-Bend', 260, 340, 2400, 250],
  ['820410351', 'U-LEG CUT & DEBURING', 'U-Bend', 240, 300, 2400, 350],
  ['820410357', 'U-PICKLING', 'U-Bend', 380, 450, 2400, 500],
  ['820410353', 'U-Dye penetrant / stress relieve', 'U-Bend', 300, 380, 2400, 350],
  ['820410355', 'U-FINAL INSPECTION', 'U-Bend', 200, 280, 2400, 300],
  ['820410356', 'U-PACKING', 'U-Bend', 180, 240, 2400, 400],
];

const slideCards: RateCard[] = [...new Map(SLIDE_OPS.filter((o) => o.charged).map((o) => [o.cc, o])).values()].map((o) =>
  cardFromRates({ costCentre: o.cc, name: `${o.name} (slide 115)`, flow: 'Slide 115', source: 'slide-115' }, SLIDE_BUDGET_HOURS, o.v, o.f));

export const RATE_CARDS: RateCard[] = [
  ...slideCards,
  ...ASSUMED.map(([cc, name, flow, v, f, h]) => cardFromRates({ costCentre: cc, name, flow, source: 'assumption' }, h, v, f)),
];

const slideTables: ProductivityTable[] = [...new Map(SLIDE_OPS.filter((o) => o.charged).map((o) => [`PT-${o.cc}`, o])).values()].map((o) =>
  flatTable(`PT-${o.cc}`, o.cc, `${o.name} (slide 115)`, o.prod, 'slide-115'));

/** Productivity tables per operation. Table ids follow the routing: PT-<route>-<seq> or PT-<cc>. */
export const PRODUCTIVITY_TABLES: ProductivityTable[] = [
  ...slideTables,
  matrixTable('PT-820410309', '820410309', 'Pilgering: OD x wall matrix (slide 111)', 'slide-111'),
  ...[
    { rows: CF_OPS, prefix: 'CF' }, { rows: HF_OPS, prefix: 'HF' }, { rows: UB_OPS, prefix: 'UB' },
  ].flatMap(({ rows, prefix }) =>
    rows.flatMap((r, i): ProductivityTable[] => {
      if (r.table === 'PT-820410309') return [];
      const flat = ASSUMED.find((a) => a[0] === r.cc)?.[6] ?? 0;
      return [flatTable(`PT-${prefix}-${i + 1}`, r.cc, `${r.name}`, flat, 'assumption')];
    })),
];

/* ------------------------------------------------------------- Raw material -- */

export const HEATS: Heat[] = [
  { id: 'H-0771', itemCode: '3050125', description: 'Bar 2RE10 OD 138', receivedKg: 12000, landedRate: 29.1, receivedOn: '2026-08-18' },
  { id: 'H-0772', itemCode: '3050125', description: 'Bar 2RE10 OD 138', receivedKg: 8000, landedRate: 27.6, receivedOn: '2026-09-02' },
  { id: 'H-0801', itemCode: 'HOLLOW-316L-28x3', description: 'Hollow 316L OD 28 x 3.0', receivedKg: 6000, landedRate: 56.2, receivedOn: '2026-08-25' },
  { id: 'H-0901', itemCode: 'BILLET-2205-180', description: 'Billet 2205 OD 180', receivedKg: 9000, landedRate: 32.1, receivedOn: '2026-08-30' },
  { id: 'H-0951', itemCode: 'FG-4156801', description: 'Straight CF tube 4156801 (internal)', receivedKg: 3000, landedRate: 0, receivedOn: '2026-09-05' },
];

export const CUSTOMERS = [
  { id: 'C-A', name: 'Customer A (boiler OEM)' },
  { id: 'C-B', name: 'Customer B (heat exchanger OEM)' },
  { id: 'C-C', name: 'Customer C (oil & gas EPC)' },
  { id: 'C-D', name: 'Customer D (export distributor)' },
];

export const PROFIT_CENTRES = ['513', '514', '517'];

/** Business parameters. ASSUMPTION values are labelled in the UI. */
export const PARAMS = {
  plantId: 'mehsana',
  periodEnd: '2026-09-30',
  workingPeriod: '202609',
  closedPeriods: ['202607', '202608'],
  /** manual §23 suggested triggers */
  triggers: { rmPct: 3, yieldPts: 2, conversionPct: 5, consumablePct: 5, energyPct: 5 },
  /** Selling and distribution cost per kg (ASSUMPTION: manual §16.3 requires a causal driver). */
  sdPerKg: 2.4,
  /** Markup used to price assumed SOPIC invoices over standard cost (ASSUMPTION). */
  markup: { '4156768': 1.28, '4156801': 1.24, '4156802': 1.3, '4156803': 1.22 } as Record<string, number>,
  /** Variance materiality for Annex D investigation (ASSUMPTION: % of standard cost of the order). */
  varianceMaterialityPct: 1.5,
};

export type { DataSource };
