import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '../../src/components/ui';
import { StatusChip } from '../../src/components/StatusChip';
import { Chips, Col, Grid, Note, Row, Screen, Section, Stat, T, TextBox, useAct } from '../../src/components/v2/kit';
import { Fig } from '../../src/components/v2/working';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { isRouteComplete, runOf, varianceRows, woActual, type VarianceRow } from '../../src/store/selectors';
import { costCentreVariance } from '../../src/domain/standardCost/actualCost';
import { hourlyRates } from '../../src/domain/standardCost/rates';
import { PARAMS } from '../../src/data/alleima/masters';
import { n0, n2, signed } from '../../src/lib/format';
import type { Investigation } from '../../src/domain/model';
import { palette, type } from '../../src/theme/tokens';

const col = (v: number): string => (v >= 0 ? palette.success : palette.error);

export default function VarianceAnalysis() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const done = s.workOrders.filter((w) => isRouteComplete(s, w));
  const [sel, setSel] = useState(done[0]?.id ?? '');
  const wo = s.workOrders.find((w) => w.id === sel);
  const a = wo ? woActual(s, wo) : null;
  const run = wo ? runOf(s, wo) : undefined;
  const rows = varianceRows(s).filter((r) => r.woId === sel);
  const invs = s.investigations.filter((i) => i.woId === sel);
  const [edit, setEdit] = useState<Record<string, Partial<Pick<Investigation, 'rootCause' | 'corrective' | 'owner' | 'due'>>>>({});

  const vcols: Col<VarianceRow>[] = [
    { key: 'c', header: 'Variance', width: 150, render: (r) => <T bold>{r.category}</T> },
    { key: 'b', header: 'Standard', width: 110, align: 'right', render: (r) => n0(r.baseline) },
    { key: 'a', header: 'Actual', width: 110, align: 'right', render: (r) => n0(r.actual) },
    { key: 'v', header: 'Variance', width: 110, align: 'right', render: (r) => <T bold color={col(r.amount)}>{signed(r.amount)}</T> },
    { key: 'f', header: 'F / U', width: 60, render: (r) => (r.amount >= 0 ? 'F' : 'U') },
    { key: 'm', header: 'Material', width: 90, render: (r) => <StatusChip label={r.material ? `≥ ${PARAMS.varianceMaterialityPct}%` : 'Below'} tone={r.material ? 'warn' : 'neutral'} /> },
    { key: 'i', header: 'Investigation', width: 160, render: (r) => r.investigationId ?? (r.material ? <Button label="Raise" size="sm" variant="secondary" onPress={() => act(s.raiseInvestigation(actor, r.woId, r.category, r.baseline, r.actual, r.amount), 'Investigation raised (Draft)')} /> : '-') },
  ];

  // Cost-centre variances (§15.4) for the month, from the assumed CC month data.
  const ccRows = s.ccMonth.slice(0, 10).map((m) => {
    const card = s.masters.cards[m.costCentre];
    const rate = card ? hourlyRates(card).total : 0;
    const budgeted = card ? (card.poolVariable + card.poolFixed + card.allocatedInFixed) / 12 : 0;
    const v = costCentreVariance(rate, m.budgetedHrs, m.productiveHrs, budgeted, m.actualCost);
    return { m, name: card?.name ?? m.costCentre, v, rate };
  });

  return (
    <Screen eyebrow="Step 4 · Actual Cost & Variance" title="Actual vs Standard Variance" sub="Material price and usage (§6.3), scrap recovery (§14.2) and efficiency by operation. Favourable is positive. The four components add up exactly to standard cost of actual output minus actual cost. Material variances go to an Annexure D investigation.">
      <Chips<string> label="Completed work order" value={sel} onChange={setSel} options={done.map((w) => ({ id: w.id, label: `${w.id} · ${w.productId}` }))} />
      {!wo || !a || !run ? <Note tone="warn" title="No completed work order">Complete all operations of a work order to see its variance.</Note> : (
        <>
          <Row>
            <Stat label="Good output" value={`${n0(a.goodOutputKg)} kg`} sub={`of ${n0(wo.plannedQty)} ordered · RM issued ${n0(a.rmIssuedKg)} kg`} />
            <Stat label="Actual cost per kg" value={n2(a.actualPerKg)} sub={`standard ${n2(a.stdPerKg)}`} tone={a.actualPerKg > a.stdPerKg ? 'warn' : 'ok'} />
            <Stat label="Yield" value={`${n2(a.actualYieldPct)}%`} sub={`standard ${n2(a.stdYieldPct)}%`} tone={a.actualYieldPct < a.stdYieldPct - 2 ? 'warn' : 'ok'} />
            <Stat label="Total variance" value={<T bold color={col(a.variances.total)}>{signed(a.variances.total)}</T>} sub={`${a.variances.total >= 0 ? 'Favourable' : 'Unfavourable'}: ${n0(a.stdTotalForActualOutput)} std - ${n0(a.actualTotal)} actual`} />
          </Row>
          <Section title="Variance by cause" sub="Tap a standard-minus-actual figure for its working.">
            <Grid cols={vcols} rows={rows} />
            <Row>
              <Stat label="Material price" value={<Fig w={a.workings[0]}>{signed(a.variances.materialPrice)}</Fig>} />
              <Stat label="Material usage" value={<Fig w={a.workings[1]}>{signed(a.variances.materialUsage)}</Fig>} />
              <Stat label="Scrap recovery" value={<Fig w={a.workings[2]}>{signed(a.variances.scrapRecovery)}</Fig>} />
              <Stat label="Efficiency" value={signed(a.variances.efficiency)} />
              <Stat label="Yield (analysis)" value={<Fig w={a.workings[3]}>{signed(a.variances.yield)}</Fig>} sub="Overlaps usage; not added" />
            </Row>
            <Note tone={Math.abs(a.stdTotalForActualOutput - a.actualTotal - a.variances.total) < 0.05 ? 'ok' : 'error'} title="Identity check">
              {`Standard cost of actual output ${n2(a.stdTotalForActualOutput)} - actual cost ${n2(a.actualTotal)} = ${n2(a.stdTotalForActualOutput - a.actualTotal)}; sum of components = ${n2(a.variances.total)}.`}
            </Note>
          </Section>

          <Section title="Efficiency by operation" sub="(standard hours - actual hours) x standard hourly rate">
            <Grid cols={[
              { key: 's', header: '#', width: 40, render: (o: (typeof a.ops)[number]) => <T bold>{o.seq}</T> },
              { key: 'n', header: 'Operation', width: 220, render: (o) => o.name },
              { key: 'sh', header: 'Std h', width: 80, align: 'right', render: (o) => n2(o.stdHours) },
              { key: 'ah', header: 'Actual h', width: 80, align: 'right', render: (o) => n2(o.actualHours) },
              { key: 'r', header: 'Rate /h', width: 90, align: 'right', render: (o) => n2(o.stdRatePerHr) },
              { key: 'sc', header: 'Std cost', width: 100, align: 'right', render: (o) => n0(o.stdCost) },
              { key: 'ac', header: 'Actual cost', width: 100, align: 'right', render: (o) => n0(o.actualCost) },
              { key: 'e', header: 'Efficiency var', width: 110, align: 'right', render: (o) => <Fig w={o.working} color={col(o.efficiencyVariance)}>{signed(o.efficiencyVariance)}</Fig> },
            ]} rows={a.ops} />
          </Section>
        </>
      )}

      {invs.map((i) => {
        const e = edit[i.id] ?? {};
        return (
          <Section key={i.id} title={`Investigation ${i.id} · ${i.category}`} sub="Annexure D record: owner, root cause, corrective action, due date, closure status">
            <Row>
              <TextBox label="Owner" value={e.owner ?? i.owner} onChange={(v) => setEdit({ ...edit, [i.id]: { ...e, owner: v } })} placeholder="Name or role" width={180} />
              <TextBox label="Due date" value={e.due ?? i.due} onChange={(v) => setEdit({ ...edit, [i.id]: { ...e, due: v } })} placeholder="yyyy-mm-dd" width={160} />
            </Row>
            <TextBox label="Root cause" value={e.rootCause ?? i.rootCause} onChange={(v) => setEdit({ ...edit, [i.id]: { ...e, rootCause: v } })} multiline />
            <TextBox label="Corrective action" value={e.corrective ?? i.corrective} onChange={(v) => setEdit({ ...edit, [i.id]: { ...e, corrective: v } })} multiline />
            <Row><Button label="Save record (Production / Quality owner)" size="sm" variant="secondary" onPress={() => act(s.updateInvestigation(actor, i.id, e), 'Investigation saved')} /></Row>
          </Section>
        );
      })}

      <Section title="Cost-centre variance (manual §15.4)" sub="Cost variance = budgeted cost - actual cost. Utilization variance = standard rate x (credited hours - budgeted hours). Month data are assumptions.">
        <Grid cols={[
          { key: 'cc', header: 'Cost centre', width: 110, render: (r: (typeof ccRows)[number]) => <T bold>{r.m.costCentre}</T> },
          { key: 'n', header: 'Process', width: 200, render: (r) => r.name },
          { key: 'bh', header: 'Budget h', width: 80, align: 'right', render: (r) => n0(r.m.budgetedHrs) },
          { key: 'ch', header: 'Credited h', width: 90, align: 'right', render: (r) => n0(r.m.productiveHrs) },
          { key: 'cv', header: 'Cost variance', width: 110, align: 'right', render: (r) => <T color={col(r.v.cost)}>{signed(r.v.cost)}</T> },
          { key: 'uv', header: 'Utilization var', width: 110, align: 'right', render: (r) => <T color={col(r.v.utilization)}>{signed(r.v.utilization)}</T> },
          { key: 'tv', header: 'Total', width: 110, align: 'right', render: (r) => <Fig w={r.v.working} bold>{signed(r.v.total)}</Fig> },
        ]} rows={ccRows} />
        <Text style={{ ...type.caption1, color: palette.text3 }}>Price variances are allocated to product accounts by material consumed; efficiency variances to the product accounts of the underlying production (§15.4).</Text>
      </Section>
    </Screen>
  );
}
