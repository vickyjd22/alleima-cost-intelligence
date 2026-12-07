import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '../../src/components/ui';
import { Col, Grid, NumInput, Note, Row, Screen, Section, SourceTag, Stat, T, TextBox, useAct } from '../../src/components/v2/kit';
import { Fig } from '../../src/components/v2/working';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { computeStd } from '../../src/store/helpers';
import { standardCost } from '../../src/domain/standardCost/standardCost';
import { hourlyRates } from '../../src/domain/standardCost/rates';
import { working } from '../../src/domain/standardCost/working';
import { machineHourRate } from '../../src/lib/costing';
import { n0, n2, signed } from '../../src/lib/format';
import type { RateCard } from '../../src/domain/standardCost/types';
import { palette, type } from '../../src/theme/tokens';

export default function RateCards() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const cards = Object.values(s.masters.cards).sort((a, b) => a.costCentre.localeCompare(b.costCentre));
  const [cc, setCc] = useState('820410309');
  const card = s.masters.cards[cc] ?? cards[0];
  const [edit, setEdit] = useState<Partial<Pick<RateCard, 'budgetHours' | 'poolVariable' | 'poolFixed' | 'allocatedInFixed'>>>({});
  const [reason, setReason] = useState('');
  if (!card) return <Screen title="Rate Cards"><Note>No rate cards.</Note></Screen>;

  const draft: RateCard = { ...card, ...edit };
  const now = hourlyRates(card);
  const next = hourlyRates(draft);
  const dirty = Object.keys(edit).length > 0;
  const users = Array.from(new Set(s.masters.routings.filter((r) => r.ops.some((o) => o.costCentre === card.costCentre)).map((r) => r.productId)));
  const impact = users.map((pid) => {
    const before = computeStd(s.masters, pid).result.total;
    const m2 = { ...s.masters, cards: { ...s.masters.cards, [card.costCentre]: draft } };
    const after = standardCost({ routing: computeStd(m2, pid).routing, tables: m2.tables, cards: m2.cards }).total;
    return { pid, before, after };
  });
  const mhr = card.budgetHours > 0 ? machineHourRate({ annualAllocableCost: card.poolVariable + card.poolFixed + card.allocatedInFixed, practicalHours: card.budgetHours }) : '0';
  const reset = (): void => { setEdit({}); setReason(''); };

  const cols: Col<RateCard>[] = [
    { key: 'cc', header: 'Cost centre', width: 130, render: (c) => <T bold>{c.costCentre}</T> },
    { key: 'n', header: 'Process', width: 250, render: (c) => c.name },
    { key: 'f', header: 'Flow', width: 90, render: (c) => c.flow },
    { key: 'h', header: 'Budget hrs/yr', width: 100, align: 'right', render: (c) => n0(c.budgetHours) },
    { key: 'v', header: 'Variable /h', width: 100, align: 'right', render: (c) => n2(hourlyRates(c).variable) },
    { key: 'x', header: 'Fixed /h', width: 100, align: 'right', render: (c) => n2(hourlyRates(c).fixed) },
    { key: 't', header: 'Total /h', width: 100, align: 'right', render: (c) => <T bold>{n2(hourlyRates(c).total)}</T> },
    { key: 'ver', header: 'Version', width: 70, render: (c) => `v${c.version}` },
    { key: 's', header: 'Data', width: 100, render: (c) => <SourceTag source={c.source} /> },
  ];

  return (
    <Screen eyebrow="Step 1 · Masters" title="Rate Cards" sub="Budgeted hourly rate of each direct cost centre = budgeted cost pool ÷ budgeted charging hours, split variable and fixed (manual §7.6, §9.1). A change is approved by Finance before it moves standard cost.">
      <Section title="Rate card register" sub="Annexure C shape. Tap a row to see the derivation and propose a change.">
        <Grid cols={cols} rows={cards} onPress={(c) => { setCc(c.costCentre); reset(); }} />
      </Section>

      <Section title={`${card.costCentre} · ${card.name}`} sub={`Version ${card.version} · ${card.flow}`}>
        <Row>
          <Stat label="Variable rate / h" value={<Fig bold w={working('rate-var', 'Variable hourly rate', 'variable pool / budget hours', `${n0(draft.poolVariable)} / ${n0(draft.budgetHours)} = ${n2(next.variable)}`, next.variable, 'per hour', [{ name: 'Variable pool', value: draft.poolVariable }, { name: 'Budget hours', value: draft.budgetHours }], 'Manual §7.6')}>{n2(next.variable)}</Fig>} sub={dirty ? `now ${n2(now.variable)}` : 'current'} />
          <Stat label="Fixed rate / h" value={<Fig bold w={working('rate-fix', 'Fixed hourly rate', '(fixed pool + allocated service cost) / budget hours', `(${n0(draft.poolFixed)} + ${n0(draft.allocatedInFixed)}) / ${n0(draft.budgetHours)} = ${n2(next.fixed)}`, next.fixed, 'per hour', [{ name: 'Fixed pool', value: draft.poolFixed }, { name: 'Allocated from service centres', value: draft.allocatedInFixed }, { name: 'Budget hours', value: draft.budgetHours }], 'Manual §7.6')}>{n2(next.fixed)}</Fig>} sub={dirty ? `now ${n2(now.fixed)}` : 'current'} />
          <Stat label="Machine-hour rate (§9.1)" value={<Fig bold w={working('mhr', 'Machine-hour rate', 'annual allocable machine cost / practical hours', `${n0(draft.poolVariable + draft.poolFixed + draft.allocatedInFixed)} / ${n0(draft.budgetHours)} = ${mhr}`, Number(mhr), 'per hour', [{ name: 'Practical hours', value: draft.budgetHours }], 'Manual §9.1')}>{n2(Number(mhr))}</Fig>} sub="total of both parts" />
        </Row>
        <Row>
          <NumInput label="Budget hours per year" value={draft.budgetHours} onChange={(n) => setEdit({ ...edit, budgetHours: n })} unit="h" />
          <NumInput label="Variable pool per year" value={draft.poolVariable} onChange={(n) => setEdit({ ...edit, poolVariable: n })} />
          <NumInput label="Fixed pool per year" value={draft.poolFixed} onChange={(n) => setEdit({ ...edit, poolFixed: n })} />
          <NumInput label="Allocated from service centres" value={draft.allocatedInFixed} onChange={(n) => setEdit({ ...edit, allocatedInFixed: n })} />
        </Row>
        {card.source === 'assumption' ? <Note tone="warn" title="Sample data">Pools and hours of this cost centre are assumptions (client CC Report and Conversion Cost Allocation files are encrypted). Slide 115 cost centres carry the slide's own rates.</Note> : null}

        {dirty ? (
          <Section title="Effect on standard cost (before approval)">
            <Grid cols={[
              { key: 'p', header: 'Product', width: 120, render: (r: { pid: string; before: number; after: number }) => <T bold>{r.pid}</T> },
              { key: 'b', header: 'Now', width: 100, align: 'right', render: (r) => n2(r.before) },
              { key: 'a', header: 'With change', width: 110, align: 'right', render: (r) => n2(r.after) },
              { key: 'd', header: 'Difference', width: 110, align: 'right', render: (r) => <T color={r.after > r.before ? palette.error : palette.success}>{signed(r.after - r.before)}</T> },
            ]} rows={impact} />
          </Section>
        ) : null}
        <TextBox label="Reason (shown to the reviewer)" value={reason} onChange={setReason} placeholder="e.g. power tariff revision, budget refresh FY 2026-27" multiline />
        <Row>
          <Button label="Raise rate change" icon="arrowRight" disabled={!dirty} onPress={() => {
            const r = s.raiseRateChange(actor, card.costCentre, { budgetHours: draft.budgetHours, poolVariable: draft.poolVariable, poolFixed: draft.poolFixed, allocatedInFixed: draft.allocatedInFixed }, `Rate change ${card.costCentre} ${card.name}`, reason || 'Budget revision');
            if (act(r, 'Change request created (Draft). Submit it from below.')) reset();
          }} />
          <Button label="Discard draft" variant="secondary" onPress={reset} />
        </Row>
        <Text style={{ ...type.caption1, color: palette.text3 }}>Maker: Costing Analyst. Reviewer: Costing Manager. Approver: Finance Controller. Approved rates apply to new standard cost runs only; effective runs stay frozen (COST-02).</Text>
      </Section>
    </Screen>
  );
}
