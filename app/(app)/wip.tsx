import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../src/components/ui';
import { StatusChip } from '../../src/components/StatusChip';
import { Chips, Col, Grid, NumInput, Note, Row, Screen, Section, Stat, T, TextBox, useAct } from '../../src/components/v2/kit';
import { Fig } from '../../src/components/v2/working';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { chainGaps, wipRows, type WipRow } from '../../src/store/selectors';
import { n0, dateShort } from '../../src/lib/format';
import { palette, type } from '../../src/theme/tokens';

const BUCKETS = ['0-30', '31-60', '61-90', '>90'] as const;

export default function Wip() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const rows = wipRows(s);
  const [sel, setSel] = useState(rows[0]?.wo.id ?? '');
  const [amt, setAmt] = useState(0);
  const [reason, setReason] = useState('');
  const total = rows.reduce((a, r) => a + r.carrying, 0);
  const byBucket = BUCKETS.map((b) => ({ b, v: rows.filter((r) => r.bucket === b).reduce((a, r) => a + r.carrying, 0), n: rows.filter((r) => r.bucket === b).length }));
  const gaps = chainGaps(s);

  const cols: Col<WipRow>[] = [
    { key: 'wo', header: 'Work order', width: 120, render: (r) => <T bold>{r.wo.id}</T> },
    { key: 'p', header: 'Product', width: 80, render: (r) => r.wo.productId },
    { key: 'op', header: 'Last operation', width: 190, render: (r) => `${r.seqDone} ${r.opName}` },
    { key: 'kg', header: 'kg at stage', width: 90, align: 'right', render: (r) => n0(r.stage.kg) },
    { key: 'eq', header: 'Output-eq kg', width: 100, align: 'right', render: (r) => n0(r.stage.outputEquivalentKg) },
    { key: 'm', header: 'Material', width: 100, align: 'right', render: (r) => n0(r.stage.materialValue) },
    { key: 'c', header: 'Conversion', width: 100, align: 'right', render: (r) => n0(r.stage.conversionValue) },
    { key: 'v', header: 'WIP at standard', width: 120, align: 'right', render: (r) => <Fig w={r.stage.working} bold>{n0(r.stage.value)}</Fig> },
    { key: 'a', header: 'Adjust', width: 80, align: 'right', render: (r) => (r.adjustment ? n0(r.adjustment) : '-') },
    { key: 'ca', header: 'Carrying', width: 100, align: 'right', render: (r) => <T bold>{n0(r.carrying)}</T> },
    { key: 'ac', header: 'Cost incurred', width: 110, align: 'right', render: (r) => n0(r.actualAccumulated) },
    { key: 'ls', header: 'Last move', width: 110, render: (r) => dateShort(r.lastAt) },
    { key: 'ag', header: 'Age', width: 100, render: (r) => <StatusChip label={`${r.days} d · ${r.bucket}`} tone={r.days > 90 ? 'error' : r.days > 60 ? 'warn' : r.days > 30 ? 'info' : 'ok'} /> },
  ];

  return (
    <Screen eyebrow="Step 4 · Actual Cost & Variance" title="WIP Valuation & Ageing" sub="WIP = direct RM + conversion cost to date at standard stage cost (manual §13.1), aged from the last confirmed production movement (§13.3). Cost incurred is the actual material issued plus hours charged; the difference to WIP is process loss already absorbed.">
      <Row>
        <Stat label="WIP carrying value" value={n0(total)} sub={`${rows.length} open work order(s)`} />
        {byBucket.map((b) => <Stat key={b.b} label={`Age ${b.b} days`} value={n0(b.v)} sub={`${b.n} lot(s)`} tone={b.b === '>90' && b.n ? 'error' : b.b === '61-90' && b.n ? 'warn' : undefined} />)}
      </Row>
      <Section title="WIP by work order" sub="Tap a figure for the working. Escalate lots over the approved ageing norm.">
        <Grid cols={cols} rows={rows} onPress={(r) => setSel(r.wo.id)} empty="No open work order has production entries." />
      </Section>
      <Section title="Kg tie-out (manual §13.2)" sub="Each stage's input must equal the previous stage's good output; RM issued = WIP/FG + scrap + reject + process loss.">
        {gaps.length === 0 ? <Note tone="ok" title="Reconciled">No gaps between stages on any traveller.</Note> : gaps.map((g) => <Note key={`${g.woId}${g.seq}`} tone="error" title={`${g.woId} operation ${g.seq}`}>{`Gap of ${g.gapKg} kg to the next stage's input.`}</Note>)}
      </Section>
      <Section title="WIP write-off / adjustment" sub="Operations raises, Costing reviews, Finance approves (manual §22.2). The adjustment changes the carrying value only after approval.">
        <Chips<string> label="Work order" value={sel} onChange={setSel} options={rows.map((r) => ({ id: r.wo.id, label: r.wo.id }))} />
        <Row>
          <NumInput label="Adjustment amount (negative = write-off)" value={amt} onChange={setAmt} />
        </Row>
        <TextBox label="Reason" value={reason} onChange={setReason} placeholder="e.g. stuck lot after pickling, damaged tubes" multiline />
        <Row>
          <Button label="Raise WIP adjustment" icon="arrowRight" onPress={() => { if (act(s.raiseWipAdjustment(actor, sel, amt, reason), 'Adjustment raised (Draft)')) { setAmt(0); setReason(''); } }} />
        </Row>
        <Text style={{ ...type.caption1, color: palette.text3 }}>Maker: Production Manager.</Text>
      </Section>
      <Note tone="info" title="Source note">The client WIP Report (Sep 2026) is encrypted. WIP lots are built from the work orders in this demo so the valuation and ageing logic can be tested end to end.</Note>
      <View />
    </Screen>
  );
}
void palette;
