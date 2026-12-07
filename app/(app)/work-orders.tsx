import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '../../src/components/ui';
import { StatusChip } from '../../src/components/StatusChip';
import { Chips, Col, Grid, NumInput, Note, Row, Screen, Section, Stat, T, TextBox, statusTone, useAct } from '../../src/components/v2/kit';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { effectiveRun } from '../../src/store/helpers';
import { entriesOf, heatBalanceOf } from '../../src/store/selectors';
import { WO_MACHINE } from '../../src/domain/machines';
import { CUSTOMERS } from '../../src/data/alleima/masters';
import { n0, n2 } from '../../src/lib/format';
import type { WorkOrderRec } from '../../src/domain/model';
import { palette, type } from '../../src/theme/tokens';

export default function WorkOrders() {
  const router = useRouter();
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const [sel, setSel] = useState(s.workOrders[0]?.id ?? '');
  const [pid, setPid] = useState(s.masters.products[0]?.id ?? '');
  const [qty, setQty] = useState(500);
  const [cust, setCust] = useState('C-A');
  const [heat, setHeat] = useState('');
  const [comment, setComment] = useState('');
  const [issueKg, setIssueKg] = useState(0);

  const product = s.masters.products.find((p) => p.id === pid);
  const routing = product ? s.masters.routings.find((r) => r.id === product.routingId) : undefined;
  const itemCode = routing?.materials.find((m) => m.kind === 'ingoing')?.itemCode;
  const heats = s.heats.filter((h) => h.itemCode === itemCode);
  const chosenHeat = heat && heats.some((h) => h.id === heat) ? heat : heats[0]?.id ?? '';
  const eff = product ? effectiveRun(s.runs, product.id) : undefined;
  const wo = s.workOrders.find((w) => w.id === sel);
  const run = wo ? s.runs.find((r) => r.id === wo.stdRunId) : undefined;
  const entries = wo ? entriesOf(s, wo.id) : [];
  const ing = run?.result.material.lines.find((l) => l.line.kind === 'ingoing')?.line;
  const needKg = wo && ing ? Math.ceil(wo.plannedQty * (ing.kgPer100 / 100)) : 0;

  const cols: Col<WorkOrderRec>[] = [
    { key: 'id', header: 'Work order', width: 130, render: (w) => <T bold>{w.id}</T> },
    { key: 'p', header: 'Product', width: 90, render: (w) => w.productId },
    { key: 'q', header: 'Order kg', width: 90, align: 'right', render: (w) => n0(w.plannedQty) },
    { key: 'c', header: 'Customer', width: 200, render: (w) => CUSTOMERS.find((c) => c.id === w.customer)?.name ?? w.customer },
    { key: 'st', header: 'Status', width: 120, render: (w) => <StatusChip label={w.status} tone={statusTone(w.status)} /> },
    { key: 'm', header: 'Material', width: 90, render: (w) => (w.materialReady ? 'Ready' : '-') },
    { key: 'ql', header: 'Quality', width: 90, render: (w) => (w.qualityClear ? 'Cleared' : '-') },
    { key: 'r', header: 'RM issued kg', width: 110, align: 'right', render: (w) => n0(w.rmIssuedKg) },
    { key: 'run', header: 'Std cost run', width: 150, render: (w) => w.stdRunId },
  ];

  const next = wo ? WO_MACHINE.filter((e) => e.from === wo.status) : [];

  return (
    <Screen eyebrow="Step 3 · Production" title="Work Orders" sub="A work order takes its standard cost from the effective run of the product. Release needs material readiness (WO-01) and completion needs quality clearance (WO-03). Entries cannot be posted in a locked period (PER-01).">
      <Section title="Create a work order" sub="Production Manager, Supervisor or Sales can create. The product must have an effective standard cost.">
        <Chips<string> label="Product" value={pid} onChange={(v) => { setPid(v); setHeat(''); }} options={s.masters.products.map((p) => ({ id: p.id, label: `${p.id} · ${p.alloy}` }))} />
        <Row>
          <NumInput label="Order quantity (good output)" value={qty} onChange={setQty} unit="kg" />
        </Row>
        <Chips<string> label="Customer" value={cust} onChange={setCust} options={CUSTOMERS.map((c) => ({ id: c.id, label: c.name }))} />
        <Chips<string> label={`Raw material heat (item ${itemCode ?? '-'})`} value={chosenHeat} onChange={setHeat} options={heats.map((h) => ({ id: h.id, label: `${h.id} · ${n0(heatBalanceOf(s, h.id))} kg · ${n2(h.landedRate)}/kg` }))} />
        {!eff ? <Note tone="error" title="No effective standard cost">Approve a run for this product first.</Note> : <Text style={{ ...type.caption1, color: palette.text3 }}>Will use {eff.id}: {n2(eff.result.total)} per kg.</Text>}
        <Row>
          <Button label="Create work order" icon="plus" onPress={() => { const r = s.createWorkOrder(actor, { productId: pid, qty, customer: cust, heatId: chosenHeat }); if (act(r, 'Work order created (Draft)') && r.id) setSel(r.id); }} />
        </Row>
      </Section>

      <Section title="Work orders" sub="Tap a row for the traveller card and actions.">
        <Grid cols={cols} rows={s.workOrders} onPress={(w) => setSel(w.id)} />
      </Section>

      {wo && run ? (
        <Section title={`${wo.id} · traveller card`} sub={`${wo.productId} · ${n0(wo.plannedQty)} kg · heat ${wo.heatId} · ${wo.stdRunId}`} right={<StatusChip label={wo.status} tone={statusTone(wo.status)} />}>
          <Row>
            <Stat label="Raw material needed" value={`${n0(needKg)} kg`} sub={`${ing?.kgPer100 ?? 100} kg per 100 kg output`} />
            <Stat label="Issued so far" value={`${n0(wo.rmIssuedKg)} kg`} sub={`Heat balance ${n0(heatBalanceOf(s, wo.heatId))} kg`} />
            <Stat label="Material ready (WO-01)" value={wo.materialReady ? 'Yes' : 'No'} tone={wo.materialReady ? 'ok' : 'warn'} />
            <Stat label="Quality clear (WO-03)" value={wo.qualityClear ? 'Yes' : 'No'} tone={wo.qualityClear ? 'ok' : 'warn'} />
          </Row>

          <Text style={{ ...type.caption1, fontWeight: '700', color: palette.text3 }}>NEXT STEPS</Text>
          <TextBox label="Comment (needed for hold / return to draft)" value={comment} onChange={setComment} />
          <Row>
            {next.map((e) => (
              <Button key={e.to} label={`Move to ${e.to}${e.requiresComment ? ' (comment)' : ''}`} size="sm" variant="secondary" onPress={() => act(s.moveWorkOrder(actor, wo.id, e.to, comment), `Work order ${e.to}`)} />
            ))}
            {!next.length ? <Text style={{ ...type.caption1, color: palette.text3 }}>No further status change.</Text> : null}
          </Row>
          <Row>
            <Button label="Reserve material (Stores)" size="sm" icon="boxes" onPress={() => act(s.reserveMaterial(actor, wo.id), 'Material reserved: work order is material-ready')} />
            <Button label="Quality clearance (Quality)" size="sm" icon="badgeCheck" onPress={() => act(s.clearQuality(actor, wo.id), 'Quality cleared')} />
          </Row>
          <Row>
            <NumInput label="Issue raw material from stores" value={issueKg || needKg} onChange={setIssueKg} unit="kg" />
            <View style={{ justifyContent: 'flex-end' }}>
              <Button label="Issue (Stores)" size="sm" icon="arrowRight" onPress={() => act(s.issueMaterial(actor, wo.id, issueKg || needKg), 'Issued to the work order')} />
            </View>
          </Row>

          <Text style={{ ...type.caption1, fontWeight: '700', color: palette.text3, marginTop: 6 }}>OPERATIONS</Text>
          <Grid cols={[
            { key: 'q', header: '#', width: 40, render: (o: (typeof run.snapshot.routing.ops)[number]) => <T bold>{o.seq}</T> },
            { key: 'n', header: 'Operation', width: 260, render: (o) => o.name },
            { key: 'c', header: 'Cost centre', width: 110, render: (o) => o.costCentre },
            { key: 'in', header: 'Input kg', width: 90, align: 'right', render: (o) => { const e = entries.find((x) => x.seq === o.seq); return e ? n0(e.inputKg) : '-'; } },
            { key: 'g', header: 'Good kg', width: 90, align: 'right', render: (o) => { const e = entries.find((x) => x.seq === o.seq); return e ? n0(e.goodKg) : '-'; } },
            { key: 'h', header: 'Hours', width: 80, align: 'right', render: (o) => { const e = entries.find((x) => x.seq === o.seq); return e ? n2(e.hours) : '-'; } },
            { key: 's', header: 'State', width: 100, render: (o) => (entries.some((x) => x.seq === o.seq) ? <StatusChip label="Done" tone="ok" /> : <StatusChip label="Pending" tone="neutral" />) },
          ]} rows={run.snapshot.routing.ops} />
          <Row>
            <Button label="Enter production" icon="scan" onPress={() => router.push('/(app)/production-entry' as never)} />
            <Button label="See variance" variant="secondary" onPress={() => router.push('/(app)/variance-analysis' as never)} />
          </Row>
        </Section>
      ) : null}
    </Screen>
  );
}
