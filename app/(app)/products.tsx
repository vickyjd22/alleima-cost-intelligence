import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '../../src/components/ui';
import { Chips, Col, Grid, Note, Row, Screen, Section, SourceTag, Stat, T } from '../../src/components/v2/kit';
import { Fig } from '../../src/components/v2/working';
import { useScenario } from '../../src/store/scenario';
import { effectiveRun } from '../../src/store/helpers';
import { n2 } from '../../src/lib/format';
import type { Product } from '../../src/domain/standardCost/types';
import { palette, type } from '../../src/theme/tokens';

export default function Products() {
  const router = useRouter();
  const s = useScenario();
  const [sel, setSel] = useState(s.masters.products[0]?.id ?? '');
  const p = s.masters.products.find((x) => x.id === sel);
  const run = p ? effectiveRun(s.runs, p.id) : undefined;
  const routing = p ? s.masters.routings.find((r) => r.id === p.routingId) : undefined;

  const cols: Col<Product>[] = [
    { key: 'id', header: 'Product', width: 100, render: (r) => <T bold>{r.id}</T> },
    { key: 'd', header: 'Description', width: 320, render: (r) => r.description },
    { key: 'a', header: 'Alloy', width: 120, render: (r) => `${r.alloy} (${r.alloyCode})` },
    { key: 'g', header: 'Grade group', width: 110, render: (r) => r.gradeGroup },
    { key: 'f', header: 'Flow', width: 70, render: (r) => r.flow },
    { key: 'sz', header: 'Finished size', width: 110, render: (r) => `${r.od} x ${r.wall}` },
    { key: 'pa', header: 'Product acct', width: 90, render: (r) => r.productAccount },
    { key: 'pc', header: 'Profit centre', width: 90, render: (r) => r.profitCentre },
    { key: 'src', header: 'Data', width: 100, render: (r) => <SourceTag source={r.source} /> },
  ];

  return (
    <Screen eyebrow="Step 1 · Masters" title="Products & Alloys" sub="Product master with alloy, finished size, product account and profit centre. Each product links to one routing, which drives its standard cost.">
      <Section title="Product master" sub="Tap a row to see its cost summary.">
        <Grid cols={cols} rows={s.masters.products} onPress={(r) => setSel(r.id)} />
      </Section>
      {p ? (
        <Section title={`${p.id} · ${p.description}`} sub={`Alloy ${p.alloy}, flow ${p.flow}, alt ${p.alt}`}
          right={<><Button label="Open routing" size="sm" variant="secondary" onPress={() => router.push('/(app)/routing' as never)} /><Button label="Open calculator" size="sm" icon="calculator" onPress={() => router.push('/(app)/standard-cost' as never)} /></>}>
          {run ? (
            <Row>
              <Stat label="Standard cost per kg" value={<Fig w={run.result.workings[0]} bold>{n2(run.result.total)}</Fig>} sub={`Run ${run.id} (effective)`} />
              <Stat label="Material per kg" value={<Fig w={run.result.material.working}>{n2(run.result.material.total)}</Fig>} sub={`Total yield ${n2(run.result.totalYieldPct)}%`} />
              <Stat label="Conversion per kg" value={n2(run.result.conversion.total)} sub={`Variable ${n2(run.result.conversion.variable)} · fixed ${n2(run.result.conversion.fixed)}`} />
              <Stat label="Routing" value={`${routing?.ops.length ?? 0} operations`} sub={`Version ${routing?.version ?? 1}`} />
            </Row>
          ) : <Note tone="warn" title="No effective standard cost">Create and approve a run in Cost Runs before using this product on a work order.</Note>}
          {p.source === 'assumption' ? <Note tone="warn" title="Sample data">This product and its rates are assumptions: the client Product Master file is encrypted. The method and formulas are the real ones.</Note> : null}
        </Section>
      ) : null}
      <Chips<string> value={sel} onChange={setSel} options={s.masters.products.map((x) => ({ id: x.id, label: x.id }))} />
      <Text style={{ ...type.caption1, color: palette.text3 }}>Product account, PRManager and PRMangr mapping must be confirmed by management before it is treated as final (manual §18.4).</Text>
      <View />
    </Screen>
  );
}
