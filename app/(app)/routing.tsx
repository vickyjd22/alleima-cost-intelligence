import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../src/components/ui';
import { Chips, Col, Grid, MiniNum, Note, Row, Screen, Section, SourceTag, Stat, T, TextBox, useAct } from '../../src/components/v2/kit';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { computeStd, resolveRouting } from '../../src/store/helpers';
import { standardCost } from '../../src/domain/standardCost/standardCost';
import { n2, signed } from '../../src/lib/format';
import type { MaterialLine, RoutingOp } from '../../src/domain/standardCost/types';
import { palette, type } from '../../src/theme/tokens';

export default function Routing() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const [pid, setPid] = useState(s.masters.products[0]?.id ?? '');
  const product = s.masters.products.find((p) => p.id === pid);
  const routing = product ? s.masters.routings.find((r) => r.id === product.routingId) : undefined;
  const resolved = useMemo(() => (routing ? resolveRouting(s.masters, routing.id) : undefined), [s.masters, routing]);
  const current = useMemo(() => (product ? computeStd(s.masters, product.id).result : undefined), [s.masters, product]);

  const [opKg, setOpKg] = useState<Record<number, number>>({});
  const [matKg, setMatKg] = useState<Record<string, number>>({});
  const [matRate, setMatRate] = useState<Record<string, number>>({});
  const [reason, setReason] = useState('');
  const reset = (): void => { setOpKg({}); setMatKg({}); setMatRate({}); setReason(''); };

  if (!product || !routing || !resolved || !current) return <Screen title="Routing & BOM"><Note>No product.</Note></Screen>;

  const draftOps: RoutingOp[] = routing.ops.map((o) => ({ ...o, kgPer100: opKg[o.seq] ?? o.kgPer100 }));
  const draftMats: MaterialLine[] = routing.materials.map((m) => ({
    ...m, kgPer100: matKg[m.id] ?? m.kgPer100, varPerKg: m.fromProductId ? m.varPerKg : (matRate[m.id] ?? m.varPerKg),
  }));
  const changed = draftOps.some((o, i) => o.kgPer100 !== routing.ops[i]?.kgPer100) || draftMats.some((m, i) => m.kgPer100 !== routing.materials[i]?.kgPer100 || m.varPerKg !== routing.materials[i]?.varPerKg);
  const preview = (() => {
    const draft = { ...resolved, ops: draftOps, materials: resolved.materials.map((m, i) => ({ ...m, kgPer100: draftMats[i]!.kgPer100, varPerKg: m.fromProductId ? m.varPerKg : draftMats[i]!.varPerKg })) };
    return standardCost({ routing: draft, tables: s.masters.tables, cards: s.masters.cards });
  })();

  const opCols: Col<RoutingOp>[] = [
    { key: 'seq', header: 'Seq', width: 50, render: (o) => <T bold>{o.seq}</T> },
    { key: 'cc', header: 'Cost centre', width: 130, render: (o) => o.costCentre },
    { key: 'n', header: 'Operation', width: 260, render: (o) => o.name },
    { key: 'od', header: 'OD', width: 60, align: 'right', render: (o) => String(o.od) },
    { key: 'idt', header: 'ID / T', width: 60, align: 'right', render: (o) => String(o.idt) },
    { key: 'kg', header: 'kg per 100 out', width: 130, align: 'right', render: (o) => <MiniNum value={opKg[o.seq] ?? o.kgPer100} onChange={(n) => setOpKg({ ...opKg, [o.seq]: n })} changed={opKg[o.seq] !== undefined && opKg[o.seq] !== o.kgPer100} /> },
    { key: 'y', header: 'Step yield %', width: 100, align: 'right', render: (o) => { const nxt = draftOps.find((x) => x.seq === o.seq + 1); return n2(((nxt?.kgPer100 ?? 100) / (opKg[o.seq] ?? o.kgPer100)) * 100); } },
    { key: 'ch', header: 'Charged', width: 80, render: (o) => (o.charged ? 'Yes' : 'Weighing') },
    { key: 'cl', header: 'Class', width: 100, render: (o) => o.costClass },
    { key: 'tb', header: 'Productivity table', width: 150, render: (o) => o.tableId },
  ];
  const matCols: Col<MaterialLine>[] = [
    { key: 'k', header: 'Type', width: 100, render: (m) => (m.kind === 'ingoing' ? 'Ingoing' : 'Scrap return') },
    { key: 'i', header: 'Item', width: 170, render: (m) => m.itemCode },
    { key: 'd', header: 'Description', width: 300, render: (m) => m.description + (m.fromProductId ? ` (cost of ${m.fromProductId})` : '') },
    { key: 'kg', header: 'kg per 100 out', width: 130, align: 'right', render: (m) => <MiniNum value={matKg[m.id] ?? m.kgPer100} onChange={(n) => setMatKg({ ...matKg, [m.id]: n })} changed={matKg[m.id] !== undefined && matKg[m.id] !== m.kgPer100} /> },
    { key: 'v', header: 'Cost / kg', width: 120, align: 'right', render: (m) => m.fromProductId ? <T>{n2((resolved.materials.find((x) => x.id === m.id)?.varPerKg ?? 0) + (resolved.materials.find((x) => x.id === m.id)?.fixedPerKg ?? 0))}</T> : <MiniNum value={matRate[m.id] ?? m.varPerKg} onChange={(n) => setMatRate({ ...matRate, [m.id]: n })} changed={matRate[m.id] !== undefined && matRate[m.id] !== m.varPerKg} /> },
  ];

  return (
    <Screen eyebrow="Step 1 · Masters" title="Routing & BOM" sub="Operations in order with the incoming size and the kg of material per 100 kg of finished output at each step. Yield steps down along the route. Changes are raised for approval (Engineering, Operations, Costing).">
      <Chips<string> value={pid} onChange={(v) => { setPid(v); reset(); }} options={s.masters.products.map((p) => ({ id: p.id, label: `${p.id} · ${p.alloy}` }))} />
      <Row>
        <Stat label="Routing" value={`${routing.id} v${routing.version}`} sub={<SourceLabel src={routing.source} />} />
        <Stat label="Total yield" value={`${n2(current.totalYieldPct)}%`} sub="100 / ingoing kg per 100 kg output" />
        <Stat label="Standard cost per kg" value={n2(current.total)} sub="current masters" />
        <Stat label="With your draft" value={n2(preview.total)} sub={`${signed(preview.total - current.total)} per kg`} tone={changed ? 'warn' : undefined} />
      </Row>
      <Section title="Material (BOM)" sub="Ingoing product and scrap return credit. Edit kg or cost to see the effect, then raise a change request.">
        <Grid cols={matCols} rows={routing.materials} />
      </Section>
      <Section title="Operations" sub="kg per 100 kg output must step down (yield cannot exceed 100%). Charged operations take their rate and productivity from the rate card and productivity table.">
        <Grid cols={opCols} rows={routing.ops} />
        {preview.warnings.filter((w) => w.level !== 'info').map((w, i) => <Note key={i} tone={w.level === 'error' ? 'error' : 'warn'} title={w.code}>{w.message}</Note>)}
        <View style={{ gap: 10 }}>
          <TextBox label="Reason for change (required)" value={reason} onChange={setReason} placeholder="e.g. new extrusion practice reduces loss" multiline />
          <Row>
            <Button label="Raise BOM / routing change" icon="arrowRight" disabled={!changed} onPress={() => {
              const r = s.raiseRoutingChange(actor, routing.id, { materials: draftMats, ops: draftOps }, reason);
              if (act(r, 'Change request created (Draft). Submit it from below.')) reset();
            }} />
            <Button label="Discard draft" variant="secondary" onPress={reset} />
          </Row>
          <Text style={{ ...type.caption1, color: palette.text3 }}>Only Engineering can raise this (manual §22.2). Switch role at the top to try it.</Text>
        </View>
      </Section>
    </Screen>
  );
}

function SourceLabel({ src }: { src: string }) {
  return <SourceTag source={src} />;
}
