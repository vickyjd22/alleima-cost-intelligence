import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../src/components/ui';
import { Chips, Col, Grid, NumInput, Note, Row, Screen, Section, SourceTag, Stat, T, TextBox, useAct } from '../../src/components/v2/kit';
import { Fig } from '../../src/components/v2/working';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { computeStd } from '../../src/store/helpers';
import { standardCost } from '../../src/domain/standardCost/standardCost';
import { lookupProductivity } from '../../src/domain/standardCost/productivity';
import { n2, signed } from '../../src/lib/format';
import { working } from '../../src/domain/standardCost/working';
import type { ProductivityTable } from '../../src/domain/standardCost/types';
import { fontStack, palette, radius, type } from '../../src/theme/tokens';

export default function Productivity() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const tables = Object.values(s.masters.tables).filter((t) => t.kind === 'matrix' || /^PT-/.test(t.id));
  const [tid, setTid] = useState('PT-820410309');
  const t = s.masters.tables[tid] ?? tables[0];
  const [cells, setCells] = useState<Record<string, number>>({});
  const [flat, setFlat] = useState<number | null>(null);
  const [pick, setPick] = useState<{ r: number; c: number } | null>(null);
  const [reason, setReason] = useState('');
  const [od, setOd] = useState(28);
  const [wt, setWt] = useState(3);

  const users = useMemo(() => s.masters.routings.flatMap((r) => r.ops.filter((o) => o.tableId === t?.id).map(() => r.productId)), [s.masters.routings, t?.id]);
  const affected = Array.from(new Set(users));
  if (!t) return <Screen title="Productivity Tables"><Note>No tables.</Note></Screen>;

  const draftTable: ProductivityTable = {
    ...t, flat: flat ?? t.flat,
    values: t.values.map((row, r) => row.map((v, c) => cells[`${r}:${c}`] ?? v)),
  };
  const changedCells = Object.entries(cells).filter(([k, v]) => { const [r, c] = k.split(':').map(Number); return t.values[r!]?.[c!] !== v; });
  const dirty = changedCells.length > 0 || (flat !== null && flat !== t.flat);
  const look = lookupProductivity(draftTable, od, wt);
  const impact = affected.map((pid) => {
    const before = computeStd(s.masters, pid).result.total;
    const m2 = { ...s.masters, tables: { ...s.masters.tables, [t.id]: draftTable } };
    const after = standardCost({ routing: computeStd(m2, pid).routing, tables: m2.tables, cards: m2.cards }).total;
    return { pid, before, after };
  });
  const reset = (): void => { setCells({}); setFlat(null); setPick(null); setReason(''); };

  const listCols: Col<ProductivityTable>[] = [
    { key: 'id', header: 'Table', width: 140, render: (x) => <T bold>{x.id}</T> },
    { key: 'cc', header: 'Cost centre', width: 130, render: (x) => x.costCentre },
    { key: 'n', header: 'Operation', width: 300, render: (x) => x.name },
    { key: 'k', header: 'Type', width: 90, render: (x) => (x.kind === 'matrix' ? 'OD x wall' : 'Flat kg/h') },
    { key: 'v', header: 'Version', width: 70, render: (x) => `v${x.version}` },
    { key: 's', header: 'Data', width: 100, render: (x) => <SourceTag source={x.source} /> },
  ];

  return (
    <Screen eyebrow="Step 1 · Masters" title="Productivity Tables" sub="Kilograms per hour a direct cost centre can produce, by outside dimension and wall thickness of the incoming material (slide 111). Updated at least once a year from theoretical pace and history. Changes are approved before they affect standard cost.">
      <Section title="Tables" sub="Tap one to view and propose a change.">
        <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled><Grid cols={listCols} rows={tables} onPress={(x) => { setTid(x.id); reset(); }} /></ScrollView>
      </Section>

      <Section title={`${t.name} (${t.id}) · v${t.version}`} sub={`Cost centre ${t.costCentre}. Used by ${affected.length ? affected.join(', ') : 'no routing'}.`}>
        {t.kind === 'matrix' ? (
          <>
            <Note tone="info">Tap a cell to select it. Orange cells are your draft changes. Between grid points the value is interpolated; outside the grid the nearest edge is used and flagged.</Note>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View>
                <View style={styles.hr}>
                  <View style={[styles.cell, styles.corner]}><Text style={styles.cornerT}>Wall \ OD</Text></View>
                  {t.ods.map((o) => <View key={o} style={[styles.cell, styles.head]}><Text style={styles.headT}>{o}</Text></View>)}
                </View>
                {t.wts.map((w, r) => (
                  <View key={w} style={styles.hr}>
                    <View style={[styles.cell, styles.head]}><Text style={styles.headT}>{w.toFixed(1)}</Text></View>
                    {t.ods.map((_, c) => {
                      const k = `${r}:${c}`;
                      const v = draftTable.values[r]?.[c] ?? 0;
                      const chg = cells[k] !== undefined && cells[k] !== t.values[r]?.[c];
                      const on = pick?.r === r && pick?.c === c;
                      return (
                        <Pressable key={k} onPress={() => setPick({ r, c })} style={[styles.cell, styles.val, chg && styles.chg, on && styles.sel]} accessibilityLabel={`OD ${t.ods[c]} wall ${w}: ${v} kg/h`}>
                          <Text style={[styles.valT, chg && { color: '#9A5B00', fontWeight: '800' }]}>{v}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
            {pick ? (
              <Row>
                <Stat label="Selected cell" value={`${t.ods[pick.c]} x ${t.wts[pick.r]?.toFixed(1)}`} sub={`Current ${t.values[pick.r]?.[pick.c]} kg/h`} />
                <NumInput label="New kg/h for this cell" value={draftTable.values[pick.r]?.[pick.c] ?? 0} onChange={(n) => setCells({ ...cells, [`${pick.r}:${pick.c}`]: n })} unit="kg/h" />
              </Row>
            ) : null}
          </>
        ) : (
          <NumInput label="Productivity" value={flat ?? t.flat ?? 0} onChange={setFlat} unit="kg/h" width={220} hint="Flat table: one value for every size" />
        )}

        <Section title="Try a size" sub="See what the table returns for any incoming size.">
          <Row>
            <NumInput label="Outside dimension" value={od} onChange={setOd} unit="mm" />
            <NumInput label="Wall thickness / ID-T" value={wt} onChange={setWt} unit="mm" />
            <Stat label="Productivity" value={<Fig w={working('prod', 'Productivity lookup', 'table cell, bilinear interpolation between grid points, edge value outside', look.note, look.kgPerHr, 'kg/h', [{ name: 'OD', value: od }, { name: 'Wall', value: wt }, { name: 'Method', value: look.method }], 'Slide 111 · Productivity tables')} bold>{n2(look.kgPerHr)} kg/h</Fig>} sub={`${look.method}: ${look.note}`} tone={look.method === 'clamped' || look.method === 'none' ? 'warn' : undefined} />
          </Row>
        </Section>

        {dirty ? (
          <Section title="Effect on standard cost (before approval)" sub="Standard cost per kg of each product using this table">
            <Grid cols={[
              { key: 'p', header: 'Product', width: 120, render: (r: { pid: string; before: number; after: number }) => <T bold>{r.pid}</T> },
              { key: 'b', header: 'Now', width: 100, align: 'right', render: (r) => n2(r.before) },
              { key: 'a', header: 'With change', width: 110, align: 'right', render: (r) => n2(r.after) },
              { key: 'd', header: 'Difference', width: 110, align: 'right', render: (r) => <T color={r.after > r.before ? palette.error : palette.success}>{signed(r.after - r.before)}</T> },
            ]} rows={impact} />
          </Section>
        ) : null}

        <TextBox label="Reason for change (required)" value={reason} onChange={setReason} placeholder="e.g. new die set raises pilgering pace; based on 6 months of history" multiline />
        <Row>
          <Button label="Raise productivity change" icon="arrowRight" disabled={!dirty} onPress={() => {
            const change = t.kind === 'flat' ? { flat: flat ?? t.flat } : { cells: changedCells.map(([k, v]) => { const [r, c] = k.split(':').map(Number); return { r: r!, c: c!, v }; }) };
            if (act(s.raiseProductivityChange(actor, t.id, change, reason), 'Change request created (Draft). Submit it from below.')) reset();
          }} />
          <Button label="Discard draft" variant="secondary" onPress={reset} />
        </Row>
      </Section>
    </Screen>
  );
}

const CELL = 58;
const styles = StyleSheet.create({
  hr: { flexDirection: 'row' },
  cell: { width: CELL, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: palette.border },
  corner: { backgroundColor: palette.cardMuted },
  cornerT: { fontSize: 9, color: palette.text3, fontFamily: fontStack },
  head: { backgroundColor: palette.tintSoft },
  headT: { ...type.caption1, fontWeight: '700', color: palette.tintPressed, fontFamily: fontStack } as never,
  val: { backgroundColor: palette.card, cursor: 'pointer' } as never,
  valT: { ...type.caption1, color: palette.text, fontFamily: fontStack } as never,
  chg: { backgroundColor: palette.warningSoft, borderColor: palette.warning },
  sel: { borderColor: palette.tint, borderWidth: 2, borderRadius: radius.sm },
});
void Chips;
