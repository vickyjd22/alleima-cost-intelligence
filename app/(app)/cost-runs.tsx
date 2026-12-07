import React, { useState } from 'react';
import { Platform, Text } from 'react-native';
import { Button } from '../../src/components/ui';
import { StatusChip } from '../../src/components/StatusChip';
import { Chips, Col, Grid, Note, Row, Screen, Section, Stat, T, TextBox, statusTone, useAct } from '../../src/components/v2/kit';
import { Fig } from '../../src/components/v2/working';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { staleReasons } from '../../src/store/helpers';
import { profitRows, woActual, isRouteComplete } from '../../src/store/selectors';
import { PARAMS } from '../../src/data/alleima/masters';
import { dateShort, n2, signed } from '../../src/lib/format';
import type { CostRun } from '../../src/domain/model';
import { palette, type } from '../../src/theme/tokens';

interface SheetLine { label: string; std: number; actual: number | null; comment: string; bold?: boolean }

export default function CostRuns() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const [pid, setPid] = useState<string>('all');
  const [sel, setSel] = useState<string>(s.runs.find((r) => r.status === 'Effective')?.id ?? s.runs[0]?.id ?? '');
  const [note, setNote] = useState('');
  const runs = s.runs.filter((r) => pid === 'all' || r.productId === pid);
  const run = s.runs.find((r) => r.id === sel);

  const cols: Col<CostRun>[] = [
    { key: 'id', header: 'Run', width: 150, render: (r) => <T bold>{r.id}</T> },
    { key: 'p', header: 'Product', width: 90, render: (r) => r.productId },
    { key: 'v', header: 'Version', width: 70, render: (r) => `v${r.version}` },
    { key: 'st', header: 'Status', width: 120, render: (r) => <StatusChip label={r.status} tone={statusTone(r.status)} /> },
    { key: 't', header: 'Std cost /kg', width: 100, align: 'right', render: (r) => <T bold>{n2(r.result.total)}</T> },
    { key: 'y', header: 'Yield %', width: 80, align: 'right', render: (r) => n2(r.result.totalYieldPct) },
    { key: 'sup', header: 'Supersedes', width: 150, render: (r) => r.supersedes ?? '-' },
    { key: 'e', header: 'Effective from', width: 120, render: (r) => (r.effectiveFrom ? dateShort(r.effectiveFrom) : '-') },
    { key: 'n', header: 'Note', width: 260, render: (r) => r.note },
  ];

  return (
    <Screen eyebrow="Step 2 · Standard Cost" title="Cost Runs & Cost Sheet" sub="A run freezes the routing, productivity tables and rate cards used. It moves Draft → In review → Approved → Effective. An approved run is immutable; recalculating creates a new version that supersedes it.">
      <Chips<string> value={pid} onChange={setPid} options={[{ id: 'all', label: 'All products' }, ...s.masters.products.map((p) => ({ id: p.id, label: p.id }))]} />
      <Section title="Runs" sub="Tap a row to open it.">
        <Grid cols={cols} rows={runs} onPress={(r) => setSel(r.id)} />
        <TextBox label="Note for a new run" value={note} onChange={setNote} placeholder="e.g. recalculation after approved rate change" />
        <Row>
          {(pid === 'all' ? s.masters.products : s.masters.products.filter((p) => p.id === pid)).map((p) => (
            <Button key={p.id} label={`New run ${p.id}`} size="sm" variant="secondary" icon="plus" onPress={() => { const r = s.raiseRun(actor, p.id, note || 'Recalculated from current masters'); if (act(r, 'Run created (Draft)') && r.id) setSel(r.id); }} />
          ))}
        </Row>
      </Section>
      {run ? <RunDetail run={run} /> : null}
    </Screen>
  );
}

function RunDetail({ run }: { run: CostRun }) {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const product = s.masters.products.find((p) => p.id === run.productId);
  const stale = run.status === 'Effective' ? staleReasons(run, s.masters) : [];
  const prev = run.supersedes ? s.runs.find((r) => r.id === run.supersedes) : undefined;
  const result = run.result;

  // Actuals of completed work orders on this product (per kg of good output).
  const done = s.workOrders.filter((w) => w.productId === run.productId && isRouteComplete(s, w));
  const acts = done.map((w) => woActual(s, w)).filter((a): a is NonNullable<typeof a> => !!a);
  const good = acts.reduce((a, x) => a + x.goodOutputKg, 0);
  const classOf = (seq: number): string => run.snapshot.routing.ops.find((o) => o.seq === seq)?.costClass ?? 'conversion';
  const actClass = (cls: string): number | null => (good > 0 ? acts.reduce((a, x) => a + x.ops.filter((o) => classOf(o.seq) === cls).reduce((b, o) => b + o.actualCost, 0), 0) / good : null);
  const stdClass = (cls: string): number => result.conversion.ops.filter((o) => o.op.costClass === cls).reduce((a, o) => a + o.total, 0);
  const prices = profitRows(s).filter((r) => r.productId === run.productId);
  const nsrKg = prices.length ? prices.reduce((a, r) => a + r.wf.nsr, 0) / prices.reduce((a, r) => a + r.invoice.netWeight, 0) : null;
  const sd = PARAMS.sdPerKg;
  const rmAct = good > 0 ? acts.reduce((a, x) => a + x.materialActual, 0) / good : null;
  const convStd = stdClass('conversion');
  const lines: SheetLine[] = [
    { label: 'Raw material (net of scrap credit)', std: result.material.total, actual: rmAct, comment: 'Ingoing product x yield less scrap return' },
    { label: 'Process material / chemicals', std: 0, actual: null, comment: 'Included in the hourly rates; not captured separately' },
    { label: 'Machine, labour, consumables, production OH', std: convStd, actual: actClass('conversion'), comment: 'Hourly rate / productivity, charged at standard rate' },
    { label: 'Quality / testing', std: stdClass('quality'), actual: actClass('quality'), comment: 'Inspection, hydro, ECT, final inspection' },
    { label: 'Primary packing', std: stdClass('packing'), actual: actClass('packing'), comment: 'Marking and packing operations' },
  ];
  const stdProd = lines.reduce((a, l) => a + l.std, 0);
  const actProd = lines.every((l) => l.actual !== null || l.std === 0) && good > 0 ? lines.reduce((a, l) => a + (l.actual ?? 0), 0) : null;
  lines.push({ label: 'Total production cost', std: stdProd, actual: actProd, comment: 'Ties to the calculator', bold: true });
  lines.push({ label: 'Selling & distribution', std: sd, actual: sd, comment: 'Assumed per-kg rate (manual §16.3 requires a causal driver)' });
  lines.push({ label: 'Total cost of sales', std: stdProd + sd, actual: actProd === null ? null : actProd + sd, comment: '', bold: true });
  lines.push({ label: 'Net sales realisation (avg of September invoices)', std: nsrKg ?? 0, actual: nsrKg, comment: nsrKg === null ? 'No matched invoice yet' : 'Invoice value per kg' });
  lines.push({ label: 'Margin', std: nsrKg === null ? 0 : nsrKg - stdProd - sd, actual: nsrKg === null || actProd === null ? null : nsrKg - actProd - sd, comment: '', bold: true });

  const cols: Col<SheetLine>[] = [
    { key: 'l', header: 'Cost element', width: 300, render: (l) => <T bold={l.bold}>{l.label}</T> },
    { key: 's', header: 'Standard /kg', width: 110, align: 'right', render: (l) => <T bold={l.bold}>{n2(l.std)}</T> },
    { key: 'a', header: 'Actual /kg', width: 110, align: 'right', render: (l) => (l.actual === null ? '-' : n2(l.actual)) },
    { key: 'v', header: 'Variance (std - actual)', width: 150, align: 'right', render: (l) => (l.actual === null ? '-' : <T color={l.std - l.actual >= 0 ? palette.success : palette.error}>{signed(l.std - l.actual)}</T>) },
    { key: 'c', header: 'Comment', width: 380, render: (l) => l.comment },
  ];

  const compare = prev ? result.conversion.ops.map((o) => ({ name: `${o.op.seq} ${o.op.name}`, before: prev.result.conversion.ops.find((x) => x.op.seq === o.op.seq)?.total ?? 0, after: o.total })) : [];
  const canEdit = (run.status === 'Draft' || run.status === 'Rejected') && run.createdBy === actor.uid;

  return (
    <>
      <Section title={`${run.id} · ${product?.description ?? ''}`} sub={`Status ${run.status}. Created ${dateShort(run.createdAt)}. Routing v${run.snapshot.routing.version}.`}
        right={<><StatusChip label={run.status} tone={statusTone(run.status)} />{Platform.OS === 'web' ? <Button label="Print cost sheet" size="sm" variant="secondary" icon="download" onPress={() => printSheet(run, lines)} /> : null}</>}>
        <Row>
          <Stat label="Standard cost per kg" value={<Fig w={result.workings[0]} bold>{n2(result.total)}</Fig>} sub={`variable ${n2(result.variable)} · fixed ${n2(result.fixed)}`} />
          <Stat label="Material" value={<Fig w={result.material.working}>{n2(result.material.total)}</Fig>} />
          <Stat label="Conversion" value={<Fig w={result.workings[2]}>{n2(result.conversion.total)}</Fig>} />
          <Stat label="Total yield" value={`${n2(result.totalYieldPct)}%`} />
        </Row>
        {stale.length ? (
          <Note tone="warn" title="Masters changed since this run was frozen">
            {stale.join('; ')}. The effective standard stays as approved. Create a new run to bring the standard up to date.
          </Note>
        ) : null}
        {result.warnings.filter((w) => w.level === 'error').map((w, i) => <Note key={i} tone="error" title={w.code}>{w.message}</Note>)}
        {canEdit ? (
          <Row>
            <Button label="Recalculate from current masters" icon="refresh" onPress={() => act(s.recalculateRun(actor, run.id), 'Recalculated with the corrected masters. Resubmit when ready.')} />
          </Row>
        ) : null}
        {run.status === 'Effective' || run.status === 'Superseded' ? <Note tone="ok" title="Immutable (rule COST-02)">This run is frozen. To change the standard, create a new run; the old one stays as the audit record.</Note> : null}
      </Section>

      <Section title="Product cost sheet (Annexure A)" sub="Standard against actual from completed work orders. Variance is standard minus actual, so a positive number is favourable.">
        <Grid cols={cols} rows={lines} />
        {good === 0 ? <Text style={{ ...type.caption1, color: palette.text3 }}>No completed work order on this product yet, so the actual column is empty.</Text> : <Text style={{ ...type.caption1, color: palette.text3 }}>Actuals: {done.map((w) => w.id).join(', ')} · {n2(good)} kg good output. Conversion is charged at the standard hourly rate on actual hours (manual §7.6).</Text>}
      </Section>

      {prev ? (
        <Section title={`Comparison with ${prev.id}`} sub={`Standard cost ${n2(prev.result.total)} → ${n2(result.total)} (${signed(result.total - prev.result.total)} per kg). Validation V006.`}>
          <Grid cols={[
            { key: 'n', header: 'Operation', width: 280, render: (r: { name: string; before: number; after: number }) => r.name },
            { key: 'b', header: 'Previous /kg', width: 110, align: 'right', render: (r) => n2(r.before) },
            { key: 'a', header: 'New /kg', width: 110, align: 'right', render: (r) => n2(r.after) },
            { key: 'd', header: 'Difference', width: 110, align: 'right', render: (r) => (Math.abs(r.after - r.before) < 0.005 ? '-' : <T color={r.after > r.before ? palette.error : palette.success}>{signed(r.after - r.before)}</T>) },
          ]} rows={compare} />
        </Section>
      ) : null}
    </>
  );
}

function printSheet(run: CostRun, lines: SheetLine[]): void {
  if (typeof window === 'undefined' || typeof window.open !== 'function') return;
  const w = window.open('', '_blank');
  if (!w) return;
  const row = (l: SheetLine): string =>
    `<tr${l.bold ? ' class="b"' : ''}><td>${l.label}</td><td class="r">${n2(l.std)}</td><td class="r">${l.actual === null ? '-' : n2(l.actual)}</td><td class="r">${l.actual === null ? '-' : signed(l.std - l.actual)}</td><td>${l.comment}</td></tr>`;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${run.id}</title><style>
body{font-family:Arial,sans-serif;color:#202936;margin:32px}h1{font-size:20px;margin:0}small{color:#078F88;font-weight:700;letter-spacing:.08em}
table{width:100%;border-collapse:collapse;margin-top:16px}td,th{padding:8px;border-bottom:1px solid #ddd;font-size:13px;text-align:left}.r{text-align:right}.b td{font-weight:700;background:#f4f7f7}
</style></head><body><small>ALLEIMA INDIA PRIVATE LIMITED</small><h1>Standard Product Cost Sheet (Annexure A)</h1>
<p>${run.id} · product ${run.productId} · ${run.status} · standard cost ${n2(run.result.total)} per kg · yield ${n2(run.result.totalYieldPct)}%</p>
<table><tr><th>Cost element</th><th class="r">Standard</th><th class="r">Actual</th><th class="r">Variance</th><th>Comment</th></tr>${lines.map(row).join('')}</table>
<script>window.onload=function(){setTimeout(function(){window.print()},200)}</script></body></html>`);
  w.document.close();
}
