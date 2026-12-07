import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '../../src/components/ui';
import { Chips, Grid, NumInput, Note, Row, Screen, Section, Stat, T, useAct } from '../../src/components/v2/kit';
import { Fig } from '../../src/components/v2/working';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { entriesOf, woActual } from '../../src/store/selectors';
import { n0, n2, signed } from '../../src/lib/format';
import { palette, type } from '../../src/theme/tokens';

export default function ProductionEntry() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const open = s.workOrders.filter((w) => w.status === 'Released' || w.status === 'InProgress');
  const [sel, setSel] = useState(open[0]?.id ?? '');
  const wo = s.workOrders.find((w) => w.id === sel);
  const run = wo ? s.runs.find((r) => r.id === wo.stdRunId) : undefined;
  const entries = wo ? entriesOf(s, wo.id) : [];
  const nextOp = run?.snapshot.routing.ops.find((o) => !entries.some((e) => e.seq === o.seq));
  const prev = nextOp ? entries.find((e) => e.seq === nextOp.seq - 1) : undefined;
  const defaultIn = nextOp ? (nextOp.seq === 1 ? (wo?.rmIssuedKg ?? 0) : (prev?.goodKg ?? 0)) : 0;
  const stdOp = run && nextOp ? run.result.conversion.ops.find((o) => o.op.seq === nextOp.seq) : undefined;

  const [inKg, setInKg] = useState(0);
  const [good, setGood] = useState(0);
  const [scrap, setScrap] = useState(0);
  const [rej, setRej] = useState(0);
  const [rew, setRew] = useState(0);
  const [hrs, setHrs] = useState(0);
  const inputKg = inKg || defaultIn;
  const stdFactor = run && nextOp ? (run.snapshot.routing.ops.find((o) => o.seq === nextOp.seq + 1)?.kgPer100 ?? 100) / nextOp.kgPer100 : 1;
  const stdGood = inputKg * stdFactor;
  const stdHours = stdOp ? (stdGood * stdOp.hoursPerKgOutput) : 0;
  const yieldPct = inputKg > 0 ? (good / inputKg) * 100 : 0;
  const loss = inputKg - good - scrap - rej;
  const reset = (): void => { setInKg(0); setGood(0); setScrap(0); setRej(0); setRew(0); setHrs(0); };
  const act1 = wo ? woActual(s, wo) : null;

  return (
    <Screen eyebrow="Step 3 · Production" title="Production Entry" sub="Enter what happened at each operation: input, good output, scrap returned, rejects, rework and machine hours. Input must reconcile to the previous stage (§13.2). Conversion is charged at the standard hourly rate on actual hours.">
      <Chips<string> label="Work order" value={sel} onChange={(v) => { setSel(v); reset(); }} options={open.map((w) => ({ id: w.id, label: `${w.id} · ${w.productId}` }))} />
      {!wo || !run ? <Note tone="warn" title="No work order open for production">Release a work order in Work Orders, then issue material from stores.</Note> : (
        <>
          <Row>
            <Stat label="Work order" value={wo.id} sub={`${wo.status} · ${n0(wo.plannedQty)} kg ordered`} />
            <Stat label="RM issued" value={`${n0(wo.rmIssuedKg)} kg`} sub={wo.rmIssuedKg ? 'available for operation 1' : 'Issue material first (Stores)'} tone={wo.rmIssuedKg ? undefined : 'warn'} />
            <Stat label="Operations done" value={`${entries.length} of ${run.snapshot.routing.ops.length}`} />
            <Stat label="Next operation" value={nextOp ? `${nextOp.seq} ${nextOp.name}` : 'Complete'} sub={nextOp ? `Cost centre ${nextOp.costCentre}` : 'Mark the work order Completed in Work Orders'} />
          </Row>
          {nextOp ? (
            <Section title={`Operation ${nextOp.seq}: ${nextOp.name}`} sub={`Standard step yield ${n2(stdFactor * 100)}%. Input defaults to the previous stage's good kg.`}>
              <Row>
                <NumInput label="Input kg" value={inKg || defaultIn} onChange={setInKg} unit="kg" />
                <NumInput label="Good output kg" value={good} onChange={setGood} unit="kg" hint={`Standard ${n2(stdGood)} kg`} />
                <NumInput label="Scrap returned kg" value={scrap} onChange={setScrap} unit="kg" />
                <NumInput label="Rejected kg" value={rej} onChange={setRej} unit="kg" />
                <NumInput label="Rework kg" value={rew} onChange={setRew} unit="kg" />
                <NumInput label="Machine hours" value={hrs} onChange={setHrs} unit="h" hint={nextOp.charged ? `Standard ${n2(stdHours)} h` : 'Weighing: no hours'} />
              </Row>
              <Row>
                <Stat label="Step yield" value={`${n2(yieldPct)}%`} sub={`standard ${n2(stdFactor * 100)}%`} tone={good > 0 && yieldPct < stdFactor * 100 - 2 ? 'warn' : undefined} />
                <Stat label="Process loss" value={`${n2(loss)} kg`} sub="input - good - scrap - reject" tone={loss < -0.0001 ? 'error' : undefined} />
                <Stat label="Hours vs standard" value={nextOp.charged ? signed(hrs - stdHours) : '-'} sub={nextOp.charged ? `${n2(hrs)} actual / ${n2(stdHours)} standard` : ''} tone={hrs > stdHours * 1.1 ? 'warn' : undefined} />
              </Row>
              <Button label="Post entry" icon="check" onPress={() => { if (act(s.postEntry(actor, { woId: wo.id, seq: nextOp.seq, inputKg, goodKg: good, scrapKg: scrap, rejectKg: rej, reworkKg: rew, hours: hrs }), `Operation ${nextOp.seq} posted`)) reset(); }} />
              <Text style={{ ...type.caption1, color: palette.text3 }}>Roles: Supervisor, Operator or Production Manager. Try input above the previous good kg, or a locked period, to see the controls.</Text>
            </Section>
          ) : null}
          <Section title="Posted entries" sub="Actual against standard per operation">
            <Grid cols={[
              { key: 's', header: '#', width: 40, render: (o: NonNullable<typeof act1>['ops'][number]) => <T bold>{o.seq}</T> },
              { key: 'n', header: 'Operation', width: 220, render: (o) => o.name },
              { key: 'in', header: 'Input kg', width: 90, align: 'right', render: (o) => n0(o.inputKg) },
              { key: 'g', header: 'Good kg', width: 90, align: 'right', render: (o) => n0(o.goodKg) },
              { key: 'y', header: 'Yield %', width: 90, align: 'right', render: (o) => n2(o.actualYieldPct) },
              { key: 'sy', header: 'Std yield %', width: 90, align: 'right', render: (o) => n2(o.stdYieldPct) },
              { key: 'ah', header: 'Actual h', width: 80, align: 'right', render: (o) => n2(o.actualHours) },
              { key: 'sh', header: 'Std h', width: 80, align: 'right', render: (o) => n2(o.stdHours) },
              { key: 'e', header: 'Efficiency var', width: 110, align: 'right', render: (o) => <Fig w={o.working} color={o.efficiencyVariance >= 0 ? palette.success : palette.error}>{signed(o.efficiencyVariance)}</Fig> },
            ]} rows={act1?.ops ?? []} empty="No operation posted yet." />
          </Section>
        </>
      )}
    </Screen>
  );
}
void Note;
