import React, { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { Button } from '../../src/components/ui';
import { Chips, Grid, NumInput, Note, Row, Screen, Section, Stat, T, TextBox, useAct } from '../../src/components/v2/kit';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { allocationView } from '../../src/store/selectors';
import { DRIVER_MATRIX, OVERHEAD_MATRIX } from '../../src/mocks/manual';
import glKeys from '../../src/data/alleima/glAllocationKeys.json';
import { n0, n2, signed } from '../../src/lib/format';
import { palette, type } from '../../src/theme/tokens';

interface Gl { account: string; name: string; classification: string; proposedKey: string }

export default function Allocation() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const v = allocationView(s);
  const [poolId, setPoolId] = useState(s.pools[0]?.id ?? '');
  const pool = s.pools.find((p) => p.id === poolId);
  const res = v.results.find((r) => r.poolId === poolId);
  const [ccSel, setCcSel] = useState('');
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState('');

  const keys = useMemo(() => {
    const m = new Map<string, number>();
    for (const g of glKeys as Gl[]) m.set(g.proposedKey || '(blank: management to confirm)', (m.get(g.proposedKey || '(blank: management to confirm)') ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, []);
  const blanks = (glKeys as Gl[]).filter((g) => !g.proposedKey).length;

  return (
    <Screen eyebrow="Step 4 · Actual Cost & Variance" title="Service Cost Allocation" sub="Service cost centres are allocated to receiving production centres on a causal driver (manual §15.2, §16.4, Annexure J), not on a blanket machine-hour basis. The total allocated must equal the eligible pool before the month can close.">
      <Row>
        <Stat label="Eligible pools" value={n0(v.gate.eligible)} sub={`${s.pools.length} service cost centres`} />
        <Stat label="Allocated" value={n0(v.gate.allocated)} />
        <Stat label="Difference" value={n2(v.gate.difference)} tone={v.gate.balanced ? 'ok' : 'error'} sub={v.gate.balanced ? 'Pool = allocated (validation V007)' : 'Investigate before close'} />
        <Stat label="Status" value={v.posted ? 'Posted' : 'Not posted'} tone={v.posted ? 'ok' : 'warn'} sub="September 2026" />
      </Row>
      <Section title="Pools and drivers" sub="Tap a pool to see its allocation.">
        <Chips<string> value={poolId} onChange={setPoolId} options={s.pools.map((p) => ({ id: p.id, label: p.name }))} />
        {pool && res ? (
          <>
            <Text style={{ ...type.footnote, color: palette.text }}>{pool.name} · cost centre {pool.costCentre} · amount {n0(pool.amount)} · driver: {pool.driver}</Text>
            <Grid cols={[
              { key: 'cc', header: 'Receiving cost centre', width: 150, render: (r: (typeof res.rows)[number]) => <T bold>{r.costCentre}</T> },
              { key: 'n', header: 'Process', width: 220, render: (r) => s.masters.cards[r.costCentre]?.name ?? '' },
              { key: 'q', header: pool.driver, width: 160, align: 'right', render: (r) => n2(r.quantity) },
              { key: 'sh', header: 'Share %', width: 90, align: 'right', render: (r) => n2(r.sharePct) },
              { key: 'a', header: 'Allocated', width: 110, align: 'right', render: (r) => <T bold>{n2(r.amount)}</T> },
              { key: 'o', header: 'Manual', width: 90, render: (r) => (s.allocationOverrides[`${pool.id}:${r.costCentre}`] !== undefined ? 'Override' : '') },
            ]} rows={res.rows} onPress={(r) => { setCcSel(r.costCentre); setAmount(r.amount); }} />
            <Row>
              <Stat label="Pool" value={n2(pool.amount)} />
              <Stat label="Allocated" value={n2(res.allocated)} />
              <Stat label="Difference" value={n2(res.difference)} tone={res.balanced ? 'ok' : 'error'} />
            </Row>
          </>
        ) : null}
      </Section>

      <Section title="Post allocation" sub="Costing or Finance. Blocked while any pool does not reconcile, and in a locked period.">
        {!v.gate.balanced ? <Note tone="error" title="Pool vs allocated does not reconcile">A manual override changed an amount. Correct or reject the override before posting.</Note> : null}
        <Row>
          <Button label={v.posted ? 'Posted' : 'Post allocation'} icon="check" disabled={v.posted} onPress={() => { if (!v.gate.balanced) { act({ ok: false, errors: ['Pool vs allocated does not reconcile (V007). Fix before posting.'] }); return; } act(s.postAllocation(actor, '202609'), 'Allocation posted'); }} />
        </Row>
      </Section>

      <Section title="Manual allocation entry (maker-checker)" sub="Costing prepares, Finance reviews (manual §22.2). An override is applied only after approval. Choose a row above first.">
        <Row>
          <Stat label="Pool / cost centre" value={ccSel ? `${poolId} / ${ccSel}` : 'Tap a row'} />
          <NumInput label="Amount to allocate" value={amount} onChange={setAmount} />
        </Row>
        <TextBox label="Reason (preparer, reviewer, date, reason, source: §21.2)" value={reason} onChange={setReason} multiline />
        <Row><Button label="Raise manual allocation" variant="secondary" onPress={() => { if (!ccSel) { act({ ok: false, errors: ['Tap a receiving cost centre row first.'] }); return; } if (act(s.raiseAllocationOverride(actor, poolId, ccSel, amount, reason), 'Raised (Draft)')) setReason(''); }} /></Row>
        <Note tone="info">An override that is not offset elsewhere makes the pool unbalanced and the gate above turns red. That is the control working: a non-zero difference must be investigated before close.</Note>
      </Section>

      <Section title="Driver matrix (manual §15.2)">
        <Grid cols={[
          { key: 'p', header: 'Cost pool', width: 200, render: (r: [string, string, string]) => r[0] },
          { key: 'a', header: 'Primary driver', width: 280, render: (r) => r[1] },
          { key: 'b', header: 'Fallback driver', width: 260, render: (r) => r[2] },
        ]} rows={DRIVER_MATRIX} />
      </Section>
      <Section title="Overhead allocation matrix (§16.4)">
        <Grid cols={[
          { key: 'p', header: 'Category', width: 240, render: (r: [string, string]) => r[0] },
          { key: 'a', header: 'Preferred assignment', width: 420, render: (r) => r[1] },
        ]} rows={OVERHEAD_MATRIX} />
      </Section>
      <Section title="G/L allocation keys (template M12)" sub={`${(glKeys as Gl[]).length} G/L lines from the Cost Allocation Key file; ${blanks} have no proposed key yet and need management confirmation.`}>
        <Grid cols={[
          { key: 'k', header: 'Proposed allocation key', width: 520, render: (r: [string, number]) => r[0] },
          { key: 'n', header: 'G/L lines', width: 90, align: 'right', render: (r) => String(r[1]) },
        ]} rows={keys} />
      </Section>
      <Text style={{ ...type.caption1, color: palette.text3 }}>{signed(0)} Pool amounts are assumptions (CC Report is encrypted); drivers and the gate are the manual's.</Text>
    </Screen>
  );
}
