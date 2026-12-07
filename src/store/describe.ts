/**
 * Plain-language summary of what an approval request changes and what it does to cost.
 * Pure: computed from the store state, so the same text appears on every screen.
 */
import type { ScenarioData } from './types';
import type { ApprovalRecord } from '../domain/workflow';
import type { MaterialLine, ProductivityTable, RateCard, RoutingOp } from '../domain/standardCost/types';
import { hourlyRates } from '../domain/standardCost/rates';
import { computeStd, effectiveRun, type Masters } from './helpers';
import { n0, n2 } from '../lib/format';

export interface Impact { label: string; before: number; after: number; unit: string }
export interface Described { lines: string[]; impacts: Impact[]; headline: string }

const productsUsing = (m: Masters, pred: (op: RoutingOp) => boolean): string[] =>
  Array.from(new Set(m.routings.filter((r) => r.ops.some(pred)).map((r) => r.productId)));

/** Products whose cost moves, including products that take another product's cost as ingoing. */
function costImpacts(m: Masters, m2: Masters, pids: string[]): Impact[] {
  const all = new Set(pids);
  for (const r of m.routings) if (r.materials.some((l) => l.fromProductId && all.has(l.fromProductId))) all.add(r.productId);
  return [...all].map((pid) => ({
    label: `Standard cost ${pid}`, unit: 'per kg',
    before: computeStd(m, pid).result.total, after: computeStd(m2, pid).result.total,
  }));
}

export function describeRecord(s: ScenarioData, rec: ApprovalRecord): Described {
  const p = rec.payload;
  const m = s.masters;
  const lines: string[] = [];
  let impacts: Impact[] = [];
  let headline = rec.summary;

  switch (rec.kind) {
    case 'rateChange': {
      const cc = String(p.costCentre);
      const cur = m.cards[cc];
      const next = p.next as Pick<RateCard, 'poolVariable' | 'poolFixed' | 'budgetHours' | 'allocatedInFixed'>;
      if (cur) {
        const a = hourlyRates(cur);
        const b = hourlyRates({ ...cur, ...next });
        headline = `${cur.name}: hourly rate ${n2(a.total)} → ${n2(b.total)}`;
        lines.push(`Cost centre ${cc} ${cur.name}`);
        lines.push(`Variable pool ${n0(cur.poolVariable)} → ${n0(next.poolVariable)}; fixed pool ${n0(cur.poolFixed)} → ${n0(next.poolFixed)}; budget hours ${n0(cur.budgetHours)} → ${n0(next.budgetHours)}`);
        lines.push(`Variable rate per hour ${n2(a.variable)} → ${n2(b.variable)}; fixed ${n2(a.fixed)} → ${n2(b.fixed)}`);
        if (Number(p.baseVersion) !== cur.version) lines.push(`Warning: prepared on v${String(p.baseVersion)}, the card is now v${cur.version}`);
        const m2: Masters = { ...m, cards: { ...m.cards, [cc]: { ...cur, ...next } } };
        impacts = costImpacts(m, m2, productsUsing(m, (o) => o.costCentre === cc));
      }
      break;
    }
    case 'productivityChange': {
      const t = m.tables[String(p.tableId)];
      const ch = p.change as { flat?: number; cells?: { r: number; c: number; v: number }[] };
      if (t) {
        lines.push(`${t.name} (${t.id})`);
        if (ch.flat !== undefined) { lines.push(`Productivity ${n2(t.flat ?? 0)} → ${n2(ch.flat)} kg/h`); headline = `${t.name}: ${n2(t.flat ?? 0)} → ${n2(ch.flat)} kg/h`; }
        (ch.cells ?? []).forEach((c) => lines.push(`OD ${t.ods[c.c]} × wall ${t.wts[c.r]}: ${t.values[c.r]?.[c.c]} → ${c.v} kg/h`));
        const values = t.values.map((row) => [...row]);
        for (const c of ch.cells ?? []) if (values[c.r]) values[c.r]![c.c] = c.v;
        const t2: ProductivityTable = { ...t, values, flat: ch.flat ?? t.flat };
        const m2: Masters = { ...m, tables: { ...m.tables, [t.id]: t2 } };
        impacts = costImpacts(m, m2, productsUsing(m, (o) => o.tableId === t.id));
        if (!ch.cells?.length && ch.flat === undefined) headline = `${t.name}: change requested`;
      }
      break;
    }
    case 'bomRouting': {
      const rt = m.routings.find((r) => r.id === String(p.routingId));
      const next = p.next as { materials: MaterialLine[]; ops: RoutingOp[] };
      if (rt) {
        next.ops.forEach((o, i) => { const c = rt.ops[i]; if (c && c.kgPer100 !== o.kgPer100) lines.push(`Operation ${o.seq} ${o.name}: kg per 100 out ${c.kgPer100} → ${o.kgPer100}`); });
        next.materials.forEach((l, i) => { const c = rt.materials[i]; if (c && (c.kgPer100 !== l.kgPer100 || c.varPerKg !== l.varPerKg)) lines.push(`${l.itemCode}: kg ${c.kgPer100} → ${l.kgPer100}, cost ${n2(c.varPerKg)} → ${n2(l.varPerKg)}`); });
        const m2: Masters = { ...m, routings: m.routings.map((r) => (r.id === rt.id ? { ...r, ops: next.ops, materials: next.materials } : r)) };
        impacts = costImpacts(m, m2, [rt.productId]);
        headline = lines[0] ?? headline;
      }
      break;
    }
    case 'stdCostRun': {
      const run = s.runs.find((r) => r.id === String(p.runId));
      if (run) {
        const eff = effectiveRun(s.runs, run.productId);
        lines.push(`Run ${run.id}: ${n2(run.result.total)} per kg, yield ${n2(run.result.totalYieldPct)}%`);
        lines.push(`Material ${n2(run.result.material.total)} + conversion ${n2(run.result.conversion.total)}`);
        if (eff && eff.id !== run.id) impacts = [{ label: `Standard cost ${run.productId}`, before: eff.result.total, after: run.result.total, unit: 'per kg' }];
        const errs = run.result.warnings.filter((w) => w.level === 'error').length;
        if (errs) lines.push(`Warning: ${errs} critical validation error(s). It cannot be submitted.`);
        headline = `${run.productId}: standard cost ${n2(run.result.total)} per kg${eff && eff.id !== run.id ? ` (was ${n2(eff.result.total)})` : ''}`;
      }
      break;
    }
    case 'variance': {
      const inv = s.investigations.find((i) => i.id === String(p.investigationId));
      if (inv) {
        lines.push(`${inv.category} on ${inv.woId}: standard ${n0(inv.baseline)}, actual ${n0(inv.actual)}, variance ${n0(inv.amount)}`);
        lines.push(`Owner: ${inv.owner || 'not assigned'} · due ${inv.due || 'not set'}`);
        lines.push(`Root cause: ${inv.rootCause || 'not entered'} · action: ${inv.corrective || 'not entered'}`);
        headline = `${inv.category} variance ${n0(inv.amount)} on ${inv.woId}`;
      }
      break;
    }
    case 'manualAllocation':
      lines.push(`Pool ${String(p.poolId)}, cost centre ${String(p.costCentre)}: set to ${n2(Number(p.amount))}`);
      lines.push('An override that is not offset makes the pool unbalanced and blocks posting.');
      headline = `Override ${String(p.poolId)} / ${String(p.costCentre)} to ${n2(Number(p.amount))}`;
      break;
    case 'wipAdjustment':
      lines.push(`Work order ${String(p.woId)}: adjust WIP carrying value by ${n0(Number(p.amount))}`);
      headline = `WIP ${n0(Number(p.amount))} on ${String(p.woId)}`;
      break;
    case 'abnormalLoss':
      lines.push(`Work order ${String(p.woId)}: ${n0(Number(p.kg))} kg treated as abnormal loss, kept out of normal product cost`);
      break;
    case 'monthClose':
      lines.push(`Sign off the cost close of period ${String(p.period)} and lock it`);
      break;
    case 'periodUnlock':
      lines.push(`Unlock period ${String(p.period)}: ${String(p.reason ?? '')}`);
      break;
    default:
      lines.push(rec.summary);
  }
  return { lines, impacts, headline };
}

export const deltaOf = (i: Impact): number => i.after - i.before;
