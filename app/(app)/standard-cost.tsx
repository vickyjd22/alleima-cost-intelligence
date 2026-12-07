import React, { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { Button } from '../../src/components/ui';
import { Chips, Col, Grid, MiniNum, Note, Row, Screen, Section, SourceTag, Stat, T, TextBox, useAct } from '../../src/components/v2/kit';
import { Fig } from '../../src/components/v2/working';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { effectiveRun, resolveRouting } from '../../src/store/helpers';
import { standardCost } from '../../src/domain/standardCost/standardCost';
import { lookupProductivity } from '../../src/domain/standardCost/productivity';
import { hourlyRates, cardFromRates } from '../../src/domain/standardCost/rates';
import type { MaterialLine, OpResult, ProductivityTable, RateCard } from '../../src/domain/standardCost/types';
import { n2, n4, signed } from '../../src/lib/format';
import { palette, type } from '../../src/theme/tokens';

/** Slide 115 worked example: the engine must reproduce these figures. */
const SLIDE = { material: 33.29, conversion: 31.53, total: 64.81, yieldPct: 78, variable: 51.39, fixed: 13.42 };

export default function StandardCostScreen() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const [pid, setPid] = useState('4156768');
  const product = s.masters.products.find((p) => p.id === pid);
  const resolved = useMemo(() => (product ? resolveRouting(s.masters, product.routingId) : undefined), [s.masters, product]);

  const [kg, setKg] = useState<Record<number, number>>({});
  const [od, setOd] = useState<Record<number, number>>({});
  const [idt, setIdt] = useState<Record<number, number>>({});
  const [prod, setProd] = useState<Record<number, number>>({});
  const [rv, setRv] = useState<Record<string, number>>({});
  const [rf, setRf] = useState<Record<string, number>>({});
  const [mk, setMk] = useState<Record<string, number>>({});
  const [mr, setMr] = useState<Record<string, number>>({});
  const [note, setNote] = useState('');
  const resetAll = (): void => { setKg({}); setOd({}); setIdt({}); setProd({}); setRv({}); setRf({}); setMk({}); setMr({}); };

  const calc = useMemo(() => {
    if (!resolved) return null;
    const tables: Record<string, ProductivityTable> = { ...s.masters.tables };
    const cards: Record<string, RateCard> = { ...s.masters.cards };
    const ops = resolved.ops.map((o) => {
      const next = { ...o, kgPer100: kg[o.seq] ?? o.kgPer100, od: od[o.seq] ?? o.od, idt: idt[o.seq] ?? o.idt };
      if (prod[o.seq] !== undefined) {
        const id = `__what-if-${o.seq}`;
        tables[id] = { id, costCentre: o.costCentre, name: 'what-if', kind: 'flat', flat: prod[o.seq], ods: [], wts: [], values: [], version: 1, source: 'assumption' };
        next.tableId = id;
      }
      return next;
    });
    for (const cc of new Set(resolved.ops.map((o) => o.costCentre))) {
      const base = cards[cc];
      if (!base) continue;
      if (rv[cc] !== undefined || rf[cc] !== undefined) {
        const cur = hourlyRates(base);
        cards[cc] = cardFromRates({ costCentre: cc, name: base.name, flow: base.flow, source: base.source }, base.budgetHours, rv[cc] ?? cur.variable, rf[cc] ?? cur.fixed);
      }
    }
    const materials: MaterialLine[] = resolved.materials.map((m) => ({
      ...m, kgPer100: mk[m.id] ?? m.kgPer100, varPerKg: mr[m.id] ?? m.varPerKg,
    }));
    return standardCost({ routing: { ...resolved, ops, materials }, tables, cards });
  }, [resolved, s.masters, kg, od, idt, prod, rv, rf, mk, mr]);

  if (!product || !resolved || !calc) return <Screen title="Standard Cost Calculator"><Note>Select a product.</Note></Screen>;
  const eff = effectiveRun(s.runs, product.id);
  const dirty = [kg, od, idt, prod, rv, rf, mk, mr].some((o) => Object.keys(o).length > 0);
  const errors = calc.warnings.filter((w) => w.level === 'error');
  const isSlide = product.id === '4156768' && !dirty;
  const within = (a: number, b: number): boolean => Math.abs(a - b) <= 0.02;

  const matCols: Col<(typeof calc.material.lines)[number]>[] = [
    { key: 'k', header: 'Line', width: 110, render: (l) => (l.line.kind === 'ingoing' ? 'Ingoing' : 'Scrap return') },
    { key: 'i', header: 'Item', width: 170, render: (l) => l.line.itemCode },
    { key: 'kg', header: 'kg per 100 out', width: 120, align: 'right', render: (l) => <MiniNum value={mk[l.line.id] ?? l.line.kgPer100} onChange={(n) => setMk({ ...mk, [l.line.id]: n })} changed={mk[l.line.id] !== undefined} /> },
    { key: 'r', header: 'Cost per kg', width: 120, align: 'right', render: (l) => (l.line.fromProductId ? <T>{n2(l.line.varPerKg + l.line.fixedPerKg)}</T> : <MiniNum value={mr[l.line.id] ?? l.line.varPerKg} onChange={(n) => setMr({ ...mr, [l.line.id]: n })} changed={mr[l.line.id] !== undefined} />) },
    { key: 'v', header: 'Variable', width: 90, align: 'right', render: (l) => n2(l.varCost) },
    { key: 'f', header: 'Fixed', width: 90, align: 'right', render: (l) => n2(l.fixedCost) },
    { key: 't', header: 'Total /kg out', width: 120, align: 'right', render: (l) => <Fig w={l.working} bold>{n2(l.totalCost)}</Fig> },
  ];

  const opCols: Col<OpResult>[] = [
    { key: 'seq', header: '#', width: 40, render: (o) => <T bold>{o.op.seq}</T> },
    { key: 'cc', header: 'Cost centre', width: 105, render: (o) => o.op.costCentre },
    { key: 'n', header: 'Operation', width: 200, render: (o) => o.op.name },
    { key: 'od', header: 'OD', width: 78, align: 'right', render: (o) => <MiniNum width={64} value={od[o.op.seq] ?? o.op.od} onChange={(n) => setOd({ ...od, [o.op.seq]: n })} changed={od[o.op.seq] !== undefined} /> },
    { key: 'idt', header: 'ID / T', width: 78, align: 'right', render: (o) => <MiniNum width={64} value={idt[o.op.seq] ?? o.op.idt} onChange={(n) => setIdt({ ...idt, [o.op.seq]: n })} changed={idt[o.op.seq] !== undefined} /> },
    { key: 'kg', header: 'kg /100 out', width: 96, align: 'right', render: (o) => <MiniNum width={80} value={kg[o.op.seq] ?? o.op.kgPer100} onChange={(n) => setKg({ ...kg, [o.op.seq]: n })} changed={kg[o.op.seq] !== undefined} /> },
    { key: 'p', header: 'Prod kg/h', width: 100, align: 'right', render: (o) => o.op.charged ? <MiniNum width={86} value={prod[o.op.seq] ?? Math.round(o.productivity * 100) / 100} onChange={(n) => setProd({ ...prod, [o.op.seq]: n })} changed={prod[o.op.seq] !== undefined} /> : <T muted>-</T> },
    { key: 'rv', header: 'Var rate /h', width: 100, align: 'right', render: (o) => o.op.charged ? <MiniNum width={86} value={rv[o.op.costCentre] ?? Math.round(o.hourlyVariable * 100) / 100} onChange={(n) => setRv({ ...rv, [o.op.costCentre]: n })} changed={rv[o.op.costCentre] !== undefined} /> : <T muted>-</T> },
    { key: 'rf', header: 'Fix rate /h', width: 100, align: 'right', render: (o) => o.op.charged ? <MiniNum width={86} value={rf[o.op.costCentre] ?? Math.round(o.hourlyFixed * 100) / 100} onChange={(n) => setRf({ ...rf, [o.op.costCentre]: n })} changed={rf[o.op.costCentre] !== undefined} /> : <T muted>-</T> },
    { key: 'v', header: 'Variable /kg', width: 90, align: 'right', render: (o) => n2(o.variable) },
    { key: 'f', header: 'Fixed /kg', width: 90, align: 'right', render: (o) => n2(o.fixed) },
    { key: 't', header: 'Total /kg', width: 90, align: 'right', render: (o) => <Fig w={o.working} bold>{n2(o.total)}</Fig> },
    { key: 'm', header: 'Lookup', width: 90, render: (o) => (o.op.charged ? o.method : '') },
  ];

  return (
    <Screen
      eyebrow="Step 2 · Standard Cost"
      title="Standard Cost Calculator"
      sub="Material cost (ingoing product and yield, less scrap return) plus conversion cost of each operation (hourly rate ÷ productivity × kg of material at the operation). Change any orange-capable cell: the whole cost sheet recalculates. Tap a figure to see its working."
    >
      <Chips<string> value={pid} onChange={(v) => { setPid(v); resetAll(); }} options={s.masters.products.map((p) => ({ id: p.id, label: `${p.id} · ${p.alloy} · ${p.flow}` }))} />
      <Row>
        <Stat label="Standard cost per kg" value={<Fig w={calc.workings[0]} bold>{n2(calc.total)}</Fig>} sub={`variable ${n2(calc.variable)} · fixed ${n2(calc.fixed)}`} tone={errors.length ? 'error' : undefined} />
        <Stat label="Material per kg" value={<Fig w={calc.material.working}>{n2(calc.material.total)}</Fig>} sub={`gross ${n2(calc.material.gross)} less scrap credit`} />
        <Stat label="Conversion per kg" value={<Fig w={calc.workings[2]}>{n2(calc.conversion.total)}</Fig>} sub={`variable ${n2(calc.conversion.variable)} · fixed ${n2(calc.conversion.fixed)}`} />
        <Stat label="Total yield" value={`${n2(calc.totalYieldPct)}%`} sub="100 / ingoing kg per 100 kg out" />
        <Stat label="Effective run" value={eff ? n2(eff.result.total) : 'none'} sub={eff ? `${signed(calc.total - eff.result.total)} vs this calculation` : 'No approved standard yet'} />
      </Row>

      {isSlide ? (
        <Note tone={within(calc.material.total, SLIDE.material) && within(calc.conversion.total, SLIDE.conversion) && within(calc.total, SLIDE.total) ? 'ok' : 'error'} title="Check against slide 115">
          {`Material ${n2(calc.material.total)} (slide ${SLIDE.material}) · conversion ${n2(calc.conversion.total)} (slide ${SLIDE.conversion}) · total ${n2(calc.total)} (slide ${SLIDE.total}) · variable ${n2(calc.variable)} (${SLIDE.variable}) · fixed ${n2(calc.fixed)} (${SLIDE.fixed}) · yield ${n2(calc.totalYieldPct)}% (${SLIDE.yieldPct}%). Differences below 0.02 are the slide's own rounding.`}
        </Note>
      ) : null}
      {product.source === 'assumption' ? <Note tone="warn" title="Sample data">This product's rates, hours and routing are assumptions. The calculation method is the real one.</Note> : <SourceLine />}
      {errors.map((w, i) => <Note key={i} tone="error" title={w.code}>{w.message}</Note>)}
      {calc.warnings.filter((w) => w.level === 'warn').map((w, i) => <Note key={`w${i}`} tone="warn" title={w.code}>{w.message}</Note>)}

      <Section title="Material cost" sub="Slide 115: product in, total yield, scrap return and standard cost on scrap." right={<SourceTag source={product.source} />}>
        <Grid cols={matCols} rows={calc.material.lines} />
      </Section>

      <Section title="Conversion cost" sub="Production routing with yield per operation, productivity (kg/h) and budgeted hourly rates per cost centre."
        right={dirty ? <Button label="Reset what-if" size="sm" variant="secondary" icon="rotateCcw" onPress={resetAll} /> : undefined}>
        <Grid cols={opCols} rows={calc.conversion.ops} />
        <Row>
          <Stat label="Sum conversion: variable" value={n2(calc.conversion.variable)} />
          <Stat label="Sum conversion: fixed" value={n2(calc.conversion.fixed)} />
          <Stat label="Sum conversion: total" value={n2(calc.conversion.total)} />
          <Stat label="Std material + conversion" value={n4(calc.total)} />
        </Row>
      </Section>

      <Section title="Make it official" sub="What-if values above are not saved. Official changes go through Rate Cards, Productivity Tables or Routing, then a standard cost run is created from the approved masters.">
        <TextBox label="Run note" value={note} onChange={setNote} placeholder="e.g. annual standard FY 2026-27 after rate refresh" />
        <Row>
          <Button label="Create standard cost run from current masters" icon="calculator" onPress={() => {
            const r = s.raiseRun(actor, product.id, note);
            act(r, 'Run created (Draft). Open Cost Runs to submit it.');
          }} />
        </Row>
        <Text style={{ ...type.caption1, color: palette.text3 }}>Maker: Costing Analyst. Reviewer: Costing Manager. Approver: Finance Controller. An approved run is immutable (COST-02).</Text>
      </Section>
      <Text style={{ ...type.caption2, color: palette.text3 }}>Lookup column: exact = table cell, interpolated = between grid points, clamped = outside the table (edge value used), flat = single kg/h value.</Text>
    </Screen>
  );
}

function SourceLine() {
  return <Note tone="ok" title="Real data">Routing, yields, hourly rates and productivities of this product are the values of slide 115 "Calculating the standard cost - summary".</Note>;
}

void lookupProductivity;
void palette;
