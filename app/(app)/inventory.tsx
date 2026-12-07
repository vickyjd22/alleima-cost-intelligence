import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '../../src/components/ui';
import { Chips, Col, Grid, NumInput, Note, Row, Screen, Section, Stat, T, useAct } from '../../src/components/v2/kit';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { heatBalanceOf, rmTie } from '../../src/store/selectors';
import { effectiveRun } from '../../src/store/helpers';
import { n0, n2, signed, dateTime } from '../../src/lib/format';
import type { Heat } from '../../src/domain/model';
import type { Movement } from '../../src/domain/types';
import { palette, type } from '../../src/theme/tokens';

export default function Inventory() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const [heat, setHeat] = useState(s.heats[0]?.id ?? '');
  const [kg, setKg] = useState(1000);
  const [wo, setWo] = useState(s.workOrders.find((w) => w.status === 'Released')?.id ?? '');
  const tie = rmTie(s);
  const stdRate = (h: Heat): number => {
    const p = s.masters.routings.find((r) => r.materials.some((m) => m.itemCode === h.itemCode));
    const run = p ? effectiveRun(s.runs, p.productId) : undefined;
    const ing = run?.result.material.lines.find((l) => l.line.kind === 'ingoing')?.line;
    return ing ? ing.varPerKg + ing.fixedPerKg : 0;
  };

  const cols: Col<Heat>[] = [
    { key: 'id', header: 'Heat / bar lot', width: 110, render: (h) => <T bold>{h.id}</T> },
    { key: 'i', header: 'Item', width: 180, render: (h) => h.itemCode },
    { key: 'd', header: 'Description', width: 250, render: (h) => h.description },
    { key: 'r', header: 'Received kg', width: 100, align: 'right', render: (h) => n0(h.receivedKg) },
    { key: 'b', header: 'Balance kg', width: 100, align: 'right', render: (h) => <T bold color={heatBalanceOf(s, h.id) < 0 ? palette.error : undefined}>{n0(heatBalanceOf(s, h.id))}</T> },
    { key: 'lr', header: 'Landed rate /kg', width: 110, align: 'right', render: (h) => n2(h.landedRate) },
    { key: 'sr', header: 'Std rate /kg', width: 100, align: 'right', render: (h) => n2(stdRate(h)) },
    { key: 'pv', header: 'Price var /kg', width: 100, align: 'right', render: (h) => (h.landedRate > 0 ? <T color={stdRate(h) - h.landedRate >= 0 ? palette.success : palette.error}>{signed(stdRate(h) - h.landedRate)}</T> : '-') },
  ];
  const mcols: Col<Movement>[] = [
    { key: 'id', header: 'Movement', width: 270, render: (m) => m.id },
    { key: 't', header: 'Type', width: 80, render: (m) => m.type },
    { key: 'q', header: 'kg', width: 90, align: 'right', render: (m) => n0(m.qty) },
    { key: 'r', header: 'Heat', width: 90, render: (m) => m.ref },
    { key: 'a', header: 'When', width: 150, render: (m) => dateTime(m.createdAt) },
    { key: 's', header: 'Status', width: 80, render: (m) => m.status },
  ];

  return (
    <Screen eyebrow="Step 3 · Production" title="RM Heat / Bar Stock" sub="Heat-wise balances with receipt and issue (manual §6.2). The landed rate of each heat drives the material price variance. Negative balances are blocked (rule INV-02).">
      <Row>
        <Stat label="Heats" value={String(s.heats.length)} />
        <Stat label="Issued to work orders" value={`${n0(tie.issuedWo)} kg`} sub={`Ledger shows ${n0(tie.issuedLedger)} kg`} tone={tie.ok ? 'ok' : 'error'} />
        <Stat label="Control" value={tie.ok ? 'Reconciled' : 'Difference'} sub="Opening + receipts - issues = closing" tone={tie.ok ? 'ok' : 'error'} />
      </Row>
      <Section title="Heat balances"><Grid cols={cols} rows={s.heats} /></Section>
      <Section title="Receive or issue" sub="Stores Executive only. Try to issue more than the balance to see INV-02.">
        <Chips<string> label="Heat" value={heat} onChange={setHeat} options={s.heats.map((h) => ({ id: h.id, label: `${h.id} · ${n0(heatBalanceOf(s, h.id))} kg` }))} />
        <Row>
          <NumInput label="Quantity" value={kg} onChange={setKg} unit="kg" />
        </Row>
        <Chips<string> label="Work order for an issue" value={wo} onChange={setWo} options={s.workOrders.filter((w) => w.status === 'Released' || w.status === 'InProgress').map((w) => ({ id: w.id, label: `${w.id} (${w.heatId})` }))} />
        <Row>
          <Button label="Receive into stores" icon="download" onPress={() => act(s.receiveMaterial(actor, heat, kg), `${kg} kg received`)} />
          <Button label="Issue to work order" icon="arrowRight" variant="secondary" onPress={() => act(s.issueMaterial(actor, wo, kg), `${kg} kg issued`)} />
        </Row>
        <Text style={{ ...type.caption1, color: palette.text3 }}>The issue goes from the heat assigned to the work order. Idempotency keys stop duplicate postings (INV-01).</Text>
      </Section>
      <Section title="Ledger"><Grid cols={mcols} rows={[...s.movements].reverse().slice(0, 30)} /></Section>
      <Note tone="info" title="Source note">The client RM BAR Stock statement (30 Sep 2026) is encrypted, so heats and landed rates are labelled assumptions. Heat/bar reconciliation is a mandatory month-end control (manual §25 priority 8).</Note>
    </Screen>
  );
}
