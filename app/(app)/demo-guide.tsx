import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card } from '../../src/components/ui';
import { Chips, Note, Screen, useAct } from '../../src/components/v2/kit';
import { scenarioStatus } from '../../src/store/selectors';
import { useSession } from '../../src/store/session';
import { useScenario } from '../../src/store/scenario';
import { personaById } from '../../src/domain/personas';
import { SCENARIOS } from '../../src/domain/scenarios';
import { Icon } from '../../src/components/Icon';
import { fontStack, palette, radius, type } from '../../src/theme/tokens';

export default function DemoGuide() {
  const router = useRouter();
  const { actAs, personaId } = useSession();
  const store = useScenario();
  const reset = store.reset;
  const act = useAct();
  const [sid, setSid] = useState(SCENARIOS[0]!.id);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const sc = SCENARIOS.find((x) => x.id === sid) ?? SCENARIOS[0]!;
  const status = scenarioStatus(store, sc.id);

  return (
    <Screen
      eyebrow="Governance & Reports"
      title="Demo Guide"
      sub="Six scripted scenarios cover standard cost, rate and productivity governance, variance, WIP, reconciliation and month close. Each step says who acts, where to go and what number to expect. Use Go to switch role and open the screen."
      right={<Button label="Reset to sample" icon="rotateCcw" variant="secondary" onPress={() => { reset(); setDone({}); }} />}
    >
      <Chips<string> value={sid} onChange={setSid} options={SCENARIOS.map((x) => ({ id: x.id, label: x.title }))} />
      <Card>
        <Text style={styles.h}>{sc.title}</Text>
        <Text style={styles.cap}>Manual: {sc.manual}</Text>
        <Text style={styles.p}>{sc.goal}</Text>
        <View style={[styles.status, status.ready ? styles.statusOk : styles.statusWarn]}>
          <Icon name={status.ready ? 'checkCircle' : 'triangleAlert'} size={16} color={status.ready ? palette.success : palette.warning} />
          <Text style={[styles.p, { flex: 1, minWidth: 220 }]}>{status.note}</Text>
          {status.canPrepare ? (
            <Button label="Prepare this scenario" icon="plus" size="sm" onPress={() => { const r = store.prepareScenario(sc.id); act(r, r.note ?? 'Prepared'); }} />
          ) : null}
          {!status.ready && !status.canPrepare ? null : null}
          <Button label="Start fresh (reset all data)" icon="rotateCcw" size="sm" variant="secondary" onPress={() => { reset(); setDone({}); act({ ok: true, errors: [] }, 'Sample data restored. Every scenario is ready again.'); }} />
        </View>
        <View style={{ gap: 10, marginTop: 12 }}>
          {sc.steps.map((st, i) => {
            const key = `${sc.id}-${i}`;
            const p = personaById(st.persona);
            const on = !!done[key];
            return (
              <View key={key} style={[styles.step, on && styles.stepDone]}>
                <View style={styles.num}><Text style={styles.numT}>{i + 1}</Text></View>
                <View style={{ flex: 1, minWidth: 220, gap: 3 }}>
                  <Text style={styles.who}>{p?.name ?? st.persona}</Text>
                  <Text style={styles.p}>{st.action}</Text>
                  <Text style={styles.exp}>Expect: {st.expect}</Text>
                </View>
                <View style={{ gap: 6 }}>
                  <Button label={personaId === st.persona ? 'Open screen' : 'Go as this role'} size="sm" iconRight="arrowRight" onPress={() => { actAs(st.persona); router.push(`/(app)/${st.route}` as never); }} />
                  <Button label={on ? 'Undo' : 'Mark done'} size="sm" variant="secondary" onPress={() => setDone({ ...done, [key]: !on })} />
                </View>
              </View>
            );
          })}
        </View>
      </Card>
      <Note tone="info" title="How the controls show up">
        The maker can never approve (APR-01). A reviewer cannot approve an old version of a record that changed (APR-02). Approved standard cost runs are frozen (COST-02). Posting into a locked month is refused (PER-01). Press "Try approving anyway" on any request to see the refusal.
      </Note>
      <View style={styles.legend}>
        <Icon name="info" size={14} color={palette.text3} />
        <Text style={styles.cap}>Figures marked with a small (i) open "Show the working": formula, your numbers, inputs and source.</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  h: { ...type.title3, color: palette.text, fontFamily: fontStack } as never,
  p: { ...type.footnote, color: palette.text, fontFamily: fontStack } as never,
  cap: { ...type.caption1, color: palette.text2, fontFamily: fontStack } as never,
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap', padding: 12, borderRadius: radius.card, backgroundColor: palette.cardMuted, borderWidth: 1, borderColor: palette.border },
  stepDone: { backgroundColor: palette.successSoft, borderColor: palette.successBorder },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: palette.tint, alignItems: 'center', justifyContent: 'center' },
  numT: { color: '#fff', fontWeight: '800', fontSize: 13, fontFamily: fontStack },
  who: { ...type.caption1, fontWeight: '800', color: palette.tintPressed, fontFamily: fontStack, letterSpacing: 0.4 } as never,
  exp: { ...type.caption1, color: palette.text2, fontFamily: fontStack, fontStyle: 'italic' } as never,
  status: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12, padding: 12, borderRadius: radius.sm, borderWidth: 1 },
  statusOk: { backgroundColor: palette.successSoft, borderColor: palette.successBorder },
  statusWarn: { backgroundColor: palette.warningSoft, borderColor: palette.warningBorder },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
