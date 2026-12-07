import React, { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { StatusChip } from '../../src/components/StatusChip';
import { ExportButton } from '../../src/components/ExportButton';
import { Chips, Col, Grid, Note, Row, Screen, Section, Stat, T } from '../../src/components/v2/kit';
import { CC_DEPT_SUMMARY, CC_EXCEPTIONS, CC_MASTER, type CCRow } from '../../src/mocks/manual';
import templateCcs from '../../src/data/alleima/costCentres.json';
import { useScenario } from '../../src/store/scenario';
import { fontStack, palette, radius, type } from '../../src/theme/tokens';

interface TplCc { code: string; name: string; responsible: string; flow: string; profitCentre: string; status: string }
const TPL = templateCcs as TplCc[];

interface Row2 extends CCRow { flow: string; responsible: string; pc: string; inTemplate: boolean; hasRate: boolean }

export default function CostCentres() {
  const cards = useScenario((s) => s.masters.cards);
  const [q, setQ] = useState('');
  const [flow, setFlow] = useState<string>('all');
  const [typ, setTyp] = useState<string>('all');

  const rows = useMemo<Row2[]>(() => CC_MASTER.map((r) => {
    const t = TPL.find((x) => x.code === r.code);
    return { ...r, flow: t ? (t.flow || 'Unclassified') : 'Not in template', responsible: t?.responsible ?? '', pc: t?.profitCentre ?? '', inTemplate: !!t, hasRate: !!cards[r.code] };
  }), [cards]);

  const filtered = rows.filter((r) => (flow === 'all' || r.flow === flow) && (typ === 'all' || r.type === typ) && `${r.code} ${r.desc} ${r.dept}`.toLowerCase().includes(q.toLowerCase()));
  const flows = Array.from(new Set(rows.map((r) => r.flow)));
  const unclassified = rows.filter((r) => r.flow === 'Unclassified').length;

  const cols: Col<Row2>[] = [
    { key: 'c', header: 'Cost centre', width: 110, render: (r) => <T bold>{r.code}</T> },
    { key: 'd', header: 'Description', width: 250, render: (r) => r.desc },
    { key: 'dp', header: 'Department', width: 140, render: (r) => r.dept },
    { key: 't', header: 'Class (§4.5)', width: 110, render: (r) => <StatusChip label={r.type} tone={r.type === 'production' ? 'info' : r.type === 'service' ? 'neutral' : r.type === 'reporting' ? 'error' : 'warn'} /> },
    { key: 'f', header: 'Flow (template)', width: 120, render: (r) => <StatusChip label={r.flow} tone={r.flow === 'Unclassified' || r.flow === 'Not in template' ? 'warn' : 'ok'} /> },
    { key: 'pc', header: 'Profit centre', width: 90, render: (r) => r.pc || '-' },
    { key: 'o', header: 'Responsible', width: 150, render: (r) => r.responsible || '-' },
    { key: 'dr', header: 'Driver', width: 140, render: (r) => r.driver },
    { key: 'rc', header: 'Rate card', width: 90, render: (r) => (r.hasRate ? 'Yes' : '-') },
  ];

  return (
    <Screen eyebrow="Step 1 · Masters" title="Cost Centres (Annexure H)" sub="The 127-line cost centre listing of the manual, joined to the Flow classification of the input template (119 centres). Production centres carry rate cards; service centres are allocated.">
      <Row>
        <Stat label="Annexure H lines" value={String(CC_MASTER.length)} sub="Manual master" />
        <Stat label="In input template" value={String(TPL.length)} sub="Flow, profit centre, owner" />
        <Stat label="Flow not classified" value={String(unclassified)} sub="Management to confirm (template note)" tone={unclassified ? 'warn' : 'ok'} />
        <Stat label="With rate card" value={String(Object.keys(cards).filter((c) => /^82041/.test(c)).length)} sub="Direct centres used by routings" />
      </Row>
      <Section title="Master" right={<ExportButton filename="cost-centres.csv" headers={['Cost centre', 'Description', 'Department', 'Class', 'Flow']} rows={filtered.map((r) => [r.code, r.desc, r.dept, r.type, r.flow])} />}>
        <View style={{ borderWidth: 1, borderColor: palette.borderStrong, borderRadius: radius.input, paddingHorizontal: 12, minHeight: 42, justifyContent: 'center' }}>
          <TextInput value={q} onChangeText={setQ} placeholder="Search code, description or department" placeholderTextColor={palette.text3 as never} style={{ fontSize: 14, color: palette.text, fontFamily: fontStack, outlineStyle: 'none' } as never} accessibilityLabel="Search cost centres" />
        </View>
        <Chips<string> label="Flow" value={flow} onChange={setFlow} options={[{ id: 'all', label: 'All' }, ...flows.map((f) => ({ id: f, label: f }))]} />
        <Chips<string> label="Class" value={typ} onChange={setTyp} options={[{ id: 'all', label: 'All' }, ...['production', 'service', 'project', 'reporting'].map((f) => ({ id: f, label: f }))]} />
        <Text style={{ ...type.caption1, color: palette.text3 }}>{filtered.length} of {rows.length} shown</Text>
        <Grid cols={cols} rows={filtered} />
      </Section>
      <Section title="Open master-data exceptions" sub="Manual §4.5 and §25 priority 1">
        {CC_EXCEPTIONS.map((e) => <Note key={e.code} tone="warn" title={e.code}>{e.issue}</Note>)}
      </Section>
      <Section title="Department summary (§4.5)">
        <Grid cols={[
          { key: 'd', header: 'Department', width: 200, render: (r: [string, number, string]) => r[0] },
          { key: 'n', header: 'Codes', width: 80, align: 'right', render: (r: [string, number, string]) => String(r[1]) },
          { key: 't', header: 'Treatment', width: 260, render: (r: [string, number, string]) => r[2] },
        ]} rows={CC_DEPT_SUMMARY} />
      </Section>
    </Screen>
  );
}
