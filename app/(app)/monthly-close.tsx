import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, ProgressBar } from '../../src/components/ui';
import { StatusChip } from '../../src/components/StatusChip';
import { Chips, Note, Row, Screen, Section, Stat, TextBox, useAct } from '../../src/components/v2/kit';
import { useScenario } from '../../src/store/scenario';
import { useActor } from '../../src/store/actor';
import { closeFacts } from '../../src/store/selectors';
import { ANNEX_B, CALENDAR, ENHANCED, closeReadiness, evaluateChecklist } from '../../src/domain/close';
import { periodLabel, dateTime } from '../../src/lib/format';
import { fontStack, palette, radius, type } from '../../src/theme/tokens';

export default function MonthlyClose() {
  const s = useScenario();
  const actor = useActor();
  const act = useAct();
  const periods = Object.keys(s.close).sort();
  const [period, setPeriod] = useState('202609');
  const [reason, setReason] = useState('');
  const st = s.close[period];
  const locked = s.lockedPeriods.includes(period);
  const facts = closeFacts(s, period);
  const manual = st?.manual ?? {};
  const items = evaluateChecklist(manual, facts);
  const ready = closeReadiness(manual, facts);
  const pct = ((ready.checklistDone + ready.calendarDone + ENHANCED.filter((e) => manual[e.id]).length) / (ready.checklistTotal + ready.calendarTotal + ENHANCED.length)) * 100;

  const tick = (id: string, v: boolean): void => { act(s.tickClose(actor, period, id, v)); };

  return (
    <Screen eyebrow="Step 5 · Profit & Close" title="Monthly Cost Close" sub="Close calendar D+1 to D+12 (manual §20), the enhanced sales and profit-centre controls (§20.2) and the Annexure B checklist. Sign-off is blocked while anything is open. Once signed off the period is locked (PER-01).">
      <Chips<string> value={period} onChange={setPeriod} options={periods.map((p) => ({ id: p, label: `${periodLabel(p)}${s.lockedPeriods.includes(p) ? ' · locked' : ' · open'}` }))} />
      <Row>
        <Stat label="Period" value={periodLabel(period)} sub={locked ? `Locked ${st?.lockedAt ? dateTime(st.lockedAt) : ''}` : 'Open for posting'} tone={locked ? 'warn' : 'ok'} />
        <Stat label="Checklist (Annex B)" value={`${ready.checklistDone} of ${ready.checklistTotal}`} sub="18 items" />
        <Stat label="Calendar D+1..D+12" value={`${ready.calendarDone} of ${ready.calendarTotal}`} />
        <Stat label="Blockers" value={String(ready.blockers.length)} tone={ready.ready ? 'ok' : 'warn'} sub={ready.ready ? 'Ready for sign-off' : 'Close is blocked'} />
      </Row>
      <ProgressBar value={locked ? 100 : pct} tone={locked || ready.ready ? 'success' : 'tint'} />

      {locked ? (
        <Section title="Period is locked" sub="Postings into this period are blocked (rule PER-01). Corrections need an approved unlock request.">
          <Row>
            <Button label="Try to post an entry in this period" icon="lock" variant="danger" onPress={() => act(s.tryPost(actor, period))} />
          </Row>
          <TextBox label="Reason to unlock" value={reason} onChange={setReason} multiline placeholder="e.g. late vendor invoice affects RM price variance" />
          <Row><Button label="Request unlock" icon="arrowRight" variant="secondary" onPress={() => { if (act(s.requestUnlock(actor, period, reason), 'Unlock request raised (Draft)')) setReason(''); }} /></Row>
          <Text style={styles.cap}>Maker: Costing Analyst or Finance. Approvers: Finance Controller, then Plant Head.</Text>
        </Section>
      ) : (
        <>
          <Section title="Sign-off" sub="Costing prepares, Finance and the Plant Head sign off (manual §20, §22).">
            {ready.ready ? <Note tone="ok" title="Everything is complete">The close can be signed off.</Note> : (
              <Note tone="warn" title={`${ready.blockers.length} open item(s)`}>{ready.blockers.slice(0, 6).join('  ·  ')}{ready.blockers.length > 6 ? `  · and ${ready.blockers.length - 6} more` : ''}</Note>
            )}
            <Row><Button label="Raise close sign-off" icon="check" onPress={() => act(s.raiseCloseSignOff(actor, period, ready.blockers), 'Close sign-off raised (Draft)')} /></Row>
          </Section>
        </>
      )}

      <Section title="Close calendar (§20)" sub="Each step is confirmed by its owner. Use the role switcher to act as the owner.">
        {CALENDAR.map((c) => (
          <View key={c.id} style={styles.row}>
            <View style={{ width: 90 }}><Text style={styles.day}>{c.day}</Text></View>
            <View style={{ flex: 1, minWidth: 220 }}>
              <Text style={styles.t}>{c.activity}</Text>
              <Text style={styles.s}>{c.owner} · output: {c.output}</Text>
            </View>
            {manual[c.id] ? <StatusChip label="Done" tone="ok" /> : <StatusChip label="Open" tone="warn" />}
            <Button label={manual[c.id] ? 'Undo' : 'Mark done'} size="sm" variant="secondary" disabled={locked} onPress={() => tick(c.id, !manual[c.id])} />
          </View>
        ))}
      </Section>

      <Section title="Annexure B checklist" sub="Automatic items are evaluated from live data. Manual items are confirmed by their owner.">
        {items.map((i) => (
          <View key={i.id} style={styles.row}>
            <View style={{ flex: 1, minWidth: 240 }}>
              <Text style={styles.t}>{i.label}</Text>
              <Text style={styles.s}>{i.kind === 'auto' ? 'Automatic: ' : 'Owner: '}{i.detail}</Text>
            </View>
            <StatusChip label={i.done ? 'Done' : 'Open'} tone={i.done ? 'ok' : 'warn'} />
            {i.kind === 'manual' ? <Button label={i.done ? 'Undo' : 'Confirm'} size="sm" variant="secondary" disabled={locked} onPress={() => tick(i.id, !i.done)} /> : null}
          </View>
        ))}
      </Section>

      <Section title="Sales and profit-centre close (§20.2)">
        {ENHANCED.map((e) => (
          <View key={e.id} style={styles.row}>
            <View style={{ flex: 1, minWidth: 240 }}>
              <Text style={styles.t}>{e.step}</Text>
              <Text style={styles.s}>{e.control} Owner: {e.owner}. Output: {e.output}.</Text>
            </View>
            {manual[e.id] ? <StatusChip label="Done" tone="ok" /> : <StatusChip label="Open" tone="warn" />}
            <Button label={manual[e.id] ? 'Undo' : 'Mark done'} size="sm" variant="secondary" disabled={locked} onPress={() => tick(e.id, !manual[e.id])} />
          </View>
        ))}
      </Section>
      <Text style={styles.cap}>{ANNEX_B.length} checklist items · {CALENDAR.length} calendar steps · {ENHANCED.length} enhanced controls. Owners can be changed in the RACI of Audit Trail, RACI & CRA-1.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.separator, borderRadius: radius.sm },
  day: { ...type.caption1, fontWeight: '800', color: palette.tintPressed, fontFamily: fontStack } as never,
  t: { ...type.footnote, fontWeight: '600', color: palette.text, fontFamily: fontStack } as never,
  s: { ...type.caption1, color: palette.text2, fontFamily: fontStack, marginTop: 2 } as never,
  cap: { ...type.caption1, color: palette.text3, fontFamily: fontStack } as never,
});
