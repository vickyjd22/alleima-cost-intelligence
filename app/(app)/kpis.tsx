import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusChip } from '../../src/components/StatusChip';
import { Grid, Note, Row, Screen, Section, T } from '../../src/components/v2/kit';
import { useScenario } from '../../src/store/scenario';
import { isRouteComplete, kpis, profitRows, woActual, type Kpi } from '../../src/store/selectors';
import { costCentreVariance } from '../../src/domain/standardCost/actualCost';
import { hourlyRates } from '../../src/domain/standardCost/rates';
import { PARAMS } from '../../src/data/alleima/masters';
import { n0, n2, signed } from '../../src/lib/format';
import { fontStack, palette, radius, type } from '../../src/theme/tokens';

const QUAD: Record<string, string> = { rm: 'Material', yield: 'Process', conv: 'Conversion', margin: 'Commercial' };

export default function Kpis() {
  const s = useScenario();
  const list = kpis(s);
  const rows = profitRows(s);
  const done = s.workOrders.filter((w) => isRouteComplete(s, w));
  const acts = done.map((w) => woActual(s, w)).filter((a): a is NonNullable<typeof a> => !!a);
  const sum = (f: (a: (typeof acts)[number]) => number): number => acts.reduce((a, x) => a + f(x), 0);

  const revenue = rows.reduce((a, r) => a + r.wf.nsr, 0);
  const kgSold = rows.reduce((a, r) => a + r.invoice.netWeight, 0);
  const stdCogs = rows.reduce((a, r) => a + (r.wf.nsr - r.wf.contribution - r.invoice.netWeight * PARAMS.sdPerKg), 0);
  const stdGp = revenue - stdCogs;
  const ccTotals = s.ccMonth.reduce((a, m) => {
    const card = s.masters.cards[m.costCentre];
    if (!card) return a;
    const v = costCentreVariance(hourlyRates(card).total, m.budgetedHrs, m.productiveHrs, (card.poolVariable + card.poolFixed + card.allocatedInFixed) / 12, m.actualCost);
    return { cost: a.cost + v.cost, util: a.util + v.utilization };
  }, { cost: 0, util: 0 });
  const price = sum((a) => a.variances.materialPrice);
  const production = sum((a) => a.variances.materialUsage + a.variances.efficiency);
  const scrap = sum((a) => a.variances.scrapRecovery);
  const stock = s.wipAdjustments.filter((w) => w.applied).reduce((a, w) => a + w.amount, 0);
  const other = -s.abnormalLosses.filter((l) => l.classified).reduce((a, l) => a + l.value, 0);
  const actualGp = stdGp + ccTotals.cost + ccTotals.util + price + production + scrap + stock + other;
  const bridge: { l: string; v: number; bold?: boolean; note?: string }[] = [
    { l: 'Revenue (reconciled invoices)', v: revenue, note: `${n0(kgSold)} kg` },
    { l: 'Standard COGS', v: -stdCogs, note: 'effective standard cost x kg sold, before S&D' },
    { l: 'Standard gross profit', v: stdGp, bold: true },
    { l: 'Cost variance (cost centres)', v: ccTotals.cost, note: 'budget - actual, month data assumed' },
    { l: 'Utilization variance', v: ccTotals.util, note: 'std rate x (credited - budgeted hours)' },
    { l: 'Price variances', v: price, note: 'material price on completed orders' },
    { l: 'Production variances', v: production, note: 'material usage + efficiency' },
    { l: 'Scrap', v: scrap, note: 'scrap recovery variance' },
    { l: 'Stock variances', v: stock, note: 'approved WIP adjustments' },
    { l: 'Other indirect cost, abnormal loss', v: other, note: 'classified abnormal losses' },
    { l: 'Actual gross profit', v: actualGp, bold: true },
  ];

  return (
    <Screen eyebrow="Governance & Reports" title="Management KPI Dashboard" sub="Controllable cost and operating drivers against the suggested triggers of manual §23, and the standard to actual gross profit bridge (§19.4, §20.4, §23.2). Triggers are recommended management triggers, not statutory limits.">
      <Row>
        {list.map((k) => <KpiCard key={k.key} k={k} />)}
      </Row>
      <Section title="Standard to actual gross profit bridge" sub="Variance signs: positive = favourable. Cost-centre variances use the assumed month data.">
        <Grid cols={[
          { key: 'l', header: 'Category', width: 280, render: (r: (typeof bridge)[number]) => <T bold={r.bold}>{r.l}</T> },
          { key: 'v', header: 'Amount', width: 140, align: 'right', render: (r) => <T bold={r.bold} color={r.bold ? undefined : r.v < 0 ? palette.error : undefined}>{r.bold || r.l.startsWith('Revenue') ? n0(r.v) : signed(Math.round(r.v))}</T> },
          { key: 'n', header: 'Basis', width: 360, render: (r) => r.note ?? '' },
        ]} rows={bridge} />
        <Text style={styles.cap}>Residual versus the financial ledger is shown in Sales & Ledger Reconciliation. Group variance categories are kept exactly as the manual lists them (§23.2).</Text>
      </Section>
      <Note tone="info" title="Not captured in this demo">Consumable usage and utility (energy per ton) KPIs need meter and consumable issue data that the reference set does not include in readable form.</Note>
    </Screen>
  );
}

function KpiCard({ k }: { k: Kpi }) {
  const tone = k.status === 'warn' ? 'warn' : k.status === 'na' ? 'neutral' : 'ok';
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Text style={styles.label}>{k.label}</Text>
        <StatusChip label={k.status === 'na' ? 'No data' : k.status === 'warn' ? 'Outside trigger' : 'Within trigger'} tone={tone} />
      </View>
      <Text style={styles.value}>{k.value === null ? '-' : n2(k.value)}<Text style={styles.unit}> {k.unit}</Text></Text>
      <Text style={styles.cap}>{k.basis}</Text>
      {k.standard !== null ? <Text style={styles.cap}>Standard / plan {n2(k.standard)}{k.deviation !== null ? ` · deviation ${signed(k.deviation)}${k.unit === '%' ? ' pts' : k.unit === 'days' ? ' days' : '%'}` : ''}</Text> : null}
      <Text style={styles.cap}>Trigger: {k.trigger}</Text>
      {k.note ? <Text style={[styles.cap, { color: palette.warning }]}>{k.note}</Text> : null}
      {QUAD[k.key] ? <Text style={styles.quad}>{QUAD[k.key]!.toUpperCase()}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexGrow: 1, flexBasis: 260, minWidth: 230, backgroundColor: palette.card, borderRadius: radius.card, borderWidth: 1, borderColor: palette.border, padding: 14, gap: 5 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  label: { ...type.footnote, fontWeight: '700', color: palette.text, fontFamily: fontStack } as never,
  value: { fontSize: 26, fontWeight: '800', color: palette.text, fontFamily: fontStack, letterSpacing: -0.5 },
  unit: { ...type.caption1, color: palette.text3, fontWeight: '600' } as never,
  cap: { ...type.caption1, color: palette.text2, fontFamily: fontStack } as never,
  quad: { ...type.caption2, color: palette.tintPressed, fontWeight: '800', letterSpacing: 0.8, fontFamily: fontStack } as never,
});
