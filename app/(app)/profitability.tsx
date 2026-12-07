import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chips, Col, Grid, NumInput, Note, Row, Screen, Section, Stat, T } from '../../src/components/v2/kit';
import { Fig } from '../../src/components/v2/working';
import { useScenario } from '../../src/store/scenario';
import { profitRows, type ProfitRow } from '../../src/store/selectors';
import { effectiveRun } from '../../src/store/helpers';
import { PARAMS } from '../../src/data/alleima/masters';
import { n0, n2, signed } from '../../src/lib/format';
import { fontStack, palette, radius, type } from '../../src/theme/tokens';

type View2 = 'order' | 'customer' | 'product' | 'pc';

export default function Profitability() {
  const s = useScenario();
  const rows = profitRows(s);
  const [view, setView] = useState<View2>('order');
  const [idx, setIdx] = useState(0);
  const sel = rows[Math.min(idx, rows.length - 1)];

  const agg = (key: (r: ProfitRow) => string): { k: string; nsr: number; cost: number; contribution: number; kg: number }[] => {
    const m = new Map<string, { k: string; nsr: number; cost: number; contribution: number; kg: number }>();
    for (const r of rows) {
      const k = key(r);
      const cur = m.get(k) ?? { k, nsr: 0, cost: 0, contribution: 0, kg: 0 };
      cur.nsr += r.wf.nsr; cur.contribution += r.wf.contribution; cur.cost += r.wf.nsr - r.wf.contribution; cur.kg += r.invoice.netWeight;
      m.set(k, cur);
    }
    return [...m.values()];
  };
  const aggRows = view === 'customer' ? agg((r) => r.invoice.customerName) : view === 'product' ? agg((r) => r.productId) : view === 'pc' ? agg((r) => `PC ${r.invoice.profitCentre}`) : [];
  const total = rows.reduce((a, r) => a + r.wf.nsr, 0);
  const contrib = rows.reduce((a, r) => a + r.wf.contribution, 0);
  const max = sel ? Math.max(...sel.wf.steps.map((x) => Math.abs(x.running)), sel.wf.nsr, 1) : 1;

  // Sensitivity (§19.3): metal price, yield, conversion rate on one product
  const [prodId, setProdId] = useState(s.masters.products[0]?.id ?? '');
  const [rm, setRm] = useState(0);
  const [yl, setYl] = useState(0);
  const [cv, setCv] = useState(0);
  const sens = useMemo(() => {
    const run = effectiveRun(s.runs, prodId);
    if (!run) return null;
    const k = run.result.material.lines.find((l) => l.line.kind === 'ingoing')?.line.kgPer100 ?? 100;
    const yNow = 100 / k * 100;
    const yNew = Math.min(100, Math.max(1, yNow + yl));
    const mat = run.result.material.total * (1 + rm / 100) * (yNow / yNew);
    const conv = run.result.conversion.total * (1 + cv / 100);
    const cost = mat + conv + PARAMS.sdPerKg;
    const inv = rows.filter((r) => r.productId === prodId);
    const price = inv.length ? inv.reduce((a, r) => a + r.wf.nsr, 0) / inv.reduce((a, r) => a + r.invoice.netWeight, 0) : 0;
    const base = run.result.total + PARAMS.sdPerKg;
    return { price, base, cost, marginBase: price - base, marginNew: price - cost, pctBase: price ? ((price - base) / price) * 100 : 0, pctNew: price ? ((price - cost) / price) * 100 : 0 };
  }, [s.runs, prodId, rm, yl, cv, rows]);

  const ocols: Col<ProfitRow>[] = [
    { key: 'i', header: 'Invoice', width: 120, render: (r) => <T bold>{r.invoice.invoiceNo}</T> },
    { key: 'c', header: 'Customer', width: 220, render: (r) => r.invoice.customerName },
    { key: 'p', header: 'Product', width: 90, render: (r) => r.productId },
    { key: 'pc', header: 'PC', width: 50, render: (r) => r.invoice.profitCentre },
    { key: 'kg', header: 'kg', width: 80, align: 'right', render: (r) => n0(r.invoice.netWeight) },
    { key: 'n', header: 'NSR', width: 110, align: 'right', render: (r) => n0(r.wf.nsr) },
    { key: 'm', header: 'Contribution', width: 110, align: 'right', render: (r) => <Fig w={r.wf.working} bold color={r.wf.contribution >= 0 ? palette.success : palette.error}>{n0(r.wf.contribution)}</Fig> },
    { key: 'mp', header: 'Margin %', width: 90, align: 'right', render: (r) => n2(r.wf.marginPct) },
  ];

  return (
    <Screen eyebrow="Step 5 · Profit & Close" title="Profitability" sub="Net sales realization less raw material, conversion, quality/testing, packing and selling & distribution gives the order contribution (manual §19.1). Cost comes from the effective standard cost run of each product. Only reconciled invoices are included.">
      <Row>
        <Stat label="Net sales realization" value={n0(total)} sub={`${rows.length} invoices`} />
        <Stat label="Contribution" value={n0(contrib)} sub="after standard cost and S&D" tone={contrib >= 0 ? 'ok' : 'error'} />
        <Stat label="Margin" value={`${n2(total ? (contrib / total) * 100 : 0)}%`} sub="contribution / NSR" />
      </Row>
      <Chips<View2> value={view} onChange={setView} options={[{ id: 'order', label: 'By order / invoice' }, { id: 'customer', label: 'By customer' }, { id: 'product', label: 'By product' }, { id: 'pc', label: 'By profit centre' }]} />
      {view === 'order' ? (
        <Section title="Margin waterfall" sub="Pick an invoice. The excluded invoices (invalid number, unknown profit centre) appear after they are resolved in Sales & Ledger Reconciliation.">
          <Grid cols={ocols} rows={rows} onPress={(r) => setIdx(rows.indexOf(r))} />
          {sel ? (
            <View style={{ gap: 6, marginTop: 6 }}>
              <Text style={styles.h}>{sel.invoice.invoiceNo} · {sel.invoice.customerName} · {sel.productId} · {n0(sel.invoice.netWeight)} kg</Text>
              {sel.wf.steps.map((st) => {
                const w = Math.max(2, (Math.abs(st.amount) / max) * 100);
                const neg = st.amount < 0;
                return (
                  <View key={st.key} style={styles.wRow}>
                    <Text style={styles.wL}>{st.label}</Text>
                    <View style={styles.wTrack}><View style={[styles.wBar, { width: `${w}%`, backgroundColor: st.key === 'margin' ? (st.amount >= 0 ? palette.success : palette.error) : neg ? palette.warning : palette.tint }]} /></View>
                    <Text style={styles.wV}>{n0(st.amount)}</Text>
                  </View>
                );
              })}
            </View>
          ) : <Note tone="warn" title="No reconciled invoice yet">Resolve the exceptions in Sales & Ledger Reconciliation.</Note>}
        </Section>
      ) : (
        <Section title={view === 'customer' ? 'Customer profitability' : view === 'product' ? 'Product profitability' : 'Profit centre view (513 / 514 / 517)'}>
          <Grid cols={[
            { key: 'k', header: view === 'customer' ? 'Customer' : view === 'product' ? 'Product' : 'Profit centre', width: 260, render: (r: (typeof aggRows)[number]) => <T bold>{r.k}</T> },
            { key: 'kg', header: 'kg', width: 90, align: 'right', render: (r) => n0(r.kg) },
            { key: 'n', header: 'NSR', width: 110, align: 'right', render: (r) => n0(r.nsr) },
            { key: 'c', header: 'Full relevant cost', width: 130, align: 'right', render: (r) => n0(r.cost) },
            { key: 'm', header: 'Contribution', width: 110, align: 'right', render: (r) => <T bold color={r.contribution >= 0 ? palette.success : palette.error}>{n0(r.contribution)}</T> },
            { key: 'p', header: 'Margin %', width: 90, align: 'right', render: (r) => n2(r.nsr ? (r.contribution / r.nsr) * 100 : 0) },
          ]} rows={aggRows} />
        </Section>
      )}

      <Section title="Quotation sensitivity (manual §19.3)" sub="Show sensitivity for metal price, yield and conversion rate against the average September price of the product.">
        <Chips<string> value={prodId} onChange={setProdId} options={s.masters.products.map((p) => ({ id: p.id, label: p.id }))} />
        <Row>
          <NumInput label="Metal / RM price change" value={rm} onChange={setRm} unit="%" />
          <NumInput label="Yield change" value={yl} onChange={setYl} unit="pts" />
          <NumInput label="Conversion rate change" value={cv} onChange={setCv} unit="%" />
        </Row>
        {sens ? (
          <Row>
            <Stat label="Average price per kg" value={n2(sens.price)} />
            <Stat label="Cost per kg now" value={n2(sens.base)} sub={`margin ${n2(sens.marginBase)} (${n2(sens.pctBase)}%)`} />
            <Stat label="Cost per kg with changes" value={n2(sens.cost)} sub={`margin ${n2(sens.marginNew)} (${n2(sens.pctNew)}%)`} tone={sens.marginNew < sens.marginBase ? 'warn' : 'ok'} />
            <Stat label="Margin change" value={signed(sens.marginNew - sens.marginBase)} sub="per kg" />
          </Row>
        ) : null}
        <Text style={styles.cap}>Cost = material x (1 + RM %) x (current yield / new yield) + conversion x (1 + conversion %) + S&D per kg ({PARAMS.sdPerKg}, assumed).</Text>
      </Section>
      <Note tone="info" title="Source note">Invoices are labelled assumptions: the SOPIC Sales file (Sep 2026) is encrypted. Prices are standard cost plus an assumed mark-up per product.</Note>
    </Screen>
  );
}

const styles = StyleSheet.create({
  h: { ...type.footnote, fontWeight: '700', color: palette.text, fontFamily: fontStack } as never,
  wRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wL: { ...type.caption1, color: palette.text2, fontFamily: fontStack, width: 230 } as never,
  wTrack: { flex: 1, height: 14, backgroundColor: palette.cardMuted, borderRadius: radius.pill, overflow: 'hidden' },
  wBar: { height: 14, borderRadius: radius.pill },
  wV: { ...type.caption1, fontWeight: '700', color: palette.text, fontFamily: fontStack, width: 90, textAlign: 'right' } as never,
  cap: { ...type.caption1, color: palette.text3, fontFamily: fontStack } as never,
});
