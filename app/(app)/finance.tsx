import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../src/components/ui';
import { StatusChip } from '../../src/components/StatusChip';
import { ExportButton } from '../../src/components/ExportButton';
import { Chips, Col, Grid, NumInput, Note, Row, Screen, Section, Stat, T, TextBox, useAct } from '../../src/components/v2/kit';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { effectiveInvoices, reconView, type EffectiveInvoice } from '../../src/store/selectors';
import { isPlaceholderInvoice } from '../../src/lib/validation';
import { PROFIT_CENTRES } from '../../src/data/alleima/masters';
import { n0, n2, signed } from '../../src/lib/format';
import { palette, type } from '../../src/theme/tokens';

type Act = 'valid' | 'cancelled' | 'creditNote' | 'pc';

export default function Reconciliation() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const v = reconView(s);
  const all = effectiveInvoices(s);
  const [key, setKey] = useState<string | null>(null);
  const [action, setAction] = useState<Act>('valid');
  const [ref, setRef] = useState('');
  const [newPc, setNewPc] = useState('514');
  const [note, setNote] = useState('');
  const [tnote, setTnote] = useState<Record<string, string>>({});
  const [exInc, setExInc] = useState(0);
  const [exExp, setExExp] = useState(0);
  const [stock, setStock] = useState(0);
  const [other, setOther] = useState(0);

  const exceptions = all.filter((r) => !r.cancelled && (isPlaceholderInvoice(r.invoiceNo) || !PROFIT_CENTRES.includes(r.profitCentre)));
  const costProfit = v.matchedValue - 0;
  const finProfit = costProfit + exInc - exExp + stock + other;

  const cols: Col<EffectiveInvoice>[] = [
    { key: 'i', header: 'Invoice no.', width: 130, render: (r) => <T bold>{r.invoiceNo === '' ? '(blank)' : r.invoiceNo}</T> },
    { key: 'd', header: 'Date', width: 100, render: (r) => r.date },
    { key: 'c', header: 'Customer', width: 210, render: (r) => r.customerName },
    { key: 'p', header: 'Product', width: 90, render: (r) => r.productId },
    { key: 'pc', header: 'PC', width: 60, render: (r) => r.profitCentre },
    { key: 'kg', header: 'Net kg', width: 80, align: 'right', render: (r) => n0(r.netWeight) },
    { key: 'v', header: 'Value', width: 110, align: 'right', render: (r) => n0(r.value) },
    { key: 'dp', header: 'Dispatch kg', width: 90, align: 'right', render: (r) => n0(r.dispatchKg) },
    { key: 'st', header: 'Status', width: 190, render: (r) => (r.cancelled ? <StatusChip label="Cancelled" tone="neutral" /> : isPlaceholderInvoice(r.invoiceNo) ? <StatusChip label="Invalid invoice no." tone="error" /> : !PROFIT_CENTRES.includes(r.profitCentre) ? <StatusChip label="Unknown profit centre" tone="error" /> : <StatusChip label={r.resolvedAs ?? 'Matched'} tone="ok" />) },
  ];
  const sel = all.find((r) => r.key === key);

  return (
    <Screen eyebrow="Step 5 · Profit & Close" title="Sales & Ledger Reconciliation" sub="Bridge from SOPIC sales to the sales ledger, profit centres and dispatch (manual §18.4). Invoice No. 0, blank or invalid numbers are never silently matched: they sit in an exception register until resolved with evidence.">
      <Row>
        <Stat label="SOPIC matched value" value={n0(v.matchedValue)} sub={`${v.matched.length} invoices`} />
        <Stat label="Sales ledger" value={n0(v.ledger)} sub="assumed ledger total" />
        <Stat label="Difference" value={signed(v.difference)} sub={`timing explained ${n0(v.timingSales)}`} tone={Math.abs(v.residualValue) < 0.5 ? 'ok' : 'error'} />
        <Stat label="Residual to explain" value={n2(v.residualValue)} tone={Math.abs(v.residualValue) < 0.5 ? 'ok' : 'error'} sub={Math.abs(v.residualValue) < 0.5 ? 'Reconciled' : 'Needs owner and explanation'} />
        <Stat label="Dispatch vs invoiced" value={`${n0(v.dispatchDiff)} kg`} sub={`residual ${n2(v.residualDispatch)} kg`} tone={Math.abs(v.residualDispatch) < 0.5 ? 'ok' : 'error'} />
      </Row>
      {v.closed ? <Note tone="ok" title="Reconciled">No invoice exceptions, and the value and dispatch bridges close within documented timing differences.</Note> : <Note tone="warn" title="Open items">{`${v.invalid.length} invalid invoice number(s), ${v.pcOpen.length} unknown profit centre(s), residual ${n2(v.residualValue)} in value and ${n2(v.residualDispatch)} kg in dispatch.`}</Note>}

      <Section title="SOPIC invoices" sub="Tap an exception to resolve it." right={<ExportButton filename="annexG-sopic-reconciliation.csv" headers={['Invoice', 'Date', 'Customer', 'Product', 'Profit centre', 'Net kg', 'Value', 'Dispatch kg', 'Status']} rows={all.map((r) => [r.invoiceNo || '(blank)', r.date, r.customerName, r.productId, r.profitCentre, r.netWeight, r.value, r.dispatchKg, r.cancelled ? 'Cancelled' : isPlaceholderInvoice(r.invoiceNo) ? 'Invalid invoice' : !PROFIT_CENTRES.includes(r.profitCentre) ? 'Unknown PC' : (r.resolvedAs ?? 'Matched')])} />}>
        <Grid cols={cols} rows={all} onPress={(r) => { setKey(r.key); const bad = isPlaceholderInvoice(r.invoiceNo); setAction(bad ? 'valid' : 'pc'); }} />
      </Section>

      <Section title="Exception register" sub="Finance or Costing. Every exception needs a reference and an explanation.">
        {exceptions.length === 0 ? <Note tone="ok">No open exception.</Note> : <Text style={{ ...type.footnote, color: palette.text }}>{exceptions.length} open: {exceptions.map((e) => e.invoiceNo || '(blank)').join(', ')}</Text>}
        {sel ? (
          <View style={{ gap: 10 }}>
            <Text style={{ ...type.footnote, fontWeight: '700', color: palette.text }}>Resolving {sel.invoiceNo || '(blank)'} · {sel.customerName} · {n0(sel.value)}</Text>
            <Chips<Act> value={action} onChange={setAction} options={[{ id: 'valid', label: 'Matched to billing document' }, { id: 'creditNote', label: 'Credit note' }, { id: 'cancelled', label: 'Cancelled (not in ledger)' }, { id: 'pc', label: 'Correct profit centre' }]} />
            {action === 'pc' ? <Chips<string> label="Correct profit centre" value={newPc} onChange={setNewPc} options={PROFIT_CENTRES.map((p) => ({ id: p, label: p }))} /> : null}
            {action !== 'cancelled' && action !== 'pc' ? <TextBox label="Billing / posting document reference" value={ref} onChange={setRef} placeholder="e.g. INV-26-1006 or CN-26-014" /> : null}
            <TextBox label="Explanation" value={note} onChange={setNote} multiline placeholder="What happened and how it was verified" />
            <Row><Button label="Resolve exception" icon="check" onPress={() => { if (act(s.resolveInvoice(actor, sel.key, { action, ref: ref || (action === 'pc' ? newPc : 'n/a'), note, newPc: action === 'pc' ? newPc : undefined }), 'Exception resolved')) { setKey(null); setRef(''); setNote(''); } }} /></Row>
          </View>
        ) : <Text style={{ ...type.caption1, color: palette.text3 }}>Tap an invoice above.</Text>}
      </Section>

      <Section title="Timing differences" sub="Documented timing differences close the bridge. Quantities for dispatch are in kg.">
        {s.timing.map((t) => (
          <View key={t.id} style={{ gap: 8, paddingVertical: 4 }}>
            <Text style={{ ...type.footnote, color: palette.text }}>{t.description} · {t.kind === 'sales' ? n0(t.amount) : `${n0(t.amount)} kg`}</Text>
            {t.explained ? <StatusChip label={`Explained: ${t.note}`} tone="ok" /> : (
              <Row>
                <TextBox label="Explanation and owner" value={tnote[t.id] ?? ''} onChange={(x) => setTnote({ ...tnote, [t.id]: x })} width={320} />
                <View style={{ justifyContent: 'flex-end' }}><Button label="Explain" size="sm" variant="secondary" onPress={() => act(s.explainTiming(actor, t.id, tnote[t.id] ?? ''), 'Timing difference documented')} /></View>
              </Row>
            )}
          </View>
        ))}
      </Section>

      <Section title="Profit-centre bridge (513 / 514 / 517)" sub="Manual reallocation from 514 to 513 or 517 must be separately identifiable.">
        <Grid cols={[
          { key: 'p', header: 'Profit centre', width: 140, render: (r: [string, { value: number; weight: number; count: number }]) => <T bold>{r[0]}</T> },
          { key: 'n', header: 'Invoices', width: 90, align: 'right', render: (r) => String(r[1].count) },
          { key: 'w', header: 'Net kg', width: 110, align: 'right', render: (r) => n0(r[1].weight) },
          { key: 'v', header: 'Value', width: 130, align: 'right', render: (r) => n0(r[1].value) },
        ]} rows={Object.entries(v.pcSummary)} />
      </Section>

      <Section title="Cost-to-financial reconciliation (§18.2)" sub="Financial profit = cost profit + income excluded from cost accounts - expenses excluded ± stock valuation difference ± other items. Enter the reconciling items; each needs an owner and closure status.">
        <Row>
          <Stat label="Cost profit (matched sales, before cost)" value={n0(costProfit)} sub="Use Profitability for the margin" />
          <NumInput label="+ Income excluded from cost accounts" value={exInc} onChange={setExInc} />
          <NumInput label="- Expenses excluded (fines, CSR, abnormal)" value={exExp} onChange={setExExp} />
          <NumInput label="± Stock valuation difference" value={stock} onChange={setStock} />
          <NumInput label="± Other reconciliation items" value={other} onChange={setOther} />
        </Row>
        <Stat label="Financial result implied" value={n0(finProfit)} sub="cost profit + income - expenses ± stock ± other" />
      </Section>
      <Note tone="info" title="Source note">SOPIC Sales (Sep 2026) and the ledger are encrypted in the reference set. Invoices, the ledger total and dispatch quantities are labelled assumptions; the control logic (Invoice No. 0, profit centre, dispatch bridge) follows manual §18.4.</Note>
    </Screen>
  );
}
