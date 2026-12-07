import type { Product, ProductivityTable, RateCard, Routing, StandardCostResult } from '../domain/standardCost/types';
import { standardCost } from '../domain/standardCost/standardCost';
import type { CostRun } from '../domain/model';

export interface Masters {
  products: Product[];
  routings: Routing[];
  tables: Record<string, ProductivityTable>;
  cards: Record<string, RateCard>;
}

/**
 * Resolve ingoing lines that point to another product (e.g. U-bend takes the straight CF tube at
 * that product's standard cost). Cycles are cut and surface as a zero-rate line, which the engine
 * then reports; they cannot loop forever.
 */
export function resolveRouting(m: Masters, routingId: string, stack: string[] = []): Routing {
  const routing = m.routings.find((r) => r.id === routingId);
  if (!routing) throw new Error(`Routing ${routingId} not found`);
  const materials = routing.materials.map((l) => {
    if (!l.fromProductId) return l;
    if (stack.includes(l.fromProductId)) return { ...l, varPerKg: 0, fixedPerKg: 0 };
    const src = m.products.find((p) => p.id === l.fromProductId);
    if (!src) return l;
    const srcResult = computeStd(m, src.id, [...stack, routing.productId]).result;
    return { ...l, varPerKg: srcResult.variable, fixedPerKg: srcResult.fixed };
  });
  return { ...routing, materials };
}

export function computeStd(m: Masters, productId: string, stack: string[] = []): { routing: Routing; result: StandardCostResult } {
  const product = m.products.find((p) => p.id === productId);
  if (!product) throw new Error(`Product ${productId} not found`);
  const routing = resolveRouting(m, product.routingId, stack);
  return { routing, result: standardCost({ routing, tables: m.tables, cards: m.cards }) };
}

/** Frozen inputs for a run: only the tables and cards the routing actually uses (rule COST-02). */
export function snapshotFor(m: Masters, routing: Routing): CostRun['snapshot'] {
  const tables: Record<string, ProductivityTable> = {};
  const cards: Record<string, RateCard> = {};
  for (const op of routing.ops) {
    const t = m.tables[op.tableId];
    if (t) tables[t.id] = JSON.parse(JSON.stringify(t)) as ProductivityTable;
    const c = m.cards[op.costCentre];
    if (c) cards[c.costCentre] = { ...c };
  }
  return { routing: JSON.parse(JSON.stringify(routing)) as Routing, tables, cards };
}

export const effectiveRun = (runs: CostRun[], productId: string): CostRun | undefined =>
  runs.find((r) => r.productId === productId && r.status === 'Effective');

/** Masters changed after the run was frozen? (so the run is stale and can be recalculated) */
export function staleReasons(run: CostRun, m: Masters): string[] {
  const out: string[] = [];
  for (const [id, t] of Object.entries(run.snapshot.tables)) {
    const cur = m.tables[id];
    if (cur && cur.version !== t.version) out.push(`Productivity table ${id} v${t.version} -> v${cur.version}`);
  }
  for (const [cc, c] of Object.entries(run.snapshot.cards)) {
    const cur = m.cards[cc];
    if (cur && cur.version !== c.version) out.push(`Rate card ${cc} v${c.version} -> v${cur.version}`);
  }
  const rt = m.routings.find((r) => r.id === run.snapshot.routing.id);
  if (rt && rt.version !== run.snapshot.routing.version) out.push(`Routing ${rt.id} v${run.snapshot.routing.version} -> v${rt.version}`);
  return out;
}

export const round2 = (n: number): number => Math.round(n * 100) / 100;
