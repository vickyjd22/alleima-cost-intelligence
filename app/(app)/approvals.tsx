import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '../../src/components/ui';
import { Chips, Note, Row, Screen, Stat, useAct } from '../../src/components/v2/kit';
import { useSession } from '../../src/store/session';
import { PERSONAS } from '../../src/domain/personas';
import { waitingOn } from '../../src/domain/workflow';
import { QuickApproval } from '../../src/components/v2/QuickApproval';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { pendingFor } from '../../src/store/selectors';
import { CHAINS, isOpen, type ApprovalKind } from '../../src/domain/workflow';
import { fontStack, palette, type } from '../../src/theme/tokens';

type Tab = 'mine' | 'open' | 'done';

export default function Approvals() {
  const s = useScenario();
  const actor = useActor();
  const router = useRouter();
  const act = useAct();
  const actAs = useSession((x) => x.actAs);
  const [tab, setTab] = useState<Tab>('mine');
  const [kind, setKind] = useState<ApprovalKind | 'all'>('all');

  const mine = pendingFor(s, actor.uid, actor.roles);
  const open = s.approvals.filter(isOpen);
  const done = s.approvals.filter((a) => !isOpen(a));
  const base = tab === 'mine' ? mine : tab === 'open' ? open : done;
  const rows = base.filter((a) => kind === 'all' || a.kind === kind);
  const kinds = Array.from(new Set(s.approvals.map((a) => a.kind)));
  const rejected = s.approvals.filter((a) => a.status === 'Rejected').length;

  return (
    <Screen
      eyebrow="Maker-checker"
      title="Approvals Inbox"
      sub="Each card shows what is being asked, what it does to cost, who must act next and the Approve / Reject buttons. Switch role at the top to act as the next person in the chain."
    >
      <Row>
        <Stat icon="listChecks" label="Waiting for you" value={String(mine.length)} sub={`as ${actor.name}`} tone={mine.length ? 'warn' : 'ok'} />
        <Stat icon="clock" label="Open in total" value={String(open.length)} sub="draft, in review or rejected" />
        <Stat icon="checkCircle" label="Completed" value={String(done.length)} sub="approved or withdrawn" tone="ok" />
        <Stat icon="x" label="Rejected, to fix" value={String(rejected)} sub="returned to the maker" tone={rejected ? 'error' : undefined} />
      </Row>
      <Chips<Tab> value={tab} onChange={setTab} options={[
        { id: 'mine', label: `Waiting for me (${mine.length})` },
        { id: 'open', label: `All open (${open.length})` },
        { id: 'done', label: `Completed (${done.length})` },
      ]} />
      <Chips<ApprovalKind | 'all'> value={kind} onChange={setKind} options={[{ id: 'all', label: 'All types' }, ...kinds.map((k) => ({ id: k, label: CHAINS[k].label }))]} />
      {rows.length === 0 ? (
        <View style={{ gap: 10 }}>
          <Note tone="info" title={tab === 'mine' ? `Nothing is waiting for ${actor.name}` : 'No records in this list'}>
            {tab === 'mine' && open.length > 0
              ? 'Other people have open requests. Tap a person below to act as them.'
              : tab === 'mine'
                ? 'No request is open anywhere. Earlier steps may already have approved the seeded ones. Use Prepare in the Demo Guide, or start a change from Rate Cards, Productivity Tables, Routing or Cost Runs.'
                : 'Nothing in this list yet.'}
          </Note>
          {tab === 'mine' && open.length > 0 ? (
            <Row>
              {PERSONAS.map((p) => {
                const n = pendingFor(s, p.uid, p.roles).length;
                if (!n || p.uid === actor.uid) return null;
                const first = pendingFor(s, p.uid, p.roles)[0];
                const w = first ? waitingOn(first) : null;
                return <Button key={p.id} label={`${p.name} (${n})${w ? ` · ${w.label}` : ''}`} size="sm" variant="secondary" icon="userCheck" onPress={() => actAs(p.id)} />;
              })}
            </Row>
          ) : null}
          {tab === 'mine' && open.length === 0 ? (
            <Row>
              <Button label="Open the Demo Guide" icon="presentation" onPress={() => router.push('/(app)/demo-guide' as never)} />
              <Button label="Reset to sample data" variant="secondary" icon="rotateCcw" onPress={() => { s.reset(); act({ ok: true, errors: [] }, 'Sample data restored'); }} />
            </Row>
          ) : null}
        </View>
      ) : (
        <View style={styles.list}>
          {rows.map((r) => <QuickApproval key={r.id} rec={r} />)}
        </View>
      )}
      <Text style={styles.cap}>Rules shown here: APR-01 the maker cannot approve · APR-02 a decision on an old version is blocked · a reject needs a reason.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  cap: { ...type.caption1, color: palette.text3, fontFamily: fontStack } as never,
});
